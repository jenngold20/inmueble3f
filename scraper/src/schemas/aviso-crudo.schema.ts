import { z } from 'zod';
import {
  FUENTES_DATOS,
  MONEDAS,
  TIPOS_INMUEBLE,
  TIPOS_OPERACION,
} from '../../../shared/dist/index.js';

/* ==========================================================================
   ENUMS DE DOMINIO DEL SCRAPER (fuente única en shared/)
   ========================================================================== */

export const TipoInmuebleEnum = z.enum([...TIPOS_INMUEBLE, 'otro']);
export type TipoInmueble = z.infer<typeof TipoInmuebleEnum>;

export const TipoOperacionEnum = z.enum(TIPOS_OPERACION);
export type TipoOperacion = z.infer<typeof TipoOperacionEnum>;

export const MonedaEnum = z.enum(MONEDAS);
export type Moneda = z.infer<typeof MonedaEnum>;

export const FuenteDatosEnum = z.enum(FUENTES_DATOS);
export type FuenteDatos = z.infer<typeof FuenteDatosEnum>;

/* ==========================================================================
   CONTRATO DE SALIDA DEL SCRAPER (AvisoCrudo)
   ========================================================================== */

export const AvisoCrudoSchema = z.object({
  idExterno: z.string().min(1, 'idExterno es requerido'),
  fuente: FuenteDatosEnum.default('argenprop'),
  url: z.string().url('URL inválida'),
  titulo: z.string().min(1, 'titulo es requerido'),
  descripcion: z.string().optional().nullable(),
  tipo: TipoInmuebleEnum,
  operacion: TipoOperacionEnum,
  precio: z.number().nonnegative().optional().nullable(),
  expensas: z.number().nonnegative().optional().nullable(),
  moneda: MonedaEnum.default('USD'),
  direccion: z.string().min(1, 'direccion es requerida'),
  localidad: z.string().min(1, 'localidad es requerida'),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  superficieTotalM2: z.number().positive().optional().nullable(),
  superficieCubiertaM2: z.number().positive().optional().nullable(),
  caracteristicasExtra: z.array(z.string()).default([]),
  anunciante: z.string().optional().nullable(),
  comercializadora: z.string().optional().nullable(),
  contactoTelefono: z.string().optional().nullable(),
  fotos: z.array(z.string().url()).default([]),
});

export type AvisoCrudo = z.infer<typeof AvisoCrudoSchema>;
