import {
  type InvoiceStatus,
  type InvoiceType,
  type PaymentMethod,
  type PaymentStatus,
} from '@prisma/client';
import { type NextFunction, type Request, type Response } from 'express';
import { ForbiddenError } from '../../shared/errors';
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
import {
  convertQuoteToInvoice,
  createExpense,
  createInvoice,
  createPayment,
  createSepaRemittance,
  createSupplier,
  generateInvoicePdf,
  generateInvoiceVerifactuXml,
  getExecutiveAnalytics,
  getFiscalEventsAndChainStatus,
  getInvoiceById,
  getSepaRemittanceXml,
  listExpenses,
  listInvoiceSeries,
  listInvoices,
  listPayments,
  listSepaRemittances,
  listSuppliers,
  rectifyInvoice,
  softDeleteExpense,
  softDeleteSupplier,
  updateExpense,
  updatePaymentStatus,
  updateSupplier,
} from './billing.service';

export function immutableInvoiceHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(
    new ForbiddenError(
      'Las facturas son inmutables conforme al Reglamento VERI*FACTU (RD 1007/2023). Toda corrección requiere emitir una factura rectificativa.',
      'INVOICE_IMMUTABLE',
    ),
  );
}

export async function listSeriesHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const series = await listInvoiceSeries();
    res.status(200).json({ series });
  } catch (err) {
    next(err);
  }
}

export async function listInvoicesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoices = await listInvoices(
      {
        venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
        invoiceType: req.query.invoiceType as InvoiceType | undefined,
        status: req.query.status as InvoiceStatus | undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      },
      { userId: req.user!.userId, role: req.user!.role },
    );
    res.status(200).json({ invoices });
  } catch (err) {
    next(err);
  }
}

export async function getInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoice = await getInvoiceById(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.status(200).json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function createInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoice = await createInvoice(req.body as CreateInvoiceInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function rectifyInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoice = await rectifyInvoice(req.params.id!, req.body as RectifyInvoiceInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function convertQuoteHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoice = await convertQuoteToInvoice(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function getInvoicePdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const pdf = await generateInvoicePdf(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${pdf.filename}"`);
    res.status(200).send(pdf.buffer);
  } catch (err) {
    next(err);
  }
}

export async function getInvoiceXmlHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await generateInvoiceVerifactuXml(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.status(200).send(result.xml);
  } catch (err) {
    next(err);
  }
}

export async function listFiscalEventsHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getFiscalEventsAndChainStatus();
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function listPaymentsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payments = await listPayments({
      status: req.query.status as PaymentStatus | undefined,
      method: req.query.method as PaymentMethod | undefined,
      clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
    });
    res.status(200).json({ payments });
  } catch (err) {
    next(err);
  }
}

export async function createPaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payment = await createPayment(req.body as CreatePaymentInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ payment });
  } catch (err) {
    next(err);
  }
}

export async function updatePaymentStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payment = await updatePaymentStatus(
      req.params.id!,
      req.body as UpdatePaymentStatusInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({ payment });
  } catch (err) {
    next(err);
  }
}

export async function listSepaRemittancesHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const remittances = await listSepaRemittances();
    res.status(200).json({ remittances });
  } catch (err) {
    next(err);
  }
}

export async function createSepaRemittanceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const remittance = await createSepaRemittance(req.body as CreateSepaRemittanceInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ remittance });
  } catch (err) {
    next(err);
  }
}

export async function getSepaRemittanceXmlHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getSepaRemittanceXml(req.params.id!);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.status(200).send(result.xml);
  } catch (err) {
    next(err);
  }
}

export async function listSuppliersHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const suppliers = await listSuppliers();
    res.status(200).json({ suppliers });
  } catch (err) {
    next(err);
  }
}

export async function createSupplierHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const supplier = await createSupplier(req.body as CreateSupplierInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
}

export async function updateSupplierHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const supplier = await updateSupplier(req.params.id!, req.body as UpdateSupplierInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ supplier });
  } catch (err) {
    next(err);
  }
}

export async function deleteSupplierHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await softDeleteSupplier(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ message: 'Proveedor eliminado correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function listExpensesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const expenses = await listExpenses({
      venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      supplierId: typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });
    res.status(200).json({ expenses });
  } catch (err) {
    next(err);
  }
}

export async function createExpenseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const expense = await createExpense(req.body as CreateExpenseInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ expense });
  } catch (err) {
    next(err);
  }
}

export async function updateExpenseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const expense = await updateExpense(req.params.id!, req.body as UpdateExpenseInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ expense });
  } catch (err) {
    next(err);
  }
}

export async function deleteExpenseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await softDeleteExpense(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ message: 'Gasto eliminado correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function executiveAnalyticsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getExecutiveAnalytics({
      venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
      year: typeof req.query.year === 'number' ? req.query.year : undefined,
    });
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}
