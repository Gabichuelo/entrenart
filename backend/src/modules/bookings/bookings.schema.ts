import { BookingStatus } from '@prisma/client';
import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const idParamSchema = z.object({
  id: z.string().min(1, 'Identificador requerido'),
});

export const createGroupSchema = z.object({
  venueId: z.string().min(1, 'Sede requerida'),
  serviceId: z.string().min(1, 'Servicio requerido'),
  instructorId: z.string().optional().nullable(),
  code: z.string().min(2).max(60).trim().toUpperCase(),
  name: z.string().min(2).max(160).trim(),
  level: z.string().max(80).trim().optional().nullable(),
  maxCapacity: z.number().int().min(1).max(500).default(12),
  dayOfWeek: z.number().int().min(1).max(7),
  startTime: z.string().regex(timeRegex, 'Hora de inicio inválida (HH:mm)'),
  endTime: z.string().regex(timeRegex, 'Hora de fin inválida (HH:mm)'),
  validFrom: z.string().min(1, 'Fecha inicio requerida'),
  validUntil: z.string().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateGroupSchema = createGroupSchema.partial();

export const generateSessionsSchema = z.object({
  weeksAhead: z.number().int().min(1).max(26).optional().default(4),
  fromDate: z.string().optional(),
});

export const listSessionsQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  venueId: z.string().optional(),
  serviceId: z.string().optional(),
  instructorId: z.string().optional(),
  onlyAvailable: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createSessionSchema = z
  .object({
    venueId: z.string().min(1, 'Sede requerida'),
    serviceId: z.string().min(1, 'Servicio requerido'),
    groupId: z.string().optional().nullable(),
    instructorId: z.string().optional().nullable(),
    title: z.string().min(2).max(180).trim(),
    startsAt: z.string().min(1, 'Fecha/hora inicio requerida'),
    endsAt: z.string().min(1, 'Fecha/hora fin requerida'),
    capacity: z.number().int().min(1).max(500),
    notes: z.string().max(1000).trim().optional().nullable(),
  })
  .refine((d) => new Date(d.endsAt) > new Date(d.startsAt), {
    message: 'La hora de fin debe ser posterior a la hora de inicio',
    path: ['endsAt'],
  });

export const updateSessionSchema = z.object({
  instructorId: z.string().optional().nullable(),
  title: z.string().min(2).max(180).trim().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  capacity: z.number().int().min(1).max(500).optional(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const cancelSessionSchema = z.object({
  reason: z.string().max(500).trim().optional().nullable(),
});

export const monitorTodayQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha YYYY-MM-DD').optional(),
  venueId: z.string().optional(),
  instructorId: z.string().optional(),
});

export const createBookingSchema = z.object({
  sessionId: z.string().min(1, 'Sesión requerida'),
  clientId: z.string().optional(),
  membershipId: z.string().optional().nullable(),
});

export const updateAttendanceSchema = z.object({
  status: z.enum([BookingStatus.ASISTIDA, BookingStatus.NO_SHOW, BookingStatus.RESERVADA]),
  progressNote: z.string().max(2000).trim().optional().nullable(),
  incidentNote: z.string().max(2000).trim().optional().nullable(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type GenerateSessionsInput = z.infer<typeof generateSessionsSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
export type CancelSessionInput = z.infer<typeof cancelSessionSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceSchema>;
