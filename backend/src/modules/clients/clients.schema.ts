import {
  ClientType,
  DocumentCategory,
  DocumentSource,
  DocumentStatus,
  MembershipStatus,
  MembershipType,
} from '@prisma/client';
import { z } from 'zod';

export const clientIdParamSchema = z.object({
  id: z.string().min(1, 'ID de cliente requerido'),
});

export const documentIdParamSchema = z.object({
  id: z.string().min(1),
  docId: z.string().min(1),
});

export const membershipIdParamSchema = z.object({
  id: z.string().min(1),
  membershipId: z.string().min(1),
});

export const listClientsQuerySchema = z.object({
  search: z.string().trim().optional(),
  clientType: z.nativeEnum(ClientType).optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  serviceId: z.string().optional(),
});

export const createClientSchema = z.object({
  userId: z.string().optional().nullable(),
  clientType: z.nativeEnum(ClientType).default(ClientType.INDIVIDUAL),
  firstName: z.string().min(1, 'Nombre requerido').max(80).trim(),
  lastName: z.string().min(1, 'Apellidos requeridos').max(120).trim(),
  dniNie: z.string().max(30).trim().optional().nullable(),
  birthDate: z.string().optional().nullable(),
  email: z.string().email('Email inválido').trim().toLowerCase().optional().nullable().or(z.literal('')),
  phone: z.string().max(30).trim().optional().nullable(),
  address: z.string().max(255).trim().optional().nullable(),
  city: z.string().max(120).trim().optional().nullable(),
  postalCode: z.string().max(20).trim().optional().nullable(),
  guardianId: z.string().optional().nullable(),
  guardianRelationship: z.string().max(60).trim().optional().nullable(),
  institutionName: z.string().max(200).trim().optional().nullable(),
  institutionCif: z.string().max(40).trim().optional().nullable(),
  contactPersonName: z.string().max(160).trim().optional().nullable(),
  medicalInfoProtected: z.string().max(3000).trim().optional().nullable(),
  medicalConsentAccepted: z.boolean().optional(),
  emergencyContactName: z.string().max(160).trim().optional().nullable(),
  emergencyContactPhone: z.string().max(30).trim().optional().nullable(),
  iban: z.string().max(40).trim().optional().nullable(),
  sepaMandateRef: z.string().max(80).trim().optional().nullable(),
  notes: z.string().max(2500).trim().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateClientSchema = createClientSchema.partial();

export const createMembershipPlanSchema = z.object({
  venueId: z.string().optional().nullable(),
  serviceId: z.string().optional().nullable(),
  code: z.string().min(2).max(60).trim().toUpperCase(),
  name: z.string().min(2).max(160).trim(),
  description: z.string().max(1000).trim().optional().nullable(),
  type: z.nativeEnum(MembershipType),
  price: z.coerce.number().min(0),
  taxRate: z.coerce.number().min(0).max(100).optional().default(21),
  durationDays: z.number().int().min(1).optional().nullable(),
  sessionCredits: z.number().int().min(1).optional().nullable(),
  allowsFreeze: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
});

export const checkInSchema = z
  .object({
    qrAccessToken: z.string().trim().optional(),
    clientId: z.string().trim().optional(),
    venueId: z.string().min(1, 'Sede requerida para el check-in'),
    method: z.string().max(40).optional().default('QR'),
  })
  .refine((data) => Boolean(data.qrAccessToken || data.clientId), {
    message: 'Debe indicar qrAccessToken o clientId',
  });

export const createClientDocumentSchema = z.object({
  demandId: z.string().optional().nullable(),
  title: z.string().min(2).max(180).trim(),
  category: z.nativeEnum(DocumentCategory),
  source: z.nativeEnum(DocumentSource),
  status: z.nativeEnum(DocumentStatus).optional(),
  fileUrl: z.string().max(8_000_000).optional().nullable(),
  signatureDataUrl: z.string().max(4_000_000).optional().nullable(),
  signedByName: z.string().max(160).trim().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const updateClientDocumentSchema = z.object({
  status: z.nativeEnum(DocumentStatus).optional(),
  title: z.string().min(2).max(180).trim().optional(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const assignMembershipSchema = z.object({
  planId: z.string().min(1, 'Plan de membresía requerido'),
  venueId: z.string().optional().nullable(),
  startDate: z.string().optional(),
  endDate: z.string().optional().nullable(),
  autoRenew: z.boolean().optional().default(false),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const updateMembershipSchema = z.object({
  action: z.enum(['FREEZE', 'UNFREEZE', 'CONSUME_SESSION', 'CANCEL', 'ACTIVATE']).optional(),
  status: z.nativeEnum(MembershipStatus).optional(),
  frozenFrom: z.string().optional().nullable(),
  frozenUntil: z.string().optional().nullable(),
  freezeReason: z.string().max(500).trim().optional().nullable(),
  remainingSessions: z.number().int().min(0).optional().nullable(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
export type CreateMembershipPlanInput = z.infer<typeof createMembershipPlanSchema>;
export type CheckInInput = z.infer<typeof checkInSchema>;
export type CreateClientDocumentInput = z.infer<typeof createClientDocumentSchema>;
export type UpdateClientDocumentInput = z.infer<typeof updateClientDocumentSchema>;
export type AssignMembershipInput = z.infer<typeof assignMembershipSchema>;
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;
