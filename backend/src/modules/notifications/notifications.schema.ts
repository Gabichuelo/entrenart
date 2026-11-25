import { NotificationChannel, NotificationTrigger } from '@prisma/client';
import { z } from 'zod';

export const templateIdParamSchema = z.object({
  id: z.string().min(1, 'ID requerido'),
});

export const listTemplatesQuerySchema = z.object({
  serviceId: z.string().optional(),
  trigger: z.nativeEnum(NotificationTrigger).optional(),
  channel: z.nativeEnum(NotificationChannel).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createTemplateSchema = z.object({
  serviceId: z.string().min(1, 'Servicio requerido'),
  trigger: z.nativeEnum(NotificationTrigger),
  channel: z.nativeEnum(NotificationChannel),
  subject: z.string().max(240).trim().optional().nullable(),
  bodyTemplate: z.string().min(1, 'El cuerpo de la plantilla es obligatorio').max(5000),
  isActive: z.boolean().optional().default(true),
});

export const updateTemplateSchema = z.object({
  subject: z.string().max(240).trim().optional().nullable(),
  bodyTemplate: z.string().min(1).max(5000).optional(),
  isActive: z.boolean().optional(),
});

export const listLogsQuerySchema = z.object({
  demandId: z.string().optional(),
  serviceId: z.string().optional(),
  clientId: z.string().optional(),
  channel: z.nativeEnum(NotificationChannel).optional(),
  trigger: z.nativeEnum(NotificationTrigger).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(80),
});

export const sendNotificationSchema = z.object({
  demandId: z.string().optional(),
  serviceId: z.string().optional(),
  templateId: z.string().optional(),
  trigger: z.nativeEnum(NotificationTrigger).optional(),
  channel: z.nativeEnum(NotificationChannel),
  recipientEmail: z.string().email().optional().nullable(),
  recipientPhone: z.string().max(40).optional().nullable(),
  subject: z.string().max(240).optional().nullable(),
  customBody: z.string().max(5000).optional(),
  vars: z.record(z.union([z.string(), z.number(), z.null()])).optional(),
});

export const updateAutomationRuleSchema = z.object({
  isEnabled: z.boolean().optional(),
  channels: z.array(z.nativeEnum(NotificationChannel)).min(1).optional(),
  scheduleLabel: z.string().min(2).max(120).trim().optional(),
  configJson: z.record(z.unknown()).optional(),
  subjectTemplate: z.string().max(240).trim().optional().nullable(),
  bodyTemplate: z.string().min(1).max(5000).optional(),
});

export const runAutomationsSchema = z.object({
  ruleCode: z.string().trim().optional(),
  forceDemo: z.boolean().optional().default(false),
});

export const sendDemoTestSchema = z.object({
  channel: z.enum(['EMAIL', 'WHATSAPP', 'BOTH']),
  clientId: z.string().optional().nullable(),
  recipientName: z.string().max(160).trim().optional().nullable(),
  recipientEmail: z.string().email('Email inválido').optional().nullable().or(z.literal('')),
  recipientPhone: z.string().max(40).trim().optional().nullable(),
  subject: z.string().max(240).trim().optional().nullable(),
  body: z.string().min(1, 'El mensaje es obligatorio').max(5000),
  trigger: z.nativeEnum(NotificationTrigger).optional(),
});

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;
export type SendNotificationInput = z.infer<typeof sendNotificationSchema>;
export type UpdateAutomationRuleInput = z.infer<typeof updateAutomationRuleSchema>;
export type RunAutomationsInput = z.infer<typeof runAutomationsSchema>;
export type SendDemoTestInput = z.infer<typeof sendDemoTestSchema>;
