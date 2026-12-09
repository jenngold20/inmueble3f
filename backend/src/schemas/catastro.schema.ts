import { z } from 'zod';

/* ==========================================================================
   CONTRATOS CATASTRALES INTERNOS (CARD-GEO-09)
   Desacoplan el dominio propio del proveedor externo (GeoServer / Geoportal).
   ========================================================================== */

export const AVISO_ORIENTATIVO_CATASTRO =
  'Información urbanística de carácter orientativo. No garantiza factibilidad ni habilitación comercial; verificar siempre ante Planeamiento Urbano / Habilitaciones Comerciales.';

export const ConsultaParcelaQuerySchema = z.object({
  lat: z.coerce
    .number({ invalid_type_error: 'lat debe ser un número válido' })
    .finite('lat debe ser finito')
    .min(-90, 'lat fuera de rango')
    .max(90, 'lat fuera de rango'),
  lng: z.coerce
    .number({ invalid_type_error: 'lng debe ser un número válido' })
    .finite('lng debe ser finito')
    .min(-180, 'lng fuera de rango')
    .max(180, 'lng fuera de rango'),
});

export type ConsultaParcelaQuery = z.infer<typeof ConsultaParcelaQuerySchema>;

export const FuenteCatastroEnum = z.enum(['geoportal_wfs', 'fallback_geojson']);
export type FuenteCatastro = z.infer<typeof FuenteCatastroEnum>;

export const PrecisionCatastroEnum = z.enum(['exacta', 'aproximada']);
export type PrecisionCatastro = z.infer<typeof PrecisionCatastroEnum>;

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
  fuente: FuenteCatastroEnum,
  precision: PrecisionCatastroEnum,
  avisoOrientativo: z.string().min(1),
});

export type DatosCatastrales = z.infer<typeof DatosCatastralesSchema>;

/* ==========================================================================
   VALIDACIÓN DEFENSIVA DE PAYLOAD EXTERNO WFS (ADAPTADOR)
   ========================================================================== */

const WfsGeometrySchema = z
  .union([
    z.object({
      type: z.literal('Polygon'),
      coordinates: z.array(z.array(z.array(z.number()))),
    }),
    z.object({
      type: z.literal('MultiPolygon'),
      coordinates: z.array(z.array(z.array(z.array(z.number())))),
    }),
  ])
  .nullable()
  .optional();

export const WfsParcelaFeatureSchema = z.object({
  type: z.string(),
  properties: z.record(z.string(), z.unknown()).nullable().optional(),
  geometry: WfsGeometrySchema,
});

export const WfsFeatureCollectionSchema = z.object({
  type: z.string(),
  features: z.array(WfsParcelaFeatureSchema),
});

export type WfsParcelaFeature = z.infer<typeof WfsParcelaFeatureSchema>;
