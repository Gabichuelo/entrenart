import crypto from 'node:crypto';
import {
  InvoiceStatus,
  InvoiceType,
  NotificationTrigger,
  PaymentMethod,
  PaymentStatus,
  type Prisma,
  type Role,
} from '@prisma/client';
import { env } from '../../config/env';
import { recordAuditLog } from '../../shared/audit';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import {
  buildVerifactuQrUrl,
  computeVerifactuHash,
  verifyVerifactuChain,
} from '../../shared/verifactu';
import { computeWorkedMinutes } from '../hr/hr.logic';
import { dispatchEventNotification } from '../notifications/automations.service';
import {
  buildSepaPain008Xml,
  buildVerifactuAeatXml,
  calculateInvoiceLinesAndTotals,
  computeQuarterlyTaxSummary,
  computeVenueProfitability,
  roundMoney,
} from './billing.logic';
import { buildInvoicePdfBuffer } from './billing.pdf';
import {
  type CreateExpenseInput,
  type CreateInvoiceInput,
  type CreatePaymentInput,
  type CreateSepaRemittanceInput,
  type CreateSupplierInput,
  type RectifyInvoiceInput,
  type UpdateExpenseInput,
  type UpdatePaymentStatusInput,
  type UpdateSupplierInput,
} from './billing.schema';

const DEFAULT_ISSUER = {
  name: 'ENTRENAR-T SERVICIOS DEPORTIVOS S.L.',
  nif: env.VERIFACTU_ISSUER_NIF,
  address: 'Av. Sagunto 45, 44002 Teruel',
};

function computeFiscalEventHash(input: {
  invoiceId: string | null;
  eventType: string;
  eventPayload: unknown;
  prevEventHash: string | null;
  createdAtIso: string;
}): string {
  const canonical = JSON.stringify({
    invoiceId: input.invoiceId,
    eventType: input.eventType,
    eventPayload: input.eventPayload,
    prevEventHash: input.prevEventHash ?? '',
    createdAtIso: input.createdAtIso,
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex').toUpperCase();
}

function serializeInvoice<
  T extends {
    subtotal: { toString(): string } | number;
    taxTotal: { toString(): string } | number;
    totalAmount: { toString(): string } | number;
    lines?: Array<{
      quantity: { toString(): string } | number;
      unitPrice: { toString(): string } | number;
      discountPercent: { toString(): string } | number;
      taxRate: { toString(): string } | number;
      subtotal: { toString(): string } | number;
      taxAmount: { toString(): string } | number;
      totalAmount: { toString(): string } | number;
    }>;
  },
>(inv: T) {
  return {
    ...inv,
    subtotal: Number(inv.subtotal),
    taxTotal: Number(inv.taxTotal),
    totalAmount: Number(inv.totalAmount),
    ...(inv.lines
      ? {
          lines: inv.lines.map((l) => ({
            ...l,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
            discountPercent: Number(l.discountPercent),
            taxRate: Number(l.taxRate),
            subtotal: Number(l.subtotal),
            taxAmount: Number(l.taxAmount),
            totalAmount: Number(l.totalAmount),
          })),
        }
      : {}),
  };
}

// ============================================================================
// SERIES Y FACTURACIÓN VERI*FACTU
// ============================================================================

export async function listInvoiceSeries() {
  return prisma.invoiceSeries.findMany({
    where: { isActive: true },
    orderBy: [{ fiscalYear: 'desc' }, { code: 'asc' }],
  });
}

export async function listInvoices(
  filters: {
    venueId?: string;
    invoiceType?: InvoiceType;
    status?: InvoiceStatus;
    from?: string;
    to?: string;
    search?: string;
  },
  actor: { userId: string; role: Role },
) {
  let clientProfileIdFilter: string | undefined;
  if (actor.role === 'CLIENTE') {
    const client = await prisma.clientProfile.findFirst({
      where: { userId: actor.userId, deletedAt: null },
      select: { id: true },
    });
    if (!client) return [];
    clientProfileIdFilter = client.id;
  }

  const invoices = await prisma.invoice.findMany({
    where: {
      ...(clientProfileIdFilter ? { clientId: clientProfileIdFilter } : {}),
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.invoiceType ? { invoiceType: filters.invoiceType } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.from || filters.to
        ? {
            issueDate: {
              ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
              ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { invoiceNumber: { contains: filters.search, mode: 'insensitive' } },
              { recipientName: { contains: filters.search, mode: 'insensitive' } },
              { recipientNif: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      series: { select: { id: true, code: true, name: true, prefix: true } },
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
      client: { select: { id: true, firstName: true, lastName: true, dniNie: true } },
      lines: { orderBy: { lineOrder: 'asc' } },
      payments: { orderBy: { createdAt: 'desc' } },
    },
    orderBy: [{ issueDate: 'desc' }, { sequenceNumber: 'desc' }],
  });

  return invoices.map((inv) => ({
    ...serializeInvoice(inv),
    payments: inv.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
  }));
}

export async function getInvoiceById(id: string, actor: { userId: string; role: Role }) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      series: true,
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
      client: {
        select: {
          id: true,
          userId: true,
          firstName: true,
          lastName: true,
          dniNie: true,
          email: true,
        },
      },
      lines: {
        include: { service: { select: { id: true, name: true, code: true } } },
        orderBy: { lineOrder: 'asc' },
      },
      payments: { orderBy: { createdAt: 'desc' } },
      fiscalEventLogs: { orderBy: { createdAt: 'desc' } },
      rectifiedInvoice: { select: { id: true, invoiceNumber: true } },
      rectifyingInvoices: { select: { id: true, invoiceNumber: true, issueDate: true } },
      sourceQuote: { select: { id: true, invoiceNumber: true } },
      generatedInvoices: { select: { id: true, invoiceNumber: true } },
    },
  });

  if (!invoice) {
    throw new NotFoundError('Factura o presupuesto no encontrado', 'INVOICE_NOT_FOUND');
  }

  if (actor.role === 'CLIENTE' && invoice.client?.userId !== actor.userId) {
    throw new ForbiddenError('No tienes permiso para acceder a esta factura');
  }

  return {
    ...serializeInvoice(invoice),
    lines: invoice.lines.map((l) => ({
      ...l,
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      discountPercent: Number(l.discountPercent),
      taxRate: Number(l.taxRate),
      subtotal: Number(l.subtotal),
      taxAmount: Number(l.taxAmount),
      totalAmount: Number(l.totalAmount),
    })),
    payments: invoice.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
  };
}

async function resolveSeriesInTx(
  tx: Prisma.TransactionClient,
  invoiceType: InvoiceType,
  seriesId?: string,
) {
  if (seriesId) {
    const found = await tx.invoiceSeries.findUnique({ where: { id: seriesId } });
    if (!found) {
      throw new NotFoundError('Serie de facturación no encontrada', 'SERIES_NOT_FOUND');
    }
    return found;
  }

  const found = await tx.invoiceSeries.findFirst({
    where: { invoiceType, isActive: true },
    orderBy: { fiscalYear: 'desc' },
  });
  if (!found) {
    throw new NotFoundError(
      `No existe serie activa configurada para tipo ${invoiceType}`,
      'SERIES_NOT_FOUND',
    );
  }
  return found;
}

async function appendFiscalEventTx(
  tx: Prisma.TransactionClient,
  params: {
    invoiceId: string | null;
    eventType: string;
    eventPayload: Record<string, unknown>;
    actorUserId: string;
  },
) {
  const prevEvent = await tx.fiscalEventLog.findFirst({
    orderBy: { createdAt: 'desc' },
    select: { eventHash: true },
  });
  const createdAt = new Date();
  const eventHash = computeFiscalEventHash({
    invoiceId: params.invoiceId,
    eventType: params.eventType,
    eventPayload: params.eventPayload,
    prevEventHash: prevEvent?.eventHash ?? null,
    createdAtIso: createdAt.toISOString(),
  });

  return tx.fiscalEventLog.create({
    data: {
      invoiceId: params.invoiceId,
      eventType: params.eventType,
      eventPayload: params.eventPayload as Prisma.InputJsonValue,
      prevEventHash: prevEvent?.eventHash ?? null,
      eventHash,
      actorUserId: params.actorUserId,
      createdAt,
    },
  });
}

export async function createInvoice(
  input: CreateInvoiceInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const totals = calculateInvoiceLinesAndTotals(input.lines);
  const now = new Date();
  const issueDateIso = now.toISOString().slice(0, 10);

  const createdInvoice = await prisma.$transaction(async (tx) => {
    const series = await resolveSeriesInTx(tx, input.invoiceType, input.seriesId);
    const sequenceNumber = series.nextSequence;

    await tx.invoiceSeries.update({
      where: { id: series.id },
      data: { nextSequence: { increment: 1 } },
    });

    const invoiceNumber = `${series.prefix}-${sequenceNumber}`;
    const lastFiscalInvoice = await tx.invoice.findFirst({
      where: { invoiceType: { not: InvoiceType.PRESUPUESTO } },
      orderBy: [{ verifactuTimestamp: 'desc' }, { createdAt: 'desc' }],
      select: { verifactuHash: true },
    });

    const previousHash =
      input.invoiceType === InvoiceType.PRESUPUESTO
        ? null
        : (lastFiscalInvoice?.verifactuHash ?? null);

    const { hash: verifactuHash } = computeVerifactuHash({
      issuerNif: DEFAULT_ISSUER.nif,
      seriesCode: series.code,
      sequenceNumber,
      issueDateIso,
      invoiceType: input.invoiceType,
      taxAmount: totals.taxTotal,
      totalAmount: totals.totalAmount,
      previousHash,
      timestampIso: now.toISOString(),
    });

    const verifactuQrPayload = buildVerifactuQrUrl({
      nif: DEFAULT_ISSUER.nif,
      seriesCode: series.code,
      sequenceNumber,
      issueDateIso,
      totalAmount: totals.totalAmount,
    });

    const initialStatus =
      input.invoiceType === InvoiceType.PRESUPUESTO
        ? InvoiceStatus.DRAFT
        : InvoiceStatus.ISSUED;

    const invoice = await tx.invoice.create({
      data: {
        seriesId: series.id,
        sequenceNumber,
        invoiceNumber,
        invoiceType: input.invoiceType,
        status: initialStatus,
        clientId: input.clientId ?? null,
        venueId: input.venueId ?? null,
        issueDate: now,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        issuerName: DEFAULT_ISSUER.name,
        issuerNif: DEFAULT_ISSUER.nif,
        issuerAddress: DEFAULT_ISSUER.address,
        recipientName: input.recipientName,
        recipientNif: input.recipientNif ?? null,
        recipientAddress: input.recipientAddress ?? null,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        totalAmount: totals.totalAmount,
        notes: input.notes ?? null,
        verifactuPrevHash: previousHash,
        verifactuHash,
        verifactuTimestamp: now,
        verifactuQrPayload,
        verifactuStatus:
          input.invoiceType === InvoiceType.PRESUPUESTO ? 'NOT_APPLICABLE_QUOTE' : 'VERIFACTU_READY',
        createdByUserId: actor.userId,
        lines: {
          create: totals.lines.map((l) => ({
            lineOrder: l.lineOrder,
            serviceId: l.serviceId,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountPercent: l.discountPercent,
            taxRate: l.taxRate,
            subtotal: l.subtotal,
            taxAmount: l.taxAmount,
            totalAmount: l.totalAmount,
          })),
        },
      },
      include: {
        series: true,
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        lines: { orderBy: { lineOrder: 'asc' } },
      },
    });

    await appendFiscalEventTx(tx, {
      invoiceId: invoice.id,
      eventType:
        input.invoiceType === InvoiceType.PRESUPUESTO ? 'QUOTE_CREATED' : 'INVOICE_ISSUED',
      eventPayload: {
        invoiceNumber: invoice.invoiceNumber,
        invoiceType: invoice.invoiceType,
        totalAmount: totals.totalAmount,
        verifactuHash,
        verifactuPrevHash: previousHash,
      },
      actorUserId: actor.userId,
    });

    if (input.clientId && input.invoiceType !== InvoiceType.PRESUPUESTO) {
      await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          clientId: input.clientId,
          amount: totals.totalAmount,
          method: input.paymentMethod ?? PaymentMethod.CARD,
          status: input.markAsPaid ? PaymentStatus.PAID : PaymentStatus.PENDING,
          paidAt: input.markAsPaid ? now : null,
          recordedByUserId: actor.userId,
          reference: `PAG-${invoice.invoiceNumber}`,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'INVOICE_CREATE',
        entityType: 'Invoice',
        entityId: invoice.id,
        afterData: {
          invoiceNumber: invoice.invoiceNumber,
          invoiceType: invoice.invoiceType,
          totalAmount: totals.totalAmount,
          verifactuHash,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return serializeInvoice(invoice);
  });

  if (createdInvoice.invoiceType !== InvoiceType.PRESUPUESTO && createdInvoice.clientId) {
    const client = await prisma.clientProfile.findUnique({
      where: { id: createdInvoice.clientId },
      select: { firstName: true, lastName: true, email: true, phone: true },
    });
    if (client) {
      await dispatchEventNotification({
        clientId: createdInvoice.clientId,
        trigger: NotificationTrigger.INVOICE_ISSUED,
        recipientName: `${client.firstName} ${client.lastName}`,
        recipientEmail: client.email,
        recipientPhone: client.phone,
        subject: `Nueva factura ${createdInvoice.invoiceNumber} emitida (VERI*FACTU)`,
        bodyTemplate:
          'Hola {{firstName}}, hemos emitido tu factura {{invoiceNumber}} por importe de {{amount}}. Gracias por confiar en ENTRENAR-T.',
        vars: {
          firstName: client.firstName,
          invoiceNumber: createdInvoice.invoiceNumber,
          amount: `${createdInvoice.totalAmount.toFixed(2)} €`,
        },
        metadata: { invoiceId: createdInvoice.id, invoiceNumber: createdInvoice.invoiceNumber },
      });
    }
  }

  return createdInvoice;
}

export async function rectifyInvoice(
  id: string,
  input: RectifyInvoiceInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const original = await prisma.invoice.findUnique({
    where: { id },
    include: { lines: { orderBy: { lineOrder: 'asc' } } },
  });

  if (!original) {
    throw new NotFoundError('Factura original no encontrada', 'INVOICE_NOT_FOUND');
  }
  if (original.invoiceType === InvoiceType.PRESUPUESTO) {
    throw new BadRequestError('Un presupuesto no requiere factura rectificativa');
  }
  if (original.status === InvoiceStatus.CANCELLED) {
    throw new BadRequestError('La factura ya figura como anulada');
  }

  const linesToUse =
    input.partialLines && input.partialLines.length > 0
      ? input.partialLines
      : original.lines.map((l) => ({
          serviceId: l.serviceId,
          description: `Rectificación (${original.invoiceNumber}): ${l.description}`,
          quantity: -Math.abs(Number(l.quantity)),
          unitPrice: Number(l.unitPrice),
          discountPercent: Number(l.discountPercent),
          taxRate: Number(l.taxRate),
        }));

  const totals = calculateInvoiceLinesAndTotals(linesToUse);
  const now = new Date();
  const issueDateIso = now.toISOString().slice(0, 10);

  return prisma.$transaction(async (tx) => {
    const series = await resolveSeriesInTx(tx, InvoiceType.RECTIFICATIVA);
    const sequenceNumber = series.nextSequence;
    await tx.invoiceSeries.update({
      where: { id: series.id },
      data: { nextSequence: { increment: 1 } },
    });

    const invoiceNumber = `${series.prefix}-${sequenceNumber}`;
    const lastFiscal = await tx.invoice.findFirst({
      where: { invoiceType: { not: InvoiceType.PRESUPUESTO } },
      orderBy: [{ verifactuTimestamp: 'desc' }, { createdAt: 'desc' }],
      select: { verifactuHash: true },
    });

    const previousHash = lastFiscal?.verifactuHash ?? null;
    const { hash: verifactuHash } = computeVerifactuHash({
      issuerNif: DEFAULT_ISSUER.nif,
      seriesCode: series.code,
      sequenceNumber,
      issueDateIso,
      invoiceType: InvoiceType.RECTIFICATIVA,
      taxAmount: totals.taxTotal,
      totalAmount: totals.totalAmount,
      previousHash,
      timestampIso: now.toISOString(),
    });

    const verifactuQrPayload = buildVerifactuQrUrl({
      nif: DEFAULT_ISSUER.nif,
      seriesCode: series.code,
      sequenceNumber,
      issueDateIso,
      totalAmount: totals.totalAmount,
    });

    const rectifying = await tx.invoice.create({
      data: {
        seriesId: series.id,
        sequenceNumber,
        invoiceNumber,
        invoiceType: InvoiceType.RECTIFICATIVA,
        status: InvoiceStatus.ISSUED,
        clientId: original.clientId,
        venueId: original.venueId,
        issueDate: now,
        issuerName: original.issuerName,
        issuerNif: original.issuerNif,
        issuerAddress: original.issuerAddress,
        recipientName: original.recipientName,
        recipientNif: original.recipientNif,
        recipientAddress: original.recipientAddress,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        totalAmount: totals.totalAmount,
        notes: `Motivo rectificación: ${input.reason}`,
        rectifiedInvoiceId: original.id,
        verifactuPrevHash: previousHash,
        verifactuHash,
        verifactuTimestamp: now,
        verifactuQrPayload,
        verifactuStatus: 'VERIFACTU_READY',
        createdByUserId: actor.userId,
        lines: {
          create: totals.lines.map((l) => ({
            lineOrder: l.lineOrder,
            serviceId: l.serviceId,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountPercent: l.discountPercent,
            taxRate: l.taxRate,
            subtotal: l.subtotal,
            taxAmount: l.taxAmount,
            totalAmount: l.totalAmount,
          })),
        },
      },
      include: {
        series: true,
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        lines: { orderBy: { lineOrder: 'asc' } },
      },
    });

    await tx.invoice.update({
      where: { id: original.id },
      data: { status: InvoiceStatus.RECTIFIED },
    });

    await appendFiscalEventTx(tx, {
      invoiceId: rectifying.id,
      eventType: 'INVOICE_RECTIFIED',
      eventPayload: {
        originalInvoiceId: original.id,
        originalInvoiceNumber: original.invoiceNumber,
        rectifyingInvoiceNumber: rectifying.invoiceNumber,
        reason: input.reason,
        verifactuHash,
      },
      actorUserId: actor.userId,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'INVOICE_RECTIFY',
        entityType: 'Invoice',
        entityId: rectifying.id,
        afterData: {
          originalInvoiceId: original.id,
          rectifyingInvoiceNumber: rectifying.invoiceNumber,
          reason: input.reason,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return serializeInvoice(rectifying);
  });
}

export async function convertQuoteToInvoice(
  quoteId: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const quote = await prisma.invoice.findUnique({
    where: { id: quoteId },
    include: { lines: { orderBy: { lineOrder: 'asc' } } },
  });

  if (!quote) {
    throw new NotFoundError('Presupuesto no encontrado', 'QUOTE_NOT_FOUND');
  }
  if (quote.invoiceType !== InvoiceType.PRESUPUESTO) {
    throw new BadRequestError('Solo se pueden convertir documentos de tipo PRESUPUESTO');
  }
  if (quote.status === InvoiceStatus.ACCEPTED_QUOTE) {
    throw new BadRequestError('Este presupuesto ya fue convertido a factura');
  }

  const lines = quote.lines.map((l) => ({
    serviceId: l.serviceId,
    description: l.description,
    quantity: Number(l.quantity),
    unitPrice: Number(l.unitPrice),
    discountPercent: Number(l.discountPercent),
    taxRate: Number(l.taxRate),
  }));
  const totals = calculateInvoiceLinesAndTotals(lines);
  const now = new Date();
  const issueDateIso = now.toISOString().slice(0, 10);

  return prisma.$transaction(async (tx) => {
    const series = await resolveSeriesInTx(tx, InvoiceType.ORDINARIA);
    const sequenceNumber = series.nextSequence;
    await tx.invoiceSeries.update({
      where: { id: series.id },
      data: { nextSequence: { increment: 1 } },
    });

    const invoiceNumber = `${series.prefix}-${sequenceNumber}`;
    const lastFiscal = await tx.invoice.findFirst({
      where: { invoiceType: { not: InvoiceType.PRESUPUESTO } },
      orderBy: [{ verifactuTimestamp: 'desc' }, { createdAt: 'desc' }],
      select: { verifactuHash: true },
    });
    const previousHash = lastFiscal?.verifactuHash ?? null;

    const { hash: verifactuHash } = computeVerifactuHash({
      issuerNif: quote.issuerNif,
      seriesCode: series.code,
      sequenceNumber,
      issueDateIso,
      invoiceType: InvoiceType.ORDINARIA,
      taxAmount: totals.taxTotal,
      totalAmount: totals.totalAmount,
      previousHash,
      timestampIso: now.toISOString(),
    });

    const verifactuQrPayload = buildVerifactuQrUrl({
      nif: quote.issuerNif,
      seriesCode: series.code,
      sequenceNumber,
      issueDateIso,
      totalAmount: totals.totalAmount,
    });

    const invoice = await tx.invoice.create({
      data: {
        seriesId: series.id,
        sequenceNumber,
        invoiceNumber,
        invoiceType: InvoiceType.ORDINARIA,
        status: InvoiceStatus.ISSUED,
        clientId: quote.clientId,
        venueId: quote.venueId,
        issueDate: now,
        dueDate: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000),
        issuerName: quote.issuerName,
        issuerNif: quote.issuerNif,
        issuerAddress: quote.issuerAddress,
        recipientName: quote.recipientName,
        recipientNif: quote.recipientNif,
        recipientAddress: quote.recipientAddress,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        totalAmount: totals.totalAmount,
        notes: quote.notes,
        sourceQuoteId: quote.id,
        verifactuPrevHash: previousHash,
        verifactuHash,
        verifactuTimestamp: now,
        verifactuQrPayload,
        verifactuStatus: 'VERIFACTU_READY',
        createdByUserId: actor.userId,
        lines: {
          create: totals.lines.map((l) => ({
            lineOrder: l.lineOrder,
            serviceId: l.serviceId,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountPercent: l.discountPercent,
            taxRate: l.taxRate,
            subtotal: l.subtotal,
            taxAmount: l.taxAmount,
            totalAmount: l.totalAmount,
          })),
        },
      },
      include: {
        series: true,
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        lines: { orderBy: { lineOrder: 'asc' } },
      },
    });

    await tx.invoice.update({
      where: { id: quote.id },
      data: { status: InvoiceStatus.ACCEPTED_QUOTE },
    });

    await appendFiscalEventTx(tx, {
      invoiceId: invoice.id,
      eventType: 'QUOTE_CONVERTED_TO_INVOICE',
      eventPayload: {
        quoteId: quote.id,
        quoteNumber: quote.invoiceNumber,
        invoiceNumber: invoice.invoiceNumber,
        verifactuHash,
      },
      actorUserId: actor.userId,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'QUOTE_CONVERT_TO_INVOICE',
        entityType: 'Invoice',
        entityId: invoice.id,
        afterData: { sourceQuoteId: quote.id, invoiceNumber: invoice.invoiceNumber },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return serializeInvoice(invoice);
  });
}

export async function generateInvoicePdf(id: string, actor: { userId: string; role: Role }) {
  const invoice = await getInvoiceById(id, actor);
  const buffer = await buildInvoicePdfBuffer(invoice);
  return {
    buffer,
    filename: `factura-${invoice.invoiceNumber}.pdf`,
  };
}

export async function generateInvoiceVerifactuXml(
  id: string,
  actor: { userId: string; role: Role },
) {
  const invoice = await getInvoiceById(id, actor);
  const xml = buildVerifactuAeatXml(invoice);

  await prisma.$transaction(async (tx) => {
    await appendFiscalEventTx(tx, {
      invoiceId: invoice.id,
      eventType: 'AEAT_XML_EXPORTED',
      eventPayload: { invoiceNumber: invoice.invoiceNumber, verifactuHash: invoice.verifactuHash },
      actorUserId: actor.userId,
    });
  });

  return {
    xml,
    filename: `verifactu-${invoice.invoiceNumber}.xml`,
  };
}

export async function getFiscalEventsAndChainStatus() {
  const [events, fiscalInvoices] = await Promise.all([
    prisma.fiscalEventLog.findMany({
      include: {
        invoice: { select: { id: true, invoiceNumber: true, invoiceType: true, totalAmount: true } },
        actorUser: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    prisma.invoice.findMany({
      where: { invoiceType: { not: InvoiceType.PRESUPUESTO } },
      include: { series: { select: { code: true } } },
      orderBy: [{ verifactuTimestamp: 'asc' }, { createdAt: 'asc' }],
    }),
  ]);

  const chainRecords = fiscalInvoices.map((inv) => ({
    issuerNif: inv.issuerNif,
    seriesCode: inv.series.code,
    sequenceNumber: inv.sequenceNumber,
    issueDateIso: inv.issueDate.toISOString().slice(0, 10),
    invoiceType: inv.invoiceType,
    taxAmount: Number(inv.taxTotal),
    totalAmount: Number(inv.totalAmount),
    previousHash: inv.verifactuPrevHash,
    timestampIso: inv.verifactuTimestamp.toISOString(),
    hash: inv.verifactuHash,
  }));

  const chainVerification = verifyVerifactuChain(chainRecords);

  return {
    events: events.map((ev) => ({
      ...ev,
      invoice: ev.invoice
        ? { ...ev.invoice, totalAmount: Number(ev.invoice.totalAmount) }
        : null,
    })),
    chainVerification: {
      ...chainVerification,
      checkedInvoices: chainRecords.length,
    },
  };
}

// ============================================================================
// COBROS, MOROSIDAD Y REMESAS SEPA
// ============================================================================

export async function listPayments(filters: {
  status?: PaymentStatus;
  method?: PaymentMethod;
  clientId?: string;
}) {
  const payments = await prisma.payment.findMany({
    where: {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.method ? { method: filters.method } : {}),
      ...(filters.clientId ? { clientId: filters.clientId } : {}),
    },
    include: {
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          dniNie: true,
          email: true,
          phone: true,
          iban: true,
          sepaMandateRef: true,
          sepaMandateSignedAt: true,
        },
      },
      invoice: {
        select: { id: true, invoiceNumber: true, dueDate: true, totalAmount: true },
      },
      sepaRemittance: {
        select: { id: true, remittanceCode: true, executionDate: true, status: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return payments.map((p) => ({
    ...p,
    amount: Number(p.amount),
    invoice: p.invoice ? { ...p.invoice, totalAmount: Number(p.invoice.totalAmount) } : null,
  }));
}

export async function createPayment(
  input: CreatePaymentInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const createdPayment = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        invoiceId: input.invoiceId ?? null,
        clientId: input.clientId,
        membershipId: input.membershipId ?? null,
        amount: input.amount,
        method: input.method,
        status: input.status,
        reference: input.reference ?? null,
        paidAt: input.status === PaymentStatus.PAID ? new Date() : null,
        recordedByUserId: actor.userId,
        notes: input.notes ?? null,
      },
      include: {
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            iban: true,
            sepaMandateRef: true,
          },
        },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'PAYMENT_CREATE',
        entityType: 'Payment',
        entityId: payment.id,
        afterData: { amount: Number(payment.amount), method: payment.method, status: payment.status },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return { ...payment, amount: Number(payment.amount) };
  });

  if (createdPayment.status === PaymentStatus.PAID) {
    await dispatchEventNotification({
      clientId: createdPayment.clientId,
      trigger: NotificationTrigger.PAYMENT_RECEIVED,
      recipientName: `${createdPayment.client.firstName} ${createdPayment.client.lastName}`,
      recipientEmail: createdPayment.client.email,
      recipientPhone: createdPayment.client.phone,
      subject: 'Confirmación de cobro recibido - ENTRENAR-T',
      bodyTemplate:
        'Hola {{firstName}}, confirmamos el cobro de {{amount}} ({{invoiceNumber}}). ¡Muchas gracias!',
      vars: {
        firstName: createdPayment.client.firstName,
        amount: `${createdPayment.amount.toFixed(2)} €`,
        invoiceNumber: createdPayment.invoice?.invoiceNumber ?? createdPayment.reference ?? 'Cuota ENTRENAR-T',
      },
      metadata: { paymentId: createdPayment.id },
    });
  }

  return createdPayment;
}

export async function updatePaymentStatus(
  id: string,
  input: UpdatePaymentStatusInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.payment.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Pago no encontrado', 'PAYMENT_NOT_FOUND');
  }

  const updatedPayment = await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.update({
      where: { id },
      data: {
        status: input.status,
        paidAt: input.status === PaymentStatus.PAID ? new Date() : existing.paidAt,
        ...(input.reference !== undefined ? { reference: input.reference } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        client: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'PAYMENT_STATUS_UPDATE',
        entityType: 'Payment',
        entityId: updated.id,
        beforeData: { status: existing.status },
        afterData: { status: updated.status },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return { ...updated, amount: Number(updated.amount) };
  });

  if (updatedPayment.status === PaymentStatus.PAID && existing.status !== PaymentStatus.PAID) {
    await dispatchEventNotification({
      clientId: updatedPayment.clientId,
      trigger: NotificationTrigger.PAYMENT_RECEIVED,
      recipientName: `${updatedPayment.client.firstName} ${updatedPayment.client.lastName}`,
      recipientEmail: updatedPayment.client.email,
      recipientPhone: updatedPayment.client.phone,
      subject: 'Confirmación de cobro recibido - ENTRENAR-T',
      bodyTemplate:
        'Hola {{firstName}}, hemos registrado tu pago de {{amount}} ({{invoiceNumber}}). ¡Muchas gracias!',
      vars: {
        firstName: updatedPayment.client.firstName,
        amount: `${updatedPayment.amount.toFixed(2)} €`,
        invoiceNumber: updatedPayment.invoice?.invoiceNumber ?? updatedPayment.reference ?? 'Recibo ENTRENAR-T',
      },
      metadata: { paymentId: updatedPayment.id },
    });
  }

  return updatedPayment;
}

export async function listSepaRemittances() {
  const remittances = await prisma.sepaRemittance.findMany({
    include: {
      payments: {
        include: {
          client: { select: { id: true, firstName: true, lastName: true, iban: true, sepaMandateRef: true } },
          invoice: { select: { id: true, invoiceNumber: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return remittances.map((r) => ({
    ...r,
    totalAmount: Number(r.totalAmount),
    payments: r.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
  }));
}

export async function createSepaRemittance(
  input: CreateSepaRemittanceInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const payments = await prisma.payment.findMany({
    where: {
      id: { in: input.paymentIds },
      method: PaymentMethod.SEPA_DIRECT_DEBIT,
      status: PaymentStatus.PENDING,
      sepaRemittanceId: null,
    },
    include: {
      client: true,
      invoice: { select: { invoiceNumber: true } },
    },
  });

  if (payments.length === 0) {
    throw new BadRequestError('No hay recibos SEPA pendientes válidos para incluir en la remesa');
  }

  for (const p of payments) {
    if (!p.client.iban || !p.client.sepaMandateRef) {
      throw new BadRequestError(
        `El cliente ${p.client.firstName} ${p.client.lastName} carece de IBAN o mandato SEPA firmado`,
      );
    }
  }

  const remittanceCode = `REM-${input.executionDate.replace(/-/g, '')}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const totalAmount = roundMoney(payments.reduce((acc, p) => acc + Number(p.amount), 0));

  const xmlContent = buildSepaPain008Xml({
    remittanceCode,
    creditorName: input.creditorName,
    creditorIban: input.creditorIban,
    executionDate: input.executionDate,
    transactions: payments.map((p) => ({
      endToEndId: p.reference ?? p.invoice?.invoiceNumber ?? p.id.slice(0, 20),
      amount: Number(p.amount),
      mandateId: p.client.sepaMandateRef!,
      mandateSignedDate: (p.client.sepaMandateSignedAt ?? p.createdAt).toISOString().slice(0, 10),
      debtorName: `${p.client.firstName} ${p.client.lastName}`,
      debtorIban: p.client.iban!,
      concept: p.invoice
        ? `Factura ${p.invoice.invoiceNumber} ENTRENAR-T`
        : `Cuota deportiva ENTRENAR-T`,
    })),
  });

  return prisma.$transaction(async (tx) => {
    const remittance = await tx.sepaRemittance.create({
      data: {
        remittanceCode,
        creditorName: input.creditorName,
        creditorIban: input.creditorIban.replace(/\s+/g, '').toUpperCase(),
        executionDate: new Date(`${input.executionDate}T00:00:00.000Z`),
        totalAmount,
        totalTransactions: payments.length,
        status: 'GENERATED',
        xmlContent,
        createdByUserId: actor.userId,
      },
    });

    await tx.payment.updateMany({
      where: { id: { in: payments.map((p) => p.id) } },
      data: { sepaRemittanceId: remittance.id },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SEPA_REMITTANCE_CREATE',
        entityType: 'SepaRemittance',
        entityId: remittance.id,
        afterData: {
          remittanceCode,
          totalAmount,
          totalTransactions: payments.length,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      ...remittance,
      totalAmount: Number(remittance.totalAmount),
    };
  });
}

export async function getSepaRemittanceXml(id: string) {
  const remittance = await prisma.sepaRemittance.findUnique({
    where: { id },
    include: {
      payments: {
        include: { client: true, invoice: { select: { invoiceNumber: true } } },
      },
    },
  });

  if (!remittance) {
    throw new NotFoundError('Remesa SEPA no encontrada', 'SEPA_REMITTANCE_NOT_FOUND');
  }

  const xml =
    remittance.xmlContent ??
    buildSepaPain008Xml({
      remittanceCode: remittance.remittanceCode,
      creditorName: remittance.creditorName,
      creditorIban: remittance.creditorIban,
      executionDate: remittance.executionDate.toISOString().slice(0, 10),
      transactions: remittance.payments.map((p) => ({
        endToEndId: p.reference ?? p.id.slice(0, 20),
        amount: Number(p.amount),
        mandateId: p.client.sepaMandateRef ?? 'MNDT-SIN-REF',
        mandateSignedDate: (p.client.sepaMandateSignedAt ?? p.createdAt).toISOString().slice(0, 10),
        debtorName: `${p.client.firstName} ${p.client.lastName}`,
        debtorIban: p.client.iban ?? '',
        concept: p.invoice ? `Factura ${p.invoice.invoiceNumber}` : 'Recibo ENTRENAR-T',
      })),
    });

  return {
    xml,
    filename: `sepa-${remittance.remittanceCode}.xml`,
  };
}

// ============================================================================
// PROVEEDORES Y GASTOS POR SEDE
// ============================================================================

export async function listSuppliers() {
  return prisma.supplier.findMany({
    where: { deletedAt: null },
    include: {
      _count: { select: { expenses: { where: { deletedAt: null } } } },
    },
    orderBy: { name: 'asc' },
  });
}

export async function createSupplier(
  input: CreateSupplierInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        name: input.name,
        nif: input.nif,
        email: input.email || null,
        phone: input.phone ?? null,
        address: input.address ?? null,
        iban: input.iban ?? null,
        defaultCategory: input.defaultCategory ?? null,
        isActive: input.isActive,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SUPPLIER_CREATE',
        entityType: 'Supplier',
        entityId: supplier.id,
        afterData: { name: supplier.name, nif: supplier.nif },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return supplier;
  });
}

export async function updateSupplier(
  id: string,
  input: UpdateSupplierInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.supplier.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw new NotFoundError('Proveedor no encontrado', 'SUPPLIER_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.supplier.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.nif !== undefined ? { nif: input.nif } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.iban !== undefined ? { iban: input.iban } : {}),
        ...(input.defaultCategory !== undefined ? { defaultCategory: input.defaultCategory } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SUPPLIER_UPDATE',
        entityType: 'Supplier',
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function softDeleteSupplier(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.supplier.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw new NotFoundError('Proveedor no encontrado', 'SUPPLIER_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.supplier.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SUPPLIER_SOFT_DELETE',
        entityType: 'Supplier',
        entityId: id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}

export async function listExpenses(filters: {
  venueId?: string;
  supplierId?: string;
  category?: string;
  from?: string;
  to?: string;
}) {
  const expenses = await prisma.expense.findMany({
    where: {
      deletedAt: null,
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
      ...(filters.category ? { category: filters.category as never } : {}),
      ...(filters.from || filters.to
        ? {
            expenseDate: {
              ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
              ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    },
    include: {
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
      service: { select: { id: true, code: true, name: true } },
      supplier: { select: { id: true, name: true, nif: true } },
    },
    orderBy: { expenseDate: 'desc' },
  });

  return expenses.map((e) => ({
    ...e,
    subtotal: Number(e.subtotal),
    taxRate: Number(e.taxRate),
    taxAmount: Number(e.taxAmount),
    irpfRate: Number(e.irpfRate),
    irpfAmount: Number(e.irpfAmount),
    totalAmount: Number(e.totalAmount),
  }));
}

export async function createExpense(
  input: CreateExpenseInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const subtotal = roundMoney(input.subtotal);
  const taxAmount = roundMoney(subtotal * (input.taxRate / 100));
  const irpfAmount = roundMoney(subtotal * ((input.irpfRate ?? 0) / 100));
  const totalAmount = roundMoney(subtotal + taxAmount - irpfAmount);

  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        venueId: input.venueId ?? null,
        serviceId: input.serviceId ?? null,
        supplierId: input.supplierId ?? null,
        category: input.category,
        invoiceReference: input.invoiceReference ?? null,
        description: input.description,
        expenseDate: new Date(`${input.expenseDate}T00:00:00.000Z`),
        subtotal,
        taxRate: input.taxRate,
        taxAmount,
        irpfRate: input.irpfRate ?? 0,
        irpfAmount,
        totalAmount,
        isPaid: input.isPaid,
        paidAt: input.isPaid ? new Date() : null,
        receiptUrl: input.receiptUrl ?? null,
        recordedByUserId: actor.userId,
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true } },
        supplier: { select: { id: true, name: true, nif: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'EXPENSE_CREATE',
        entityType: 'Expense',
        entityId: expense.id,
        afterData: { description: expense.description, totalAmount },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      ...expense,
      subtotal: Number(expense.subtotal),
      taxRate: Number(expense.taxRate),
      taxAmount: Number(expense.taxAmount),
      irpfRate: Number(expense.irpfRate),
      irpfAmount: Number(expense.irpfAmount),
      totalAmount: Number(expense.totalAmount),
    };
  });
}

export async function updateExpense(
  id: string,
  input: UpdateExpenseInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.expense.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw new NotFoundError('Gasto no encontrado', 'EXPENSE_NOT_FOUND');
  }

  const subtotal = input.subtotal !== undefined ? roundMoney(input.subtotal) : Number(existing.subtotal);
  const taxRate = input.taxRate !== undefined ? input.taxRate : Number(existing.taxRate);
  const irpfRate = input.irpfRate !== undefined ? input.irpfRate : Number(existing.irpfRate);
  const taxAmount = roundMoney(subtotal * (taxRate / 100));
  const irpfAmount = roundMoney(subtotal * (irpfRate / 100));
  const totalAmount = roundMoney(subtotal + taxAmount - irpfAmount);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.expense.update({
      where: { id },
      data: {
        ...(input.venueId !== undefined ? { venueId: input.venueId } : {}),
        ...(input.serviceId !== undefined ? { serviceId: input.serviceId } : {}),
        ...(input.supplierId !== undefined ? { supplierId: input.supplierId } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.invoiceReference !== undefined ? { invoiceReference: input.invoiceReference } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.expenseDate !== undefined
          ? { expenseDate: new Date(`${input.expenseDate}T00:00:00.000Z`) }
          : {}),
        subtotal,
        taxRate,
        taxAmount,
        irpfRate,
        irpfAmount,
        totalAmount,
        ...(input.isPaid !== undefined
          ? { isPaid: input.isPaid, paidAt: input.isPaid ? new Date() : null }
          : {}),
        ...(input.receiptUrl !== undefined ? { receiptUrl: input.receiptUrl } : {}),
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true } },
        supplier: { select: { id: true, name: true, nif: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'EXPENSE_UPDATE',
        entityType: 'Expense',
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      ...updated,
      subtotal: Number(updated.subtotal),
      taxRate: Number(updated.taxRate),
      taxAmount: Number(updated.taxAmount),
      irpfRate: Number(updated.irpfRate),
      irpfAmount: Number(updated.irpfAmount),
      totalAmount: Number(updated.totalAmount),
    };
  });
}

export async function softDeleteExpense(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.expense.findFirst({ where: { id, deletedAt: null } });
  if (!existing) {
    throw new NotFoundError('Gasto no encontrado', 'EXPENSE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.expense.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'EXPENSE_SOFT_DELETE',
        entityType: 'Expense',
        entityId: id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}

// ============================================================================
// ANALÍTICA EJECUTIVA (MÓDULO 6)
// ============================================================================

export async function getExecutiveAnalytics(filters: {
  venueId?: string;
  serviceId?: string;
  year?: number;
}) {
  const targetYear = filters.year ?? new Date().getUTCFullYear();
  const yearStart = new Date(`${targetYear}-01-01T00:00:00.000Z`);
  const yearEnd = new Date(`${targetYear}-12-31T23:59:59.999Z`);

  const [venues, invoices, expenses, payments, clients, sessions, timeEntries] = await Promise.all([
    prisma.venue.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(filters.venueId ? { id: filters.venueId } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.invoice.findMany({
      where: {
        issueDate: { gte: yearStart, lte: yearEnd },
        ...(filters.venueId ? { venueId: filters.venueId } : {}),
        ...(filters.serviceId
          ? { lines: { some: { serviceId: filters.serviceId } } }
          : {}),
      },
      include: {
        lines: true,
      },
    }),
    prisma.expense.findMany({
      where: {
        deletedAt: null,
        expenseDate: { gte: yearStart, lte: yearEnd },
        ...(filters.venueId ? { venueId: filters.venueId } : {}),
        ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
      },
    }),
    prisma.payment.findMany({
      where: {
        ...(filters.venueId ? { invoice: { venueId: filters.venueId } } : {}),
      },
      include: {
        client: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
        invoice: { select: { id: true, invoiceNumber: true, dueDate: true, venueId: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.clientProfile.findMany({
      where: { deletedAt: null },
      select: { id: true, isActive: true },
    }),
    prisma.classSession.findMany({
      where: {
        deletedAt: null,
        isCancelled: false,
        ...(filters.venueId ? { venueId: filters.venueId } : {}),
        ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
      },
      include: {
        bookings: {
          where: { status: { in: ['RESERVADA', 'ASISTIDA', 'NO_SHOW'] } },
          select: { id: true },
        },
      },
    }),
    prisma.timeEntry.findMany({
      where: {
        workDate: { gte: yearStart, lte: yearEnd },
        ...(filters.venueId ? { venueId: filters.venueId } : {}),
      },
      orderBy: { serverTimestamp: 'asc' },
    }),
  ]);

  const fiscalInvoices = invoices.filter(
    (i) => i.invoiceType !== InvoiceType.PRESUPUESTO && i.status !== InvoiceStatus.CANCELLED,
  );
  const totalRevenue = roundMoney(
    fiscalInvoices.reduce((acc, i) => acc + Number(i.totalAmount), 0),
  );
  const totalExpenses = roundMoney(
    expenses.reduce((acc, e) => acc + Number(e.totalAmount), 0),
  );
  const netMargin = roundMoney(totalRevenue - totalExpenses);
  const marginPercent = totalRevenue > 0 ? roundMoney((netMargin / totalRevenue) * 100) : 0;

  const unpaidPayments = payments.filter(
    (p) => p.status === PaymentStatus.PENDING || p.status === PaymentStatus.FAILED,
  );
  const unpaidAmount = roundMoney(unpaidPayments.reduce((acc, p) => acc + Number(p.amount), 0));

  const totalClients = clients.length;
  const activeClients = clients.filter((c) => c.isActive).length;
  const retentionRatePercent =
    totalClients > 0 ? roundMoney((activeClients / totalClients) * 100) : 0;

  const totalCapacity = sessions.reduce((acc, s) => acc + s.capacity, 0);
  const totalBooked = sessions.reduce((acc, s) => acc + s.bookings.length, 0);
  const avgSessionOccupancyPercent =
    totalCapacity > 0 ? roundMoney((totalBooked / totalCapacity) * 100) : 0;

  // Minutos trabajados agrupados por empleado
  const entriesByEmp = new Map<string, typeof timeEntries>();
  for (const entry of timeEntries) {
    const arr = entriesByEmp.get(entry.employeeId) ?? [];
    arr.push(entry);
    entriesByEmp.set(entry.employeeId, arr);
  }
  let totalMinutes = 0;
  for (const [, empEntries] of entriesByEmp) {
    totalMinutes += computeWorkedMinutes(empEntries).workedMinutes;
  }
  const staffWorkedHours = roundMoney(totalMinutes / 60);

  const venueProfitability = computeVenueProfitability(
    venues,
    fiscalInvoices.map((i) => ({
      venueId: i.venueId,
      invoiceType: i.invoiceType,
      status: i.status,
      totalAmount: Number(i.totalAmount),
    })),
    expenses.map((e) => ({
      venueId: e.venueId,
      totalAmount: Number(e.totalAmount),
    })),
  );

  const quarterlyTaxes = computeQuarterlyTaxSummary(
    fiscalInvoices.map((i) => ({
      invoiceType: i.invoiceType,
      status: i.status,
      issueDate: i.issueDate,
      subtotal: Number(i.subtotal),
      taxTotal: Number(i.taxTotal),
    })),
    expenses.map((e) => ({
      expenseDate: e.expenseDate,
      subtotal: Number(e.subtotal),
      taxAmount: Number(e.taxAmount),
      irpfAmount: Number(e.irpfAmount),
    })),
    targetYear,
  );

  return {
    year: targetYear,
    filters,
    kpis: {
      totalRevenue,
      totalExpenses,
      netMargin,
      marginPercent,
      unpaidAmount,
      overduePaymentsCount: unpaidPayments.length,
      activeClients,
      totalClients,
      retentionRatePercent,
      avgSessionOccupancyPercent,
      staffWorkedHours,
    },
    venueProfitability,
    quarterlyTaxes,
    overduePayments: unpaidPayments.slice(0, 20).map((p) => ({
      ...p,
      amount: Number(p.amount),
    })),
  };
}
