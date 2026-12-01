import { z } from 'zod';
import { ZonaCodigoEnum } from './inmueble.schema';

/* ==========================================================================
   CONTRATO DE CAPAS GEOJSON (CARD-GEO-08)
   Fuente de verdad: /data/geojson (compartida con el backend).
   ========================================================================== */

/** Posición GeoJSON: [longitud, latitud] (EPSG:4326). */
const PosicionSchema = z.tuple([z.number(), z.number()]);

/** Un anillo lineal debe tener al menos 4 posiciones y cerrar en el punto inicial. */
const esAnilloCerrado = (anillo: [number, number][]): boolean => {
  const primero = anillo[0];
  const ultimo = anillo[anillo.length - 1];
  return primero[0] === ultimo[0] && primero[1] === ultimo[1];
};

const AnilloSchema = z
  .array(PosicionSchema)
  .min(4)
  .refine(esAnilloCerrado, { message: 'El anillo no está cerrado' });

export const GeometriaPoligonoSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(AnilloSchema).min(1),
});

/**
 * Las localidades del partido vienen como MultiPolygon. Cada polígono debe
 * declarar al menos un anillo no vacío; el cierre de anillos se valida en el
 * esquema de Polygon (la fuente de localidades ya los entrega cerrados).
 */
const AnilloSimpleSchema = z.array(PosicionSchema).min(4);

export const GeometriaMultiPoligonoSchema = z.object({
  type: z.literal('MultiPolygon'),
  coordinates: z.array(z.array(AnilloSimpleSchema).min(1)).min(1),
});

export const CategoriaZonaEnum = z.enum([
  'comercial',
  'industrial',
  'residencial',
  'logistica_pesada',
]);
export type CategoriaZona = z.infer<typeof CategoriaZonaEnum>;

export const PropiedadesZonaSchema = z.object({
  codigo: ZonaCodigoEnum,
  nombre: z.string().min(1),
  categoria: CategoriaZonaEnum,
  descripcion: z.string().min(1),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color hexadecimal inválido'),
  opacidad: z.number().min(0).max(1),
  aptoLogistica: z.boolean().optional(),
});
export type PropiedadesZona = z.infer<typeof PropiedadesZonaSchema>;

export const PropiedadesLimiteSchema = z.object({
  partido: z.string().min(1),
  provincia: z.string().min(1),
  codigoIndec: z.string().min(1),
  cabecera: z.string().min(1),
  superficieKm2: z.number().positive(),
});
export type PropiedadesLimite = z.infer<typeof PropiedadesLimiteSchema>;

export const PropiedadesLocalidadSchema = z.object({
  fid: z.number(),
  /** Código de provincia (INDEC): 15 = Buenos Aires. */
  cod_ent: z.string().min(1),
  /** Código INDEC de la unidad territorial (mismo valor para todo el partido). */
  cod_loc: z.string().min(1),
  nombre: z.string().min(1),
});
export type PropiedadesLocalidad = z.infer<typeof PropiedadesLocalidadSchema>;

const crearFeatureSchema = <T extends z.ZodTypeAny, G extends z.ZodTypeAny>(
  propiedades: T,
  geometria: G
) =>
  z.object({
    type: z.literal('Feature'),
    properties: propiedades,
    geometry: geometria,
  });

export const ZonaFeatureSchema = crearFeatureSchema(PropiedadesZonaSchema, GeometriaPoligonoSchema);
export const LimiteFeatureSchema = crearFeatureSchema(PropiedadesLimiteSchema, GeometriaPoligonoSchema);
export const LocalidadFeatureSchema = crearFeatureSchema(
  PropiedadesLocalidadSchema,
  GeometriaMultiPoligonoSchema
);

export const ZonasFeatureCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  name: z.string().optional(),
  features: z.array(ZonaFeatureSchema).min(1),
});

export const LimiteFeatureCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  name: z.string().optional(),
  features: z.array(LimiteFeatureSchema).min(1),
});

export const LocalidadesFeatureCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  name: z.string().optional(),
  features: z.array(LocalidadFeatureSchema).min(1),
});

export type FeatureZona = z.infer<typeof ZonaFeatureSchema>;
export type FeatureLimite = z.infer<typeof LimiteFeatureSchema>;
export type FeatureLocalidad = z.infer<typeof LocalidadFeatureSchema>;
