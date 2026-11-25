import { NotificationChannel, NotificationTrigger, type Role } from '@prisma/client';
import { env } from '../../config/env';
import { recordAuditLog } from '../../shared/audit';
import { BadRequestError, ConflictError, NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import {
  buildWhatsAppUrl,
  renderNotificationTemplate,
  type TemplateVariables,
} from './notifications.renderer';
import {
  type CreateTemplateInput,
  type SendNotificationInput,
  type UpdateTemplateInput,
} from './notifications.schema';

export async function listNotificationTemplates(filters: {
  serviceId?: string;
  trigger?: NotificationTrigger;
  channel?: NotificationChannel;
  includeInactive?: boolean;
}) {
  return prisma.serviceNotificationTemplate.findMany({
    where: {
      ...(filters.includeInactive ? {} : { isActive: true }),
      ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
      ...(filters.trigger ? { trigger: filters.trigger } : {}),
      ...(filters.channel ? { channel: filters.channel } : {}),
    },
    include: {
      service: {
        select: {
          id: true,
          code: true,
          name: true,
          slug: true,
          venue: {
            select: { id: true, name: true, colorHex: true },
          },
        },
      },
    },
    orderBy: [{ serviceId: 'asc' }, { trigger: 'asc' }, { channel: 'asc' }],
  });
}

export async function createNotificationTemplate(
  input: CreateTemplateInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const service = await prisma.service.findFirst({
    where: { id: input.serviceId, deletedAt: null },
  });

  if (!service) {
    throw new NotFoundError('Servicio no encontrado', 'SERVICE_NOT_FOUND');
  }

  const existing = await prisma.serviceNotificationTemplate.findUnique({
    where: {
      serviceId_trigger_channel: {
        serviceId: input.serviceId,
        trigger: input.trigger,
        channel: input.channel,
      },
    },
  });

  if (existing) {
    throw new ConflictError(
      'Ya existe una plantilla para ese servicio, disparador y canal',
      'TEMPLATE_ALREADY_EXISTS',
    );
  }

  return prisma.$transaction(async (tx) => {
    const template = await tx.serviceNotificationTemplate.create({
      data: {
        serviceId: input.serviceId,
        trigger: input.trigger,
        channel: input.channel,
        subject: input.subject ?? null,
        bodyTemplate: input.bodyTemplate,
        isActive: input.isActive,
      },
      include: {
        service: {
          select: { id: true, code: true, name: true, slug: true },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'NOTIFICATION_TEMPLATE_CREATE',
        entityType: 'ServiceNotificationTemplate',
        entityId: template.id,
        afterData: {
          serviceId: template.serviceId,
          trigger: template.trigger,
          channel: template.channel,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return template;
  });
}

export async function updateNotificationTemplate(
  id: string,
  input: UpdateTemplateInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.serviceNotificationTemplate.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new NotFoundError('Plantilla no encontrada', 'TEMPLATE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.serviceNotificationTemplate.update({
      where: { id },
      data: {
        ...(input.subject !== undefined ? { subject: input.subject } : {}),
        ...(input.bodyTemplate !== undefined ? { bodyTemplate: input.bodyTemplate } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        service: {
          select: { id: true, code: true, name: true, slug: true },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'NOTIFICATION_TEMPLATE_UPDATE',
        entityType: 'ServiceNotificationTemplate',
        entityId: updated.id,
        beforeData: { isActive: existing.isActive },
        afterData: { isActive: updated.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function deleteNotificationTemplate(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.serviceNotificationTemplate.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new NotFoundError('Plantilla no encontrada', 'TEMPLATE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.serviceNotificationTemplate.delete({
      where: { id },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'NOTIFICATION_TEMPLATE_DELETE',
        entityType: 'ServiceNotificationTemplate',
        entityId: id,
        beforeData: {
          serviceId: existing.serviceId,
          trigger: existing.trigger,
          channel: existing.channel,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}

export async function listNotificationLogs(filters: {
  demandId?: string;
  serviceId?: string;
  clientId?: string;
  channel?: NotificationChannel;
  trigger?: NotificationTrigger;
  limit?: number;
}) {
  const logs = await prisma.notificationLog.findMany({
    where: {
      ...(filters.demandId ? { demandId: filters.demandId } : {}),
      ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
      ...(filters.clientId ? { clientId: filters.clientId } : {}),
      ...(filters.channel ? { channel: filters.channel } : {}),
      ...(filters.trigger ? { trigger: filters.trigger } : {}),
    },
    include: {
      service: {
        select: { id: true, name: true, code: true },
      },
      demand: {
        select: {
          id: true,
          applicantFirstName: true,
          applicantLastName: true,
          applicantEmail: true,
          applicantPhone: true,
          status: true,
        },
      },
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          qrAccessToken: true,
        },
      },
      automationRule: {
        select: {
          id: true,
          code: true,
          name: true,
          category: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: filters.limit ?? 80,
  });

  return logs.map((log) => {
    const metaObj =
      log.metadataJson && typeof log.metadataJson === 'object'
        ? (log.metadataJson as Record<string, unknown>)
        : {};
    const metaWaUrl = typeof metaObj.whatsappUrl === 'string' ? metaObj.whatsappUrl : null;
    return {
      ...log,
      whatsappUrl:
        metaWaUrl ??
        (log.channel === 'WHATSAPP'
          ? buildWhatsAppUrl(
              log.recipientPhone ?? log.client?.phone ?? log.demand?.applicantPhone,
              log.bodyRendered,
            )
          : null),
    };
  });
}

function buildDefaultFrontendUrl(slug?: string): string {
  const origin = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:5173';
  return slug ? `${origin}/f/${slug}` : origin;
}

function defaultBodyForTrigger(trigger: NotificationTrigger): string {
  switch (trigger) {
    case 'DEMAND_RECEIVED':
      return 'Hola {{applicantFirstName}}, hemos recibido tu solicitud para {{serviceName}} en {{venueName}}. Nuestro equipo la revisará en breve.';
    case 'DEMAND_WAITLIST':
      return 'Hola {{applicantFirstName}}, tu solicitud para {{serviceName}} ({{venueName}}) ha pasado a lista de espera. Te avisaremos en cuanto quede una plaza disponible.';
    case 'DEMAND_MISSING_DATA':
      return 'Hola {{applicantFirstName}}, necesitamos completar algunos datos ({{missingFields}}) para avanzar con tu solicitud en {{serviceName}}. Puedes revisarlo en {{actionUrl}}.';
    case 'DEMAND_DOCS_PENDING':
      return 'Hola {{applicantFirstName}}, tu plaza en {{serviceName}} está preasignada. Necesitamos la firma de documentación y pago para confirmarla.';
    case 'DEMAND_CONFIRMED':
      return '¡Enhorabuena {{applicantFirstName}}! Tu plaza en {{serviceName}} ({{venueName}}) ha sido confirmada.';
    case 'ACTIVITY_PRE_INFO':
      return 'Hola {{applicantFirstName}}, te enviamos la información previa para tu actividad {{serviceName}} en {{venueName}}.';
    case 'ACTIVITY_DURING_INFO':
      return 'Hola {{applicantFirstName}}, seguimiento durante tu actividad {{serviceName}} en {{venueName}}.';
    case 'ACTIVITY_POST_INFO':
      return 'Hola {{applicantFirstName}}, gracias por participar en {{serviceName}} ({{venueName}}). ¡Esperamos verte pronto!';
    default:
      return 'Hola {{applicantFirstName}}, actualización sobre {{serviceName}} en {{venueName}}.';
  }
}

export async function dispatchDemandNotification(
  demandId: string,
  trigger: NotificationTrigger,
  extraVars: TemplateVariables = {},
) {
  const demand = await prisma.demandSubmission.findFirst({
    where: { id: demandId, deletedAt: null },
    include: {
      service: true,
      venue: true,
    },
  });

  if (!demand) {
    throw new NotFoundError('Solicitud de demanda no encontrada', 'DEMAND_NOT_FOUND');
  }

  const vars: TemplateVariables = {
    applicantFirstName: demand.applicantFirstName,
    applicantLastName: demand.applicantLastName,
    applicantFullName: `${demand.applicantFirstName} ${demand.applicantLastName}`,
    serviceName: demand.service.name,
    venueName: demand.venue.name,
    actionUrl: buildDefaultFrontendUrl(demand.service.publicFormSlug),
    missingFields: '',
    ...extraVars,
  };

  const templates = await prisma.serviceNotificationTemplate.findMany({
    where: {
      serviceId: demand.serviceId,
      trigger,
      isActive: true,
    },
  });

  const targetPhone = demand.guardianPhone ?? demand.applicantPhone ?? null;
  const targetEmail = demand.guardianEmail ?? demand.applicantEmail;

  const entriesToCreate =
    templates.length > 0
      ? templates.map((tpl) => ({
          channel: tpl.channel,
          subject: tpl.subject ? renderNotificationTemplate(tpl.subject, vars) : null,
          bodyRendered: renderNotificationTemplate(tpl.bodyTemplate, vars),
        }))
      : [
          {
            channel: NotificationChannel.EMAIL,
            subject: `${demand.service.name} - Actualización de solicitud`,
            bodyRendered: renderNotificationTemplate(defaultBodyForTrigger(trigger), vars),
          },
        ];

  const createdLogs = await Promise.all(
    entriesToCreate.map(async (entry) => {
      const log = await prisma.notificationLog.create({
        data: {
          serviceId: demand.serviceId,
          demandId: demand.id,
          recipientEmail: entry.channel === 'EMAIL' ? targetEmail : null,
          recipientPhone: entry.channel === 'WHATSAPP' || entry.channel === 'SMS' ? targetPhone : null,
          channel: entry.channel,
          trigger,
          subject: entry.subject,
          bodyRendered: entry.bodyRendered,
          status: entry.channel === 'WHATSAPP' ? 'READY_WHATSAPP' : 'SENT_SIMULATED',
          sentAt: new Date(),
        },
      });

      return {
        ...log,
        whatsappUrl:
          entry.channel === 'WHATSAPP' ? buildWhatsAppUrl(targetPhone, entry.bodyRendered) : null,
      };
    }),
  );

  return createdLogs;
}

export async function sendManualNotification(
  input: SendNotificationInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const demand = input.demandId
    ? await prisma.demandSubmission.findFirst({
        where: { id: input.demandId, deletedAt: null },
        include: { service: true, venue: true },
      })
    : null;

  if (input.demandId && !demand) {
    throw new NotFoundError('Solicitud de demanda no encontrada', 'DEMAND_NOT_FOUND');
  }

  const serviceId = input.serviceId ?? demand?.serviceId;
  const service = serviceId
    ? await prisma.service.findFirst({
        where: { id: serviceId, deletedAt: null },
        include: { venue: true },
      })
    : null;

  const template = input.templateId
    ? await prisma.serviceNotificationTemplate.findUnique({ where: { id: input.templateId } })
    : serviceId && input.trigger
      ? await prisma.serviceNotificationTemplate.findUnique({
          where: {
            serviceId_trigger_channel: {
              serviceId,
              trigger: input.trigger,
              channel: input.channel,
            },
          },
        })
      : null;

  const trigger = input.trigger ?? template?.trigger ?? NotificationTrigger.ACTIVITY_PRE_INFO;

  const vars: TemplateVariables = {
    applicantFirstName: demand?.applicantFirstName ?? '',
    applicantLastName: demand?.applicantLastName ?? '',
    applicantFullName: demand
      ? `${demand.applicantFirstName} ${demand.applicantLastName}`
      : '',
    serviceName: service?.name ?? demand?.service.name ?? 'ENTRENAR-T',
    venueName: service?.venue.name ?? demand?.venue.name ?? 'ENTRENAR-T',
    actionUrl: buildDefaultFrontendUrl(service?.publicFormSlug ?? demand?.service.publicFormSlug),
    missingFields: '',
    ...input.vars,
  };

  const rawBody = input.customBody ?? template?.bodyTemplate ?? defaultBodyForTrigger(trigger);
  if (!rawBody.trim()) {
    throw new BadRequestError('Debe indicar un cuerpo de mensaje o una plantilla válida');
  }

  const bodyRendered = renderNotificationTemplate(rawBody, vars);
  const rawSubject = input.subject ?? template?.subject ?? null;
  const subjectRendered = rawSubject ? renderNotificationTemplate(rawSubject, vars) : null;

  const recipientEmail =
    input.recipientEmail ?? demand?.guardianEmail ?? demand?.applicantEmail ?? null;
  const recipientPhone =
    input.recipientPhone ?? demand?.guardianPhone ?? demand?.applicantPhone ?? null;

  const log = await prisma.$transaction(async (tx) => {
    const created = await tx.notificationLog.create({
      data: {
        serviceId: serviceId ?? null,
        demandId: demand?.id ?? null,
        recipientEmail: input.channel === 'EMAIL' ? recipientEmail : null,
        recipientPhone:
          input.channel === 'WHATSAPP' || input.channel === 'SMS' ? recipientPhone : null,
        channel: input.channel,
        trigger,
        subject: subjectRendered,
        bodyRendered,
        status: input.channel === 'WHATSAPP' ? 'READY_WHATSAPP' : 'SENT_SIMULATED',
        sentAt: new Date(),
      },
      include: {
        service: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'NOTIFICATION_SEND',
        entityType: 'NotificationLog',
        entityId: created.id,
        afterData: {
          channel: created.channel,
          trigger: created.trigger,
          demandId: created.demandId,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return created;
  });

  const whatsappUrl =
    input.channel === 'WHATSAPP' ? buildWhatsAppUrl(recipientPhone, bodyRendered) : null;

  return { log, whatsappUrl };
}
