import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://entrenart:entrenart_dev@localhost:5432/entrenart_erp?schema=public'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('entrenart_dev_access_secret_change_in_production_2026'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('entrenart_dev_refresh_secret_change_in_production_2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  VERIFACTU_ISSUER_NIF: z.string().default('B12345678'),
  VERIFACTU_BASE_QR_URL: z
    .string()
    .url()
    .default('https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Error de configuración de entorno:', parsed.error.flatten().fieldErrors);
  throw new Error('Variables de entorno inválidas');
}

export const env = parsed.data;
