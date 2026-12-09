import { z } from 'zod';

/* ==========================================================================
   ESQUEMA DE DATOS CATASTRALES ORIENTATIVOS (CARD-GEO-09)
   Espejo de GET /api/catastro/parcela
   ========================================================================== */

export const AVISO_ORIENTATIVO_POR_DEFECTO =
  'Información urbanística de carácter orientativo. No garantiza factibilidad ni habilitación comercial; verificar siempre ante Planeamiento Urbano / Habilitaciones Comerciales.';

export const DatosCatastralesSchema = z.object({
  partidaArba: z.string().nullable(),
  nomenclaturaCatastral: z.string().nullable(),
  nomenclaturaLegible: z.string().nullable(),
  zonaVigente: z.string().nullable(),
  zonaAnteriorCpu: z.string().nullable(),
  subzona: z.string().nullable(),
  macrozonaTexto: z.string().nullable(),
  usosSuelo: z.string().nullable(),
  enCorredorC2: z.boolean().nullable(),
  fos: z.number().nullable(),
  fot: z.number().nullable(),
  alturaMax: z.number().nullable(),
  superficieParcelaM2: z.number().nullable(),
  fuente: z.enum(['geoportal_wfs', 'fallback_geojson']),
  precision: z.enum(['exacta', 'aproximada']),
  avisoOrientativo: z.string().min(1),
});

export type DatosCatastrales = z.infer<typeof DatosCatastralesSchema>;
