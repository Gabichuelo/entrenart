import { Role } from '@prisma/client';
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Email inválido').trim().toLowerCase(),
  password: z.string().min(1, 'La contraseña es requerida'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token requerido'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token requerido').optional(),
});

export const createUserSchema = z.object({
  email: z.string().email('Email inválido').trim().toLowerCase(),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  firstName: z.string().min(1, 'Nombre requerido').max(80).trim(),
  lastName: z.string().min(1, 'Apellidos requeridos').max(120).trim(),
  phone: z.string().max(30).trim().optional().nullable(),
  role: z.nativeEnum(Role),
  isActive: z.boolean().optional().default(true),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
