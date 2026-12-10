import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Cargar .env desde backend o desde la raíz si no se encuentra local
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const envOptionalBoolean = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val): boolean | undefined => {
    if (val === undefined || val === '') return undefined;
    if (typeof val === 'boolean') return val;
    const normalized = val.trim().toLowerCase();
    if (['true', '1', 'yes', 'si'].includes(normalized)) return true;
    if (['false', '0', 'no'].includes(normalized)) return false;
    return undefined;
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  POSTGRES_USER: z.string().min(1, 'POSTGRES_USER es requerido'),
  POSTGRES_PASSWORD: z.string().min(1, 'POSTGRES_PASSWORD es requerido'),
  POSTGRES_DB: z.string().min(1, 'POSTGRES_DB es requerido'),
  POSTGRES_HOST: z.string().default('localhost'),
  POSTGRES_PORT: z.coerce.number().default(5432),
  INGESTA_MAX_AVISOS_LOTE: z.coerce.number().int().positive().max(5000).default(500),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  CHAT_ID: z.string().optional(),
  SCRAPER_TIMEOUT_COLGADO_HORAS: z.coerce.number().positive().default(2),
  SCRAPER_SLA_FRESCO_HORAS: z.coerce.number().positive().default(24),
  SCRAPER_SLA_CRITICO_HORAS: z.coerce.number().positive().default(48),
  GEOPORTAL_WFS_URL: z
    .string()
    .url('GEOPORTAL_WFS_URL debe ser una URL válida')
    .default('https://geoportal.tresdefebrero.gob.ar/geoserver/ows'),
  GEOPORTAL_WMS_URL: z
    .string()
    .url('GEOPORTAL_WMS_URL debe ser una URL válida')
    .default('https://geoportal.tresdefebrero.gob.ar/geoserver/ows'),
  GEOPORTAL_LAYER_PARCELARIO: z.string().min(1).default('geonode:Parcelario'),
  GEOPORTAL_TIMEOUT_MS: z.coerce.number().int().positive().max(15000).default(3500),
  GEOPORTAL_ENRIQUECIMIENTO_INGESTA: envOptionalBoolean,
}).transform((data) => ({
  ...data,
  TELEGRAM_BOT_TOKEN: data.TELEGRAM_BOT_TOKEN || data.BOT_TOKEN,
  TELEGRAM_CHAT_ID: data.TELEGRAM_CHAT_ID || data.CHAT_ID,
  GEOPORTAL_ENRIQUECIMIENTO_INGESTA:
    data.GEOPORTAL_ENRIQUECIMIENTO_INGESTA ?? data.NODE_ENV !== 'test',
}));

const parseEnv = () => {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('❌ Error de validación en las variables de entorno:');
    console.error(JSON.stringify(parsed.error.format(), null, 2));
    process.exit(1);
  }

  return parsed.data;
};

export const env = parseEnv();
export type Env = z.infer<typeof envSchema>;
