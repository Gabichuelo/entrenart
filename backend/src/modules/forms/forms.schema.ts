import { ClientType, DemandStatus, NotificationTrigger } from '@prisma/client';
import { z } from 'zod';

export const publicSlugParamSchema = z.object({
  slug: z.string().min(1, 'Slug requerido'),
});

export const publicQrQuerySchema = z.object({
  format: z.enum(['png', 'svg']).optional().default('png'),
});

export const idParamSchema = z.object({
  id: z.string().min(1, 'Identificador requerido'),
});

export const formFieldDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  label: z.string().min(1),
  type: z.enum([
    'text',
    'textarea',
    'email',
    'phone',
    'number',
    'date',
    'select',
    'checkbox',
    'radio',
  ]),
  required: z.boolean().optional().default(false),
  placeholder: z.string().optional(),
  helpText: z.string().optional(),
  options: z
    .array(
      z.union([
        z.string(),
        z.object({
          label: z.string(),
          value: z.string(),
        }),
      ]),
    )
    .optional(),
  isGdprMedical: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
});

export const formTemplateSchemaJsonSchema = z.object({
  fields: z.array(formFieldDefinitionSchema).default([]),
  requiresInstitutionData: z.boolean().optional(),
  legalNotice: z.string().optional(),
});

export const listTemplatesQuerySchema = z.object({
  venueId: z.string().optional(),
  serviceId: z.string().optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createFormTemplateSchema = z.object({
  venueId: z.string().optional().nullable(),
  serviceId: z.string().optional().nullable(),
  code: z.string().min(2).max(80).trim().toUpperCase(),
  name: z.string().min(2).max(180).trim(),
  description: z.string().max(1000).trim().optional().nullable(),
  version: z.number().int().min(1).optional().default(1),
  schemaJson: formTemplateSchemaJsonSchema,
  isActive: z.boolean().optional().default(true),
});

export const updateFormTemplateSchema = createFormTemplateSchema.partial();

export const publicSubmitSchema = z.object({
  applicantFirstName: z.string().min(1, 'El nombre es obligatorio').max(80).trim(),
  applicantLastName: z.string().min(1, 'Los apellidos son obligatorios').max(120).trim(),
  applicantEmail: z.string().email('Email inválido').trim().toLowerCase(),
  applicantPhone: z.string().max(30).trim().optional().nullable(),
  applicantDni: z.string().max(30).trim().optional().nullable(),
  isMinor: z.boolean().optional().default(false),
  guardianName: z.string().max(160).trim().optional().nullable(),
  guardianDni: z.string().max(30).trim().optional().nullable(),
  guardianPhone: z.string().max(30).trim().optional().nullable(),
  guardianEmail: z
    .string()
    .email('Email de tutor inválido')
    .trim()
    .toLowerCase()
    .optional()
    .nullable()
    .or(z.literal('')),
  institutionName: z.string().max(200).trim().optional().nullable(),
  institutionCif: z.string().max(40).trim().optional().nullable(),
  hasMedicalNotes: z.boolean().optional().default(false),
  medicalNotes: z.string().max(3000).trim().optional().nullable(),
  medicalConsentAccepted: z.boolean().optional(),
  answersJson: z.record(z.unknown()).optional().default({}),
});

export const listSubmissionsQuerySchema = z.object({
  venueId: z.string().optional(),
  serviceId: z.string().optional(),
  status: z.nativeEnum(DemandStatus).optional(),
  search: z.string().trim().optional(),
});

export const updateDemandStatusSchema = z.object({
  status: z.nativeEnum(DemandStatus),
  notes: z.string().max(2000).trim().optional().nullable(),
  internalNotes: z.string().max(4000).trim().optional().nullable(),
  missingFields: z.array(z.string().trim().min(1)).optional(),
  notify: z.boolean().optional().default(true),
  trigger: z.nativeEnum(NotificationTrigger).optional(),
});

export const convertToClientSchema = z.object({
  clientType: z.nativeEnum(ClientType).optional(),
  birthDate: z.string().optional().nullable(),
  address: z.string().max(255).trim().optional().nullable(),
  city: z.string().max(120).trim().optional().nullable(),
  postalCode: z.string().max(20).trim().optional().nullable(),
  iban: z.string().max(40).trim().optional().nullable(),
  sepaMandateRef: z.string().max(80).trim().optional().nullable(),
  guardianRelationship: z.string().max(60).trim().optional().nullable(),
  medicalInfoProtected: z.string().max(3000).trim().optional().nullable(),
  contactPersonName: z.string().max(160).trim().optional().nullable(),
  notes: z.string().max(2000).trim().optional().nullable(),
});

export type FormFieldDefinition = z.infer<typeof formFieldDefinitionSchema>;
export type CreateFormTemplateInput = z.infer<typeof createFormTemplateSchema>;
export type UpdateFormTemplateInput = z.infer<typeof updateFormTemplateSchema>;
export type PublicSubmitInput = z.infer<typeof publicSubmitSchema>;
export type UpdateDemandStatusInput = z.infer<typeof updateDemandStatusSchema>;
export type ConvertToClientInput = z.infer<typeof convertToClientSchema>;
