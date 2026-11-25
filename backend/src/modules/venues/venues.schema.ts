import { VenueType } from '@prisma/client';
import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;

export const venueIdParamSchema = z.object({
  id: z.string().min(1, 'ID de sede requerido'),
});

export const listVenuesQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createVenueSchema = z.object({
  code: z.string().min(2).max(40).trim().toUpperCase(),
  name: z.string().min(2).max(160).trim(),
  slug: z.string().min(2).max(120).regex(slugRegex, 'Slug inválido (minúsculas y guiones)'),
  type: z.nativeEnum(VenueType),
  colorHex: z.string().regex(hexColorRegex, 'Color hexadecimal inválido (#RRGGBB)'),
  address: z.string().max(255).trim().optional().nullable(),
  city: z.string().max(120).trim().optional().nullable(),
  description: z.string().max(2000).trim().optional().nullable(),
  businessRules: z.record(z.unknown()).optional().default({}),
  publicFormSlug: z.string().min(2).max(120).regex(slugRegex, 'Slug público inválido'),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).optional().default(0),
});

export const updateVenueSchema = createVenueSchema.partial();

export type CreateVenueInput = z.infer<typeof createVenueSchema>;
export type UpdateVenueInput = z.infer<typeof updateVenueSchema>;
