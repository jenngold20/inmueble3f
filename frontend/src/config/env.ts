import { z } from 'zod';

/* ==========================================================================
   CONFIGURACIÓN DEL FRONTEND VALIDADA CON ZOD (CARD-GEO-10)
   Espejo de backend/src/config/env.ts: las URLs y nombres de capa del
   Geoportal y del IGN viven acá, nunca hardcodeados en componentes.
   Sin `.env` la app arranca con los defaults oficiales.
   ========================================================================== */

export const URL_GEOPORTAL_WMS_POR_DEFECTO =
  'https://geoportal.tresdefebrero.gob.ar/geoserver/ows';

export const URL_ARGENMAP_TMS_POR_DEFECTO =
  'https://wms.ign.gob.ar/geoserver/gwc/service/tms/1.0.0/capabaseargenmap@EPSG:3857@png/{z}/{x}/{-y}.png';

export const CAPA_PARCELARIO_POR_DEFECTO = 'geonode:Parcelario';

export const CAPA_TRANSITO_PESADO_POR_DEFECTO = 'geonode:RED_DE_TRANSITO_PESADO';

/**
 * Contrato de las variables `VITE_*` del frontend.
 * `z.string().url()` acepta las plantillas TMS con `{z}/{x}/{-y}`.
 */
export const EnvFrontendSchema = z.object({
  VITE_GEOPORTAL_WMS_URL: z
    .string()
    .url('VITE_GEOPORTAL_WMS_URL debe ser una URL válida')
    .default(URL_GEOPORTAL_WMS_POR_DEFECTO),
  VITE_GEOPORTAL_LAYER_PARCELARIO: z
    .string()
    .trim()
    .min(1, 'VITE_GEOPORTAL_LAYER_PARCELARIO no puede estar vacío')
    .default(CAPA_PARCELARIO_POR_DEFECTO),
  VITE_GEOPORTAL_LAYER_TRANSITO_PESADO: z
    .string()
    .trim()
    .min(1, 'VITE_GEOPORTAL_LAYER_TRANSITO_PESADO no puede estar vacío')
    .default(CAPA_TRANSITO_PESADO_POR_DEFECTO),
  VITE_ARGENMAP_TMS_URL: z
    .string()
    .url('VITE_ARGENMAP_TMS_URL debe ser una URL válida')
    .default(URL_ARGENMAP_TMS_POR_DEFECTO),
});

export type EnvFrontend = z.infer<typeof EnvFrontendSchema>;

const CLAVES_ENV = [
  'VITE_GEOPORTAL_WMS_URL',
  'VITE_GEOPORTAL_LAYER_PARCELARIO',
  'VITE_GEOPORTAL_LAYER_TRANSITO_PESADO',
  'VITE_ARGENMAP_TMS_URL',
] as const;

type ClaveEnv = (typeof CLAVES_ENV)[number];

function leerEntornoVite(): Record<string, unknown> {
  const meta = import.meta as unknown as { env?: Record<string, unknown> };
  return meta.env ?? {};
}

/**
 * Valida el entorno en dos pasadas: si un valor puntual es inválido, ese campo
 * cae a su default y el resto de la configuración se conserva (la app no deja
 * de arrancar por una variable mal escrita).
 */
function construirEntorno(): EnvFrontend {
  const fuente = leerEntornoVite();
  const completo = EnvFrontendSchema.safeParse(fuente);
  if (completo.success) {
    return completo.data;
  }

  const valoresSeguros: Partial<Record<ClaveEnv, string>> = {};
  for (const clave of CLAVES_ENV) {
    const valor = fuente[clave];
    if (typeof valor !== 'string' || valor.trim() === '') {
      continue;
    }

    if (EnvFrontendSchema.shape[clave].safeParse(valor).success) {
      valoresSeguros[clave] = valor;
    }
  }

  return EnvFrontendSchema.parse(valoresSeguros);
}

export const ENV: EnvFrontend = construirEntorno();
