import crypto from 'node:crypto';
import {
  ClientType,
  DemandStatus,
  NotificationTrigger,
  type Prisma,
  type Role,
} from '@prisma/client';
import QRCode from 'qrcode';
import { env } from '../../config/env';
import { recordAuditLog } from '../../shared/audit';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import { dispatchDemandNotification } from '../notifications/notifications.service';
import {
  type ConvertToClientInput,
  type CreateFormTemplateInput,
  type FormFieldDefinition,
  type PublicSubmitInput,
  type UpdateDemandStatusInput,
  type UpdateFormTemplateInput,
} from './forms.schema';

function buildPublicFormUrl(slug: string): string {
  const origin = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:5173';
  return `${origin.replace(/\/+$/, '')}/f/${slug}`;
}

function generateQrToken(): string {
  return `ENT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export function extractBirthDateFromSubmission(
  explicitBirthDate: string | null | undefined,
  answersObj: Record<string, unknown>,
): Date | null {
  const candidates = [explicitBirthDate, answersObj.childBirthDate, answersObj.birthDate];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed || /^\d+$/.test(trimmed)) continue;
    const parsedMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedMs)) {
      return new Date(trimmed);
    }
  }
  return null;
}

function extractTemplateFields(schemaJson: unknown): {
  fields: FormFieldDefinition[];
  requiresInstitutionData: boolean;
} {
  if (!schemaJson || typeof schemaJson !== 'object') {
    return { fields: [], requiresInstitutionData: false };
  }
  const obj = schemaJson as Record<string, unknown>;
  const rawFields = Array.isArray(obj.fields) ? obj.fields : [];
  const fields = rawFields.filter(
    (f): f is FormFieldDefinition =>
      Boolean(f && typeof f === 'object' && 'name' in f && 'label' in f),
  );
  return {
    fields,
    requiresInstitutionData: Boolean(obj.requiresInstitutionData),
  };
}

export async function getPublicFormBySlug(slug: string) {
  const service = await prisma.service.findFirst({
    where: {
      deletedAt: null,
      isActive: true,
      OR: [{ slug }, { publicFormSlug: slug }],
      venue: { deletedAt: null, isActive: true },
    },
    include: {
      venue: {
        select: {
          id: true,
          code: true,
          name: true,
          slug: true,
          type: true,
          colorHex: true,
          address: true,
          city: true,
        },
      },
      formTemplates: {
        where: { deletedAt: null, isActive: true },
        orderBy: { version: 'desc' },
        take: 1,
      },
    },
  });

  if (!service) {
    throw new NotFoundError('Formulario público no encontrado', 'PUBLIC_FORM_NOT_FOUND');
  }

  const publicUrl = buildPublicFormUrl(service.publicFormSlug);
  const qrDataUrl = await QRCode.toDataURL(publicUrl, { width: 320, margin: 2 });

  return {
    service: {
      ...service,
      basePrice: Number(service.basePrice),
      taxRate: Number(service.taxRate),
      formTemplates: undefined,
    },
    formTemplate: service.formTemplates[0] ?? null,
    publicUrl,
    qrDataUrl,
  };
}

export async function getPublicFormQr(slug: string, format: 'png' | 'svg') {
  const service = await prisma.service.findFirst({
    where: {
      deletedAt: null,
      isActive: true,
      OR: [{ slug }, { publicFormSlug: slug }],
      venue: { deletedAt: null, isActive: true },
    },
  });

  if (!service) {
    throw new NotFoundError('Servicio público no encontrado', 'PUBLIC_FORM_NOT_FOUND');
  }

  const publicUrl = buildPublicFormUrl(service.publicFormSlug);

  if (format === 'svg') {
    const svg = await QRCode.toString(publicUrl, { type: 'svg', width: 320, margin: 2 });
    return {
      contentType: 'image/svg+xml',
      filename: `qr-${service.publicFormSlug}.svg`,
      data: svg,
    };
  }

  const buffer = await QRCode.toBuffer(publicUrl, { width: 420, margin: 2 });
  return {
    contentType: 'image/png',
    filename: `qr-${service.publicFormSlug}.png`,
    data: buffer,
  };
}

export async function submitPublicForm(
  slug: string,
  input: PublicSubmitInput,
  _meta: { ipAddress?: string; userAgent?: string },
) {
  const service = await prisma.service.findFirst({
    where: {
      deletedAt: null,
      isActive: true,
      OR: [{ slug }, { publicFormSlug: slug }],
      venue: { deletedAt: null, isActive: true },
    },
    include: {
      venue: true,
      formTemplates: {
        where: { deletedAt: null, isActive: true },
        orderBy: { version: 'desc' },
        take: 1,
      },
    },
  });

  if (!service) {
    throw new NotFoundError('Formulario público no disponible', 'PUBLIC_FORM_NOT_FOUND');
  }

  const template = service.formTemplates[0] ?? null;
  const { fields, requiresInstitutionData } = extractTemplateFields(template?.schemaJson);

  const isMinorFlow = service.requiresLegalGuardian || input.isMinor;
  if (isMinorFlow) {
    if (!input.guardianName?.trim() || (!input.guardianPhone?.trim() && !input.guardianEmail?.trim())) {
      throw new BadRequestError(
        'Para menores o este servicio son obligatorios el nombre del tutor legal y un teléfono o email de contacto',
        { guardianName: ['Requerido para menores / tutor legal'] },
      );
    }
  }

  if (service.requiresMedicalInfo && input.hasMedicalNotes && input.medicalConsentAccepted === false) {
    throw new BadRequestError(
      'Es necesario aceptar el consentimiento RGPD Art. 9 para registrar información médica',
      { medicalConsentAccepted: ['Consentimiento RGPD requerido'] },
    );
  }

  if (
    (requiresInstitutionData || service.venue.type === 'INSTITUTIONAL_EXTERNAL') &&
    requiresInstitutionData &&
    (!input.institutionName?.trim() || !input.institutionCif?.trim())
  ) {
    throw new BadRequestError(
      'Este servicio institucional requiere razón social y CIF de la entidad',
      { institutionName: ['Requerido'], institutionCif: ['Requerido'] },
    );
  }

  const missingRequiredFields: string[] = [];
  for (const field of fields) {
    if (!field.required) continue;
    const val = input.answersJson[field.name];
    const isEmpty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim() === '') ||
      (typeof val === 'boolean' && field.type === 'checkbox' && val === false);
    if (isEmpty) {
      missingRequiredFields.push(field.label);
    }
  }

  if (missingRequiredFields.length > 0) {
    throw new BadRequestError(
      `Faltan campos obligatorios del formulario: ${missingRequiredFields.join(', ')}`,
      { missingFields: missingRequiredFields },
    );
  }

  const mergedAnswers: Record<string, unknown> = {
    ...input.answersJson,
    ...(input.medicalNotes ? { medicalNotes: input.medicalNotes } : {}),
    ...(input.medicalConsentAccepted !== undefined
      ? { medicalConsentAccepted: input.medicalConsentAccepted }
      : {}),
  };

  const submission = await prisma.$transaction(async (tx) => {
    const created = await tx.demandSubmission.create({
      data: {
        venueId: service.venueId,
        serviceId: service.id,
        formTemplateId: template?.id ?? null,
        status: DemandStatus.CONSULTA,
        applicantFirstName: input.applicantFirstName,
        applicantLastName: input.applicantLastName,
        applicantEmail: input.applicantEmail,
        applicantPhone: input.applicantPhone ?? null,
        applicantDni: input.applicantDni ?? null,
        isMinor: isMinorFlow,
        guardianName: input.guardianName ?? null,
        guardianDni: input.guardianDni ?? null,
        guardianPhone: input.guardianPhone ?? null,
        guardianEmail: input.guardianEmail || null,
        institutionName: input.institutionName ?? null,
        institutionCif: input.institutionCif ?? null,
        hasMedicalNotes: Boolean(input.hasMedicalNotes || input.medicalNotes),
        answersJson: mergedAnswers as Prisma.InputJsonValue,
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true, publicFormSlug: true } },
      },
    });

    await tx.demandStatusHistory.create({
      data: {
        demandId: created.id,
        fromStatus: null,
        toStatus: DemandStatus.CONSULTA,
        notes: 'Solicitud recibida vía formulario público',
      },
    });

    return created;
  });

  const notifications = await dispatchDemandNotification(
    submission.id,
    NotificationTrigger.DEMAND_RECEIVED,
  );

  return { submission, notifications };
}

export async function listFormTemplates(filters: {
  venueId?: string;
  serviceId?: string;
  includeInactive?: boolean;
}) {
  return prisma.formTemplate.findMany({
    where: {
      deletedAt: null,
      ...(filters.includeInactive ? {} : { isActive: true }),
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
    },
    include: {
      service: {
        select: {
          id: true,
          code: true,
          name: true,
          publicFormSlug: true,
          venue: { select: { id: true, name: true, colorHex: true } },
        },
      },
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
    },
    orderBy: [{ updatedAt: 'desc' }],
  });
}

export async function createFormTemplate(
  input: CreateFormTemplateInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  if (input.serviceId) {
    const service = await prisma.service.findFirst({
      where: { id: input.serviceId, deletedAt: null },
    });
    if (!service) {
      throw new NotFoundError('Servicio asociado no encontrado', 'SERVICE_NOT_FOUND');
    }
  }

  return prisma.$transaction(async (tx) => {
    const template = await tx.formTemplate.create({
      data: {
        venueId: input.venueId ?? null,
        serviceId: input.serviceId ?? null,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        version: input.version,
        schemaJson: input.schemaJson as Prisma.InputJsonValue,
        isActive: input.isActive,
      },
      include: {
        service: { select: { id: true, code: true, name: true, publicFormSlug: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'FORM_TEMPLATE_CREATE',
        entityType: 'FormTemplate',
        entityId: template.id,
        afterData: { code: template.code, serviceId: template.serviceId },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return template;
  });
}

export async function updateFormTemplate(
  id: string,
  input: UpdateFormTemplateInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.formTemplate.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Plantilla de formulario no encontrada', 'FORM_TEMPLATE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.formTemplate.update({
      where: { id },
      data: {
        ...(input.venueId !== undefined ? { venueId: input.venueId } : {}),
        ...(input.serviceId !== undefined ? { serviceId: input.serviceId } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.version !== undefined ? { version: input.version } : {}),
        ...(input.schemaJson !== undefined
          ? { schemaJson: input.schemaJson as Prisma.InputJsonValue }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        service: { select: { id: true, code: true, name: true, publicFormSlug: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'FORM_TEMPLATE_UPDATE',
        entityType: 'FormTemplate',
        entityId: updated.id,
        beforeData: { version: existing.version, isActive: existing.isActive },
        afterData: { version: updated.version, isActive: updated.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function softDeleteFormTemplate(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.formTemplate.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Plantilla de formulario no encontrada', 'FORM_TEMPLATE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.formTemplate.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'FORM_TEMPLATE_SOFT_DELETE',
        entityType: 'FormTemplate',
        entityId: deleted.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}

export async function listSubmissions(filters: {
  venueId?: string;
  serviceId?: string;
  status?: DemandStatus;
  search?: string;
}) {
  return prisma.demandSubmission.findMany({
    where: {
      deletedAt: null,
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.search
        ? {
            OR: [
              { applicantFirstName: { contains: filters.search, mode: 'insensitive' } },
              { applicantLastName: { contains: filters.search, mode: 'insensitive' } },
              { applicantEmail: { contains: filters.search, mode: 'insensitive' } },
              { applicantPhone: { contains: filters.search, mode: 'insensitive' } },
              { institutionName: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
      service: {
        select: {
          id: true,
          code: true,
          name: true,
          publicFormSlug: true,
          requiresMedicalInfo: true,
          requiresLegalGuardian: true,
        },
      },
      clientProfile: {
        select: { id: true, firstName: true, lastName: true, clientType: true, qrAccessToken: true },
      },
      statusHistory: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
      notificationLogs: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
    },
    orderBy: { submittedAt: 'desc' },
  });
}

export async function listMySubmissions(user: { userId: string; email: string }) {
  return prisma.demandSubmission.findMany({
    where: {
      deletedAt: null,
      OR: [
        { applicantEmail: user.email },
        { clientProfile: { userId: user.userId } },
      ],
    },
    include: {
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
      service: { select: { id: true, code: true, name: true, publicFormSlug: true } },
      statusHistory: { orderBy: { createdAt: 'desc' }, take: 5 },
    },
    orderBy: { submittedAt: 'desc' },
  });
}

export async function getSubmissionById(
  id: string,
  actor: { userId: string; email: string; role: Role },
) {
  const submission = await prisma.demandSubmission.findFirst({
    where: { id, deletedAt: null },
    include: {
      venue: true,
      service: true,
      formTemplate: true,
      clientProfile: true,
      statusHistory: { orderBy: { createdAt: 'desc' } },
      notificationLogs: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!submission) {
    throw new NotFoundError('Solicitud de demanda no encontrada', 'DEMAND_NOT_FOUND');
  }

  if (actor.role === 'CLIENTE') {
    const isOwner =
      submission.applicantEmail.toLowerCase() === actor.email.toLowerCase() ||
      submission.clientProfile?.userId === actor.userId;
    if (!isOwner) {
      throw new ForbiddenError('No tienes permiso para ver esta solicitud');
    }
  }

  return submission;
}

function resolveNotificationTriggerForStatus(
  status: DemandStatus,
  missingFields?: string[],
): NotificationTrigger | null {
  if (missingFields && missingFields.length > 0) {
    return NotificationTrigger.DEMAND_MISSING_DATA;
  }
  switch (status) {
    case DemandStatus.LISTA_ESPERA:
      return NotificationTrigger.DEMAND_WAITLIST;
    case DemandStatus.PENDIENTE_DOCUMENTACION_PAGO:
      return NotificationTrigger.DEMAND_DOCS_PENDING;
    case DemandStatus.CONFIRMADO:
    case DemandStatus.ACTIVO:
      return NotificationTrigger.DEMAND_CONFIRMED;
    default:
      return null;
  }
}

export async function updateSubmissionStatus(
  id: string,
  input: UpdateDemandStatusInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.demandSubmission.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Solicitud de demanda no encontrada', 'DEMAND_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const submission = await tx.demandSubmission.update({
      where: { id },
      data: {
        status: input.status,
        ...(input.internalNotes !== undefined ? { internalNotes: input.internalNotes } : {}),
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true, publicFormSlug: true } },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });

    await tx.demandStatusHistory.create({
      data: {
        demandId: id,
        fromStatus: existing.status,
        toStatus: input.status,
        changedByUserId: actor.userId,
        notes: input.notes ?? null,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'DEMAND_STATUS_UPDATE',
        entityType: 'DemandSubmission',
        entityId: id,
        beforeData: { status: existing.status },
        afterData: { status: input.status, notes: input.notes ?? null },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return submission;
  });

  const trigger =
    input.notify !== false
      ? (input.trigger ?? resolveNotificationTriggerForStatus(input.status, input.missingFields))
      : null;

  const notifications = trigger
    ? await dispatchDemandNotification(id, trigger, {
        missingFields: input.missingFields?.join(', ') ?? '',
      })
    : [];

  return { submission: updated, notifications };
}

export async function convertSubmissionToClient(
  id: string,
  input: ConvertToClientInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const submission = await prisma.demandSubmission.findFirst({
    where: { id, deletedAt: null },
    include: { clientProfile: true },
  });

  if (!submission) {
    throw new NotFoundError('Solicitud de demanda no encontrada', 'DEMAND_NOT_FOUND');
  }

  if (submission.clientProfile) {
    return { client: submission.clientProfile, submission, alreadyExisted: true };
  }

  const inferredType: ClientType =
    input.clientType ??
    (submission.isMinor
      ? ClientType.MINOR
      : submission.institutionName || submission.institutionCif
        ? ClientType.INSTITUTION
        : submission.hasMedicalNotes
          ? ClientType.SPECIAL_NEEDS
          : ClientType.INDIVIDUAL);

  const answersObj =
    submission.answersJson && typeof submission.answersJson === 'object'
      ? (submission.answersJson as Record<string, unknown>)
      : {};
  const medicalFromAnswers =
    typeof answersObj.medicalNotes === 'string' ? answersObj.medicalNotes : null;

  const result = await prisma.$transaction(async (tx) => {
    let guardianId: string | null = null;

    if (inferredType === ClientType.MINOR && submission.guardianName) {
      const existingGuardian = submission.guardianEmail
        ? await tx.clientProfile.findFirst({
            where: { email: submission.guardianEmail, deletedAt: null },
          })
        : null;

      if (existingGuardian) {
        guardianId = existingGuardian.id;
      } else {
        const parts = submission.guardianName.trim().split(/\s+/);
        const guardianFirstName = parts[0] ?? submission.guardianName;
        const guardianLastName = parts.slice(1).join(' ') || 'Tutor Legal';
        const guardian = await tx.clientProfile.create({
          data: {
            clientType: ClientType.INDIVIDUAL,
            firstName: guardianFirstName,
            lastName: guardianLastName,
            dniNie: submission.guardianDni ?? null,
            email: submission.guardianEmail ?? null,
            phone: submission.guardianPhone ?? null,
            qrAccessToken: generateQrToken(),
            notes: `Tutor legal creado automáticamente desde demanda ${submission.id}`,
          },
        });
        guardianId = guardian.id;
      }
    }

    const client = await tx.clientProfile.create({
      data: {
        clientType: inferredType,
        firstName: submission.applicantFirstName,
        lastName: submission.applicantLastName,
        dniNie: submission.applicantDni ?? null,
        birthDate: extractBirthDateFromSubmission(input.birthDate, answersObj),
        email: submission.applicantEmail,
        phone: submission.applicantPhone ?? null,
        address: input.address ?? null,
        city: input.city ?? null,
        postalCode: input.postalCode ?? null,
        guardianId,
        guardianRelationship:
          inferredType === ClientType.MINOR
            ? (input.guardianRelationship ?? 'PROGENITOR_TUTOR')
            : null,
        institutionName: submission.institutionName ?? null,
        institutionCif: submission.institutionCif ?? null,
        contactPersonName: input.contactPersonName ?? null,
        medicalInfoProtected: input.medicalInfoProtected ?? medicalFromAnswers,
        medicalConsentSignedAt:
          input.medicalInfoProtected || medicalFromAnswers ? new Date() : null,
        emergencyContactName: submission.guardianName ?? null,
        emergencyContactPhone: submission.guardianPhone ?? null,
        qrAccessToken: generateQrToken(),
        iban: input.iban ?? null,
        sepaMandateRef: input.sepaMandateRef ?? null,
        sepaMandateSignedAt: input.sepaMandateRef ? new Date() : null,
        notes: input.notes ?? submission.internalNotes ?? null,
      },
      include: {
        guardian: true,
      },
    });

    const shouldPromoteStatus =
      submission.status === DemandStatus.CONSULTA ||
      submission.status === DemandStatus.PENDIENTE_REVISION ||
      submission.status === DemandStatus.LISTA_ESPERA ||
      submission.status === DemandStatus.PENDIENTE_DOCUMENTACION_PAGO;

    const nextStatus = shouldPromoteStatus ? DemandStatus.CONFIRMADO : submission.status;

    const updatedSubmission = await tx.demandSubmission.update({
      where: { id: submission.id },
      data: {
        clientProfileId: client.id,
        status: nextStatus,
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true } },
      },
    });

    if (nextStatus !== submission.status) {
      await tx.demandStatusHistory.create({
        data: {
          demandId: submission.id,
          fromStatus: submission.status,
          toStatus: nextStatus,
          changedByUserId: actor.userId,
          notes: `Convertido a ficha CRM (${client.id})`,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'DEMAND_CONVERT_TO_CLIENT',
        entityType: 'ClientProfile',
        entityId: client.id,
        afterData: {
          demandId: submission.id,
          clientType: client.clientType,
          guardianId,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return { client, submission: updatedSubmission, alreadyExisted: false };
  });

  return result;
}
