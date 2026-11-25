import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const serviceIdParamSchema = z.object({
  id: z.string().min(1, 'ID de servicio requerido'),
});

export const servicePublicSlugParamSchema = z.object({
  slug: z.string().min(1, 'Slug público requerido'),
});

export const listServicesQuerySchema = z.object({
  venueId: z.string().optional(),
  search: z.string().trim().optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createServiceSchema = z.object({
  venueId: z.string().min(1, 'Sede requerida'),
  code: z.string().min(2).max(50).trim().toUpperCase(),
  name: z.string().min(2).max(180).trim(),
  slug: z.string().min(2).max(140).regex(slugRegex, 'Slug inválido'),
  description: z.string().max(2000).trim().optional().nullable(),
  targetAudience: z.string().max(240).trim().optional().nullable(),
  defaultCapacity: z.number().int().min(1).max(500).default(12),
  durationMinutes: z.number().int().min(10).max(600).default(60),
  basePrice: z.coerce.number().min(0),
  taxRate: z.coerce.number().min(0).max(100).default(21),
  cancellationHours: z.number().int().min(0).max(720).default(24),
  requiresMedicalInfo: z.boolean().optional().default(false),
  requiresLegalGuardian: z.boolean().optional().default(false),
  publicFormSlug: z.string().min(2).max(140).regex(slugRegex, 'Slug público inválido'),
  qrCodeUrl: z.string().url().optional().nullable(),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).optional().default(0),
});

export const updateServiceSchema = createServiceSchema.partial();

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
