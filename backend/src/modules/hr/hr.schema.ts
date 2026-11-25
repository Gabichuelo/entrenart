import {
  HRAlertSeverity,
  HRAlertType,
  LeaveStatus,
  LeaveType,
  RectificationStatus,
  TimeEntryMethod,
  TimeEntryType,
} from '@prisma/client';
import { z } from 'zod';

export const idParamSchema = z.object({
  id: z.string().min(1, 'Identificador requerido'),
});

export const inspectionQuerySchema = z.object({
  employeeId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  venueId: z.string().optional(),
});

export const inspectionExportQuerySchema = inspectionQuerySchema.extend({
  format: z.enum(['pdf', 'csv', 'xlsx']).optional().default('pdf'),
});

export const listTimeEntriesQuerySchema = z.object({
  employeeId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  venueId: z.string().optional(),
});

export const clockEntrySchema = z.object({
  employeeId: z.string().optional(),
  entryType: z.nativeEnum(TimeEntryType),
  method: z.nativeEnum(TimeEntryMethod).optional().default(TimeEntryMethod.WEB_PORTAL),
  venueId: z.string().optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const createRectificationSchema = z.object({
  originalEntryId: z.string().min(1, 'Fichaje original requerido'),
  requestedTimestamp: z.string().min(1, 'Fecha/hora solicitada requerida'),
  requestedEntryType: z.nativeEnum(TimeEntryType),
  reason: z.string().min(5, 'Indique un motivo detallado (mín. 5 caracteres)').max(2000).trim(),
});

export const reviewRectificationSchema = z.object({
  status: z.enum([RectificationStatus.APPROVED, RectificationStatus.REJECTED]),
  reviewNotes: z.string().max(1000).trim().optional().nullable(),
});

export const updateAgreementSchema = z.object({
  name: z.string().min(2).max(200).trim().optional(),
  maxAnnualHours: z.coerce.number().positive().optional(),
  maxWeeklyHours: z.coerce.number().positive().optional(),
  minDailyRestHours: z.coerce.number().positive().optional(),
  minWeeklyRestHours: z.coerce.number().positive().optional(),
  annualVacationDays: z.number().int().min(1).optional(),
  personalDays: z.number().int().min(0).optional(),
  overtimeWarningRatio: z.coerce.number().min(0.1).max(1).optional(),
  rulesJson: z.record(z.unknown()).optional(),
});

export const listHolidaysQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

export const createHolidaySchema = z.object({
  agreementId: z.string().optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha YYYY-MM-DD requerida'),
  name: z.string().min(2).max(160).trim(),
  scope: z.enum(['NATIONAL', 'AUTONOMIC', 'LOCAL']),
  regionCode: z.string().max(30).trim().optional().nullable(),
  city: z.string().max(120).trim().optional().nullable(),
});

export const createVariationSchema = z.object({
  variationType: z.string().min(2).max(80).trim(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha efectiva YYYY-MM-DD requerida'),
  newWeeklyHours: z.coerce.number().min(1).max(60),
  newContractType: z.string().max(80).trim().optional(),
  newJobTitle: z.string().max(120).trim().optional(),
  reason: z.string().max(1000).trim().optional().nullable(),
});

export const listLeavesQuerySchema = z.object({
  employeeId: z.string().optional(),
  status: z.nativeEnum(LeaveStatus).optional(),
});

export const createLeaveSchema = z
  .object({
    employeeId: z.string().optional(),
    type: z.nativeEnum(LeaveType),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inicio YYYY-MM-DD'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha fin YYYY-MM-DD'),
    reason: z.string().max(1500).trim().optional().nullable(),
    justificationFileUrl: z.string().max(5_000_000).optional().nullable(),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: 'La fecha de fin debe ser igual o posterior a la de inicio',
    path: ['endDate'],
  });

export const reviewLeaveSchema = z.object({
  status: z.enum([LeaveStatus.APPROVED, LeaveStatus.REJECTED, LeaveStatus.CANCELLED]),
  reviewNotes: z.string().max(1000).trim().optional().nullable(),
});

export const listDocumentsQuerySchema = z.object({
  employeeId: z.string().optional(),
  category: z.string().optional(),
});

export const createHrDocumentSchema = z.object({
  employeeId: z.string().min(1, 'Empleado requerido'),
  title: z.string().min(2).max(180).trim(),
  category: z.string().min(2).max(80).trim(),
  fileUrl: z.string().max(8_000_000).optional().nullable(),
  issuedAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
  isMandatory: z.boolean().optional().default(false),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const signHrDocumentSchema = z.object({
  signatureDataUrl: z.string().max(4_000_000).optional().nullable(),
  verify: z.boolean().optional(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const listAlertsQuerySchema = z.object({
  employeeId: z.string().optional(),
  includeResolved: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createAlertSchema = z.object({
  employeeId: z.string().optional().nullable(),
  type: z.nativeEnum(HRAlertType),
  severity: z.nativeEnum(HRAlertSeverity),
  title: z.string().min(2).max(180).trim(),
  description: z.string().min(2).max(2000).trim(),
  dueDate: z.string().optional().nullable(),
});

export type ClockEntryInput = z.infer<typeof clockEntrySchema>;
export type CreateRectificationInput = z.infer<typeof createRectificationSchema>;
export type ReviewRectificationInput = z.infer<typeof reviewRectificationSchema>;
export type UpdateAgreementInput = z.infer<typeof updateAgreementSchema>;
export type CreateHolidayInput = z.infer<typeof createHolidaySchema>;
export type CreateVariationInput = z.infer<typeof createVariationSchema>;
export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;
export type ReviewLeaveInput = z.infer<typeof reviewLeaveSchema>;
export type CreateHrDocumentInput = z.infer<typeof createHrDocumentSchema>;
export type SignHrDocumentInput = z.infer<typeof signHrDocumentSchema>;
export type CreateAlertInput = z.infer<typeof createAlertSchema>;
