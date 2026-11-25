import { NotificationChannel, NotificationTrigger, type Prisma, type Role } from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import { BadRequestError, NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import {
  evaluateBirthdayClients,
  evaluateExpiringHrCerts,
  evaluateExpiringMemberships,
  evaluateInactiveClients,
  evaluateOpenShifts,
  evaluateOverduePayments,
  evaluateStaleDemands,
  evaluateUpcomingClassReminders,
} from './automations.logic';
import { deliverNotificationDemo } from './notifications.dispatcher';
import {
  renderNotificationTemplate,
  type TemplateVariables,
} from './notifications.renderer';
import {
  type RunAutomationsInput,
  type SendDemoTestInput,
  type UpdateAutomationRuleInput,
} from './notifications.schema';

export async function listAutomationRules() {
  return prisma.automationRule.findMany({
    orderBy: [{ category: 'asc' }, { code: 'asc' }],
  });
}

export async function updateAutomationRule(
  id: string,
  input: UpdateAutomationRuleInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.automationRule.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Regla de automatización no encontrada', 'AUTOMATION_RULE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.automationRule.update({
      where: { id },
      data: {
        ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
        ...(input.channels !== undefined ? { channels: input.channels } : {}),
        ...(input.scheduleLabel !== undefined ? { scheduleLabel: input.scheduleLabel } : {}),
        ...(input.configJson !== undefined
          ? { configJson: input.configJson as Prisma.InputJsonValue }
          : {}),
        ...(input.subjectTemplate !== undefined
          ? { subjectTemplate: input.subjectTemplate }
          : {}),
        ...(input.bodyTemplate !== undefined ? { bodyTemplate: input.bodyTemplate } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'AUTOMATION_RULE_UPDATE',
        entityType: 'AutomationRule',
        entityId: updated.id,
        beforeData: { isEnabled: existing.isEnabled, channels: existing.channels },
        afterData: { isEnabled: updated.isEnabled, channels: updated.channels },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function getNotificationSummary() {
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const [rules, totalLogs, sentToday, channelGroups] = await Promise.all([
    prisma.automationRule.findMany({
      select: { isEnabled: true, lastRunAt: true },
      orderBy: { lastRunAt: 'desc' },
    }),
    prisma.notificationLog.count(),
    prisma.notificationLog.count({
      where: { createdAt: { gte: todayStart } },
    }),
    prisma.notificationLog.groupBy({
      by: ['channel'],
      _count: { _all: true },
    }),
  ]);

  const byChannel: Record<NotificationChannel, number> = {
    EMAIL: 0,
    WHATSAPP: 0,
    SMS: 0,
    IN_APP: 0,
  };
  for (const row of channelGroups) {
    byChannel[row.channel] = row._count._all;
  }

  const lastRunAt = rules.find((r) => r.lastRunAt !== null)?.lastRunAt ?? null;
  const mode = (process.env.NOTIFICATION_MODE || 'demo').toLowerCase() === 'demo'
    ? 'DEMO_SANDBOX'
    : 'DEMO_SANDBOX';

  return {
    mode,
    activeRules: rules.filter((r) => r.isEnabled).length,
    totalRules: rules.length,
    sentToday,
    totalLogs,
    byChannel,
    lastRunAt,
    integrations: [
      {
        id: 'smtp-email',
        key: 'SMTP_EMAIL',
        name: 'Email Transaccional (SMTP / Resend)',
        channel: 'EMAIL',
        provider: 'SMTP / Resend',
        status: 'DEMO_SANDBOX',
        description:
          'Envía recordatorios, recibos, altas QR y recuperaciones desde tu dominio corporativo @entrenar-t.es.',
        envVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'],
        requiredEnv: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'],
      },
      {
        id: 'whatsapp-cloud',
        key: 'WHATSAPP_CLOUD',
        name: 'Meta WhatsApp Cloud API',
        channel: 'WHATSAPP',
        provider: 'Meta Cloud API / Twilio',
        status: 'DEMO_SANDBOX',
        description:
          'Plantillas aprobadas de WhatsApp Business para avisos 24h, renovaciones y enlaces directos sin intervención manual.',
        envVars: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN'],
        requiredEnv: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ACCESS_TOKEN'],
      },
      {
        id: 'webhook-orchestrator',
        key: 'WEBHOOK_ORCHESTRATOR',
        name: 'Webhook Externo (n8n / Make)',
        channel: 'WEBHOOK',
        provider: 'n8n / Make',
        status: 'DEMO_SANDBOX',
        description:
          'Reenvía eventos del gimnasio en JSON firmado para encadenar flujos externos de CRM o encuestas.',
        envVars: ['AUTOMATION_WEBHOOK_URL', 'AUTOMATION_WEBHOOK_SECRET'],
        requiredEnv: ['AUTOMATION_WEBHOOK_URL', 'AUTOMATION_WEBHOOK_SECRET'],
      },
      {
        id: 'cron-worker',
        key: 'CRON_WORKER',
        name: 'Motor Programado (Piloto Automático)',
        channel: 'SCHEDULER',
        provider: 'Node Scheduler / BullMQ',
        status: 'READY',
        description:
          'Ejecuta automáticamente las 8 reglas por horario o tras altas, pagos y lista de espera en modo reactivo.',
        envVars: ['NOTIFICATION_MODE=production'],
        requiredEnv: ['NOTIFICATION_MODE=production'],
      },
    ],
  };
}

/**
 * Envío reactivo silencioso (best-effort) disparado desde altas de cliente, facturas o pagos.
 * Nunca propaga excepciones para no bloquear la operación principal de negocio.
 */
export async function dispatchEventNotification(params: {
  clientId?: string | null;
  serviceId?: string | null;
  demandId?: string | null;
  trigger: NotificationTrigger;
  channels?: NotificationChannel[];
  recipientName?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  subject?: string | null;
  bodyTemplate: string;
  vars: TemplateVariables;
  metadata?: Record<string, unknown>;
}) {
  try {
    const channels = params.channels ?? [NotificationChannel.EMAIL, NotificationChannel.WHATSAPP];
    const bodyRendered = renderNotificationTemplate(params.bodyTemplate, params.vars);
    const subjectRendered = params.subject
      ? renderNotificationTemplate(params.subject, params.vars)
      : null;

    const logs = [];
    for (const channel of channels) {
      if (channel === 'EMAIL' && !params.recipientEmail) continue;
      if (channel === 'WHATSAPP' && !params.recipientPhone) continue;

      const delivery = deliverNotificationDemo({
        channel,
        recipientName: params.recipientName,
        recipientEmail: params.recipientEmail,
        recipientPhone: params.recipientPhone,
        subject: subjectRendered,
        body: bodyRendered,
      });

      const log = await prisma.notificationLog.create({
        data: {
          serviceId: params.serviceId ?? null,
          demandId: params.demandId ?? null,
          clientId: params.clientId ?? null,
          recipientEmail: channel === 'EMAIL' ? params.recipientEmail ?? null : null,
          recipientPhone: channel === 'WHATSAPP' || channel === 'SMS' ? params.recipientPhone ?? null : null,
          channel,
          trigger: params.trigger,
          subject: channel === 'EMAIL' ? subjectRendered : null,
          bodyRendered,
          status: delivery.status,
          sentAt: new Date(delivery.deliveredAt),
          metadataJson: {
            provider: delivery.provider,
            deliveryMode: delivery.deliveryMode,
            whatsappUrl: delivery.whatsappUrl,
            recipientName: params.recipientName ?? null,
            reactive: true,
            ...(params.metadata ?? {}),
          } as Prisma.InputJsonValue,
        },
      });
      logs.push(log);
    }

    return logs;
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[dispatchEventNotification] error no bloqueante:', err);
    }
    return [];
  }
}

interface CandidateMatch {
  clientId?: string | null;
  demandId?: string | null;
  serviceId?: string | null;
  recipientName: string;
  recipientEmail: string | null;
  recipientPhone: string | null;
  vars: TemplateVariables;
  metadata: Record<string, unknown>;
}

export async function runAutomations(
  input: RunAutomationsInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);

  const rules = await prisma.automationRule.findMany({
    where: {
      ...(input.ruleCode ? { code: input.ruleCode } : { isEnabled: true }),
    },
    orderBy: [{ category: 'asc' }, { code: 'asc' }],
  });

  if (input.ruleCode && rules.length === 0) {
    throw new NotFoundError(`Regla ${input.ruleCode} no encontrada`, 'AUTOMATION_RULE_NOT_FOUND');
  }

  const [
    sessions,
    memberships,
    payments,
    clients,
    demands,
    hrDocuments,
    timeEntries,
    todayLogs,
    fallbackClient,
  ] = await Promise.all([
    prisma.classSession.findMany({
      where: { deletedAt: null, isCancelled: false, startsAt: { gte: now } },
      include: {
        venue: { select: { id: true, name: true } },
        service: { select: { id: true, name: true } },
        bookings: {
          include: {
            client: {
              include: { guardian: { select: { email: true, phone: true } } },
            },
          },
        },
      },
    }),
    prisma.clientMembership.findMany({
      where: { deletedAt: null, status: 'ACTIVA' },
      include: {
        plan: { select: { name: true, serviceId: true } },
        venue: { select: { name: true } },
        client: {
          include: { guardian: { select: { email: true, phone: true } } },
        },
      },
    }),
    prisma.payment.findMany({
      where: { status: { in: ['PENDING', 'FAILED'] } },
      include: {
        client: true,
        invoice: { select: { invoiceNumber: true, dueDate: true } },
      },
    }),
    prisma.clientProfile.findMany({
      where: { deletedAt: null, isActive: true },
      include: {
        accessCheckIns: { orderBy: { checkedInAt: 'desc' }, take: 1 },
        bookings: {
          include: { session: { select: { startsAt: true } } },
          orderBy: { createdAt: 'desc' },
          take: 3,
        },
      },
    }),
    prisma.demandSubmission.findMany({
      where: { deletedAt: null },
      include: {
        service: { select: { id: true, name: true } },
        venue: { select: { id: true, name: true } },
      },
    }),
    prisma.hRDocument.findMany({
      where: { deletedAt: null, expiresAt: { not: null } },
      include: {
        employee: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true, phone: true } },
          },
        },
      },
    }),
    prisma.timeEntry.findMany({
      include: {
        employee: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true, phone: true } },
            primaryVenue: { select: { name: true } },
          },
        },
      },
      orderBy: { serverTimestamp: 'asc' },
      take: 500,
    }),
    prisma.notificationLog.findMany({
      where: { createdAt: { gte: todayStart }, automationRuleId: { not: null } },
      select: { automationRuleId: true, clientId: true, demandId: true, channel: true },
    }),
    prisma.clientProfile.findFirst({
      where: { deletedAt: null, isActive: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const dedupKeys = new Set(
    todayLogs.map(
      (l) => `${l.automationRuleId ?? ''}|${l.clientId ?? ''}|${l.demandId ?? ''}|${l.channel}`,
    ),
  );

  const createdLogs = [];
  const executedRules: Array<{ code: string; name: string; generatedCount: number }> = [];
  const byChannel: Record<NotificationChannel, number> = {
    EMAIL: 0,
    WHATSAPP: 0,
    SMS: 0,
    IN_APP: 0,
  };

  for (const rule of rules) {
    const cfg =
      rule.configJson && typeof rule.configJson === 'object'
        ? (rule.configJson as Record<string, unknown>)
        : {};

    let matches: CandidateMatch[] = [];

    switch (rule.code) {
      case 'CLASS_REMINDER_24H': {
        const hoursBefore = Number(cfg.hoursBefore ?? 24);
        matches = evaluateUpcomingClassReminders(sessions, now, hoursBefore).map((m) => ({
          clientId: m.clientId,
          serviceId: m.serviceId,
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            serviceName: m.serviceName,
            venueName: m.venueName,
            date: m.date,
            qrToken: m.qrToken || 'Disponible en tu ficha',
          },
          metadata: { bookingId: m.bookingId, sessionId: m.sessionId },
        }));
        break;
      }
      case 'MEMBERSHIP_EXPIRING': {
        const daysBeforeExpiry = Number(cfg.daysBeforeExpiry ?? 7);
        const minRemainingSessions = Number(cfg.minRemainingSessions ?? 2);
        matches = evaluateExpiringMemberships(
          memberships,
          now,
          daysBeforeExpiry,
          minRemainingSessions,
        ).map((m) => ({
          clientId: m.clientId,
          serviceId: m.serviceId,
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            serviceName: m.serviceName,
            venueName: m.venueName,
            date: m.date,
            qrToken: m.qrToken,
          },
          metadata: {
            membershipId: m.membershipId,
            remainingSessions: m.remainingSessions,
          },
        }));
        break;
      }
      case 'PAYMENT_OVERDUE_REMINDER': {
        const graceDays = Number(cfg.graceDays ?? 1);
        matches = evaluateOverduePayments(payments, now, graceDays).map((m) => ({
          clientId: m.clientId,
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            amount: m.amount,
            date: m.date,
            serviceName: m.invoiceNumber,
            venueName: 'ENTRENAR-T',
          },
          metadata: { paymentId: m.paymentId, invoiceNumber: m.invoiceNumber },
        }));
        break;
      }
      case 'INACTIVE_CLIENT_WINBACK': {
        const inactiveDays = Number(cfg.inactiveDays ?? 14);
        matches = evaluateInactiveClients(clients, now, inactiveDays).map((m) => ({
          clientId: m.clientId,
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            venueName: 'ENTRENAR-T',
            qrToken: m.qrToken,
          },
          metadata: { daysSinceLastActivity: m.daysSinceLastActivity },
        }));
        break;
      }
      case 'CLIENT_BIRTHDAY': {
        const windowDays = Number(cfg.windowDays ?? 7);
        matches = evaluateBirthdayClients(clients, now, windowDays).map((m) => ({
          clientId: m.clientId,
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            date: m.date,
            venueName: 'ENTRENAR-T',
            qrToken: m.qrToken,
          },
          metadata: { daysUntilBirthday: m.daysUntilBirthday },
        }));
        break;
      }
      case 'STALE_DEMAND_FOLLOWUP': {
        const staleHours = Number(cfg.staleHours ?? 48);
        matches = evaluateStaleDemands(demands, now, staleHours).map((m) => ({
          demandId: m.demandId,
          serviceId: m.serviceId,
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            serviceName: m.serviceName,
            venueName: m.venueName,
            date: m.date,
          },
          metadata: { demandStatus: m.status },
        }));
        break;
      }
      case 'HR_CERT_EXPIRING': {
        const daysBeforeExpiry = Number(cfg.daysBeforeExpiry ?? 30);
        matches = evaluateExpiringHrCerts(hrDocuments, now, daysBeforeExpiry).map((m) => ({
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            serviceName: m.documentTitle,
            venueName: 'RRHH ENTRENAR-T',
            date: m.date,
          },
          metadata: { documentId: m.documentId, employeeId: m.employeeId, isExpired: m.isExpired },
        }));
        break;
      }
      case 'HR_MISSING_CLOCK_OUT': {
        const openShiftHours = Number(cfg.openShiftHours ?? 8);
        matches = evaluateOpenShifts(timeEntries, now, openShiftHours).map((m) => ({
          recipientName: `${m.firstName} ${m.lastName}`,
          recipientEmail: m.email,
          recipientPhone: m.phone,
          vars: {
            firstName: m.firstName,
            venueName: m.venueName,
            date: m.date,
          },
          metadata: { employeeId: m.employeeId, entryId: m.entryId, openHours: m.openHours },
        }));
        break;
      }
      default:
        break;
    }

    // Si forceDemo está activo y no hubo coincidencias reales hoy, generamos 1 envío simulado de demostración
    if (matches.length === 0 && input.forceDemo && fallbackClient) {
      matches = [
        {
          clientId: fallbackClient.id,
          recipientName: `${fallbackClient.firstName} ${fallbackClient.lastName}`,
          recipientEmail: fallbackClient.email ?? 'cliente@entrenar-t.es',
          recipientPhone: fallbackClient.phone ?? '+34600000000',
          vars: {
            firstName: fallbackClient.firstName,
            serviceName: 'Entrenamientos Grupales',
            venueName: 'Centro ENTRENAR-T',
            amount: '65.00',
            date: now.toISOString().slice(0, 10),
            qrToken: fallbackClient.qrAccessToken,
          },
          metadata: { simulatedDemoFallback: true },
        },
      ];
    }

    let ruleGeneratedCount = 0;

    for (const match of matches) {
      const bodyRendered = renderNotificationTemplate(rule.bodyTemplate, match.vars);
      const subjectRendered = rule.subjectTemplate
        ? renderNotificationTemplate(rule.subjectTemplate, match.vars)
        : rule.name;

      for (const channel of rule.channels) {
        const dedupKey = `${rule.id}|${match.clientId ?? ''}|${match.demandId ?? ''}|${channel}`;
        if (!input.forceDemo && dedupKeys.has(dedupKey)) continue;

        const delivery = deliverNotificationDemo({
          channel,
          recipientName: match.recipientName,
          recipientEmail: match.recipientEmail,
          recipientPhone: match.recipientPhone,
          subject: subjectRendered,
          body: bodyRendered,
        });

        const log = await prisma.notificationLog.create({
          data: {
            serviceId: match.serviceId ?? null,
            demandId: match.demandId ?? null,
            clientId: match.clientId ?? null,
            automationRuleId: rule.id,
            recipientEmail: channel === 'EMAIL' ? match.recipientEmail : null,
            recipientPhone:
              channel === 'WHATSAPP' || channel === 'SMS' ? match.recipientPhone : null,
            channel,
            trigger: rule.trigger,
            subject: channel === 'EMAIL' ? subjectRendered : null,
            bodyRendered,
            status: delivery.status,
            sentAt: new Date(delivery.deliveredAt),
            metadataJson: {
              ...match.metadata,
              provider: delivery.provider,
              deliveryMode: delivery.deliveryMode,
              whatsappUrl: delivery.whatsappUrl,
              recipientName: match.recipientName,
              ruleCode: rule.code,
              forcedDemo: Boolean(input.forceDemo),
            } as Prisma.InputJsonValue,
          },
          include: {
            client: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
            automationRule: { select: { id: true, code: true, name: true, category: true } },
          },
        });

        dedupKeys.add(dedupKey);
        createdLogs.push(log);
        byChannel[channel] += 1;
        ruleGeneratedCount += 1;
      }
    }

    await prisma.automationRule.update({
      where: { id: rule.id },
      data: {
        lastRunAt: now,
        lastRunCount: ruleGeneratedCount,
        totalSentCount: { increment: ruleGeneratedCount },
      },
    });

    executedRules.push({
      code: rule.code,
      name: rule.name,
      generatedCount: ruleGeneratedCount,
    });
  }

  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'AUTOMATIONS_RUN',
    entityType: 'AutomationRule',
    entityId: input.ruleCode ?? 'ALL',
    afterData: {
      totalGenerated: createdLogs.length,
      forceDemo: Boolean(input.forceDemo),
      byChannel,
    },
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });

  return {
    mode: 'DEMO_SANDBOX' as const,
    executedRules,
    totalGenerated: createdLogs.length,
    byChannel,
    logs: createdLogs,
  };
}

export async function sendDemoTestNotification(
  input: SendDemoTestInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const client = input.clientId
    ? await prisma.clientProfile.findFirst({
        where: { id: input.clientId, deletedAt: null },
        include: { guardian: { select: { email: true, phone: true } } },
      })
    : null;

  if (input.clientId && !client) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }

  const recipientName =
    input.recipientName ??
    (client ? `${client.firstName} ${client.lastName}` : 'Contacto de Prueba');
  const recipientEmail =
    input.recipientEmail ?? client?.guardian?.email ?? client?.email ?? 'prueba@entrenar-t.es';
  const recipientPhone =
    input.recipientPhone ?? client?.guardian?.phone ?? client?.phone ?? '+34600112233';

  const channelsToSend: NotificationChannel[] =
    input.channel === 'BOTH'
      ? [NotificationChannel.EMAIL, NotificationChannel.WHATSAPP]
      : [input.channel];

  const vars: TemplateVariables = {
    firstName: client?.firstName ?? recipientName.split(' ')[0] ?? 'Deportista',
    serviceName: 'ENTRENAR-T',
    venueName: 'Centro ENTRENAR-T',
    qrToken: client?.qrAccessToken ?? 'ENT-DEMO-QR',
    amount: '65.00',
    date: new Date().toISOString().slice(0, 10),
  };

  const bodyRendered = renderNotificationTemplate(input.body, vars);
  if (!bodyRendered.trim()) {
    throw new BadRequestError('El cuerpo del mensaje no puede estar vacío');
  }
  const subjectRendered = input.subject
    ? renderNotificationTemplate(input.subject, vars)
    : 'Prueba Sandbox ENTRENAR-T';

  const logs = [];
  let whatsappUrl: string | null = null;

  for (const ch of channelsToSend) {
    const delivery = deliverNotificationDemo({
      channel: ch,
      recipientName,
      recipientEmail,
      recipientPhone,
      subject: subjectRendered,
      body: bodyRendered,
    });

    if (delivery.whatsappUrl) {
      whatsappUrl = delivery.whatsappUrl;
    }

    const log = await prisma.notificationLog.create({
      data: {
        clientId: client?.id ?? null,
        recipientEmail: ch === 'EMAIL' ? recipientEmail : null,
        recipientPhone: ch === 'WHATSAPP' ? recipientPhone : null,
        channel: ch,
        trigger: input.trigger ?? NotificationTrigger.CLIENT_WELCOME,
        subject: ch === 'EMAIL' ? subjectRendered : null,
        bodyRendered,
        status: delivery.status,
        sentAt: new Date(delivery.deliveredAt),
        metadataJson: {
          provider: delivery.provider,
          deliveryMode: delivery.deliveryMode,
          whatsappUrl: delivery.whatsappUrl,
          recipientName,
          manualDemoTest: true,
        } as Prisma.InputJsonValue,
      },
      include: {
        client: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        automationRule: { select: { id: true, code: true, name: true, category: true } },
      },
    });
    logs.push(log);
  }

  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'NOTIFICATION_DEMO_TEST',
    entityType: 'NotificationLog',
    entityId: logs[0]?.id ?? 'test',
    afterData: { channel: input.channel, recipientName, count: logs.length },
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });

  return { logs, whatsappUrl };
}
