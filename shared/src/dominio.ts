/* ==========================================================================
   ENUMS Y CONSTANTES DE DOMINIO COMPARTIDAS (ADR-001)
   Fuente única para backend, frontend y scraper (sin dependencias externas).
   ========================================================================== */

export const TIPOS_INMUEBLE = ['local', 'galpon', 'oficina', 'terreno'] as const;
export type TipoInmueble = (typeof TIPOS_INMUEBLE)[number];

export const TIPOS_OPERACION = ['venta', 'alquiler'] as const;
export type TipoOperacion = (typeof TIPOS_OPERACION)[number];

export const MONEDAS = ['USD', 'ARS'] as const;
export type Moneda = (typeof MONEDAS)[number];

export const FUENTES_DATOS = [
  'argenprop',
  'zonaprop',
  'properati',
  'manual_municipal',
  'planilla_externa',
  'baja_comercial',
] as const;
export type FuenteDatos = (typeof FUENTES_DATOS)[number];

export const ZONAS_CODIGO = [
  // Comerciales / Centralidad
  'C1',
  'C2',
  'C3',
  // Residenciales
  'R1a',
  'R1b',
  'R2a',
  'R2b',
  // Mixto Industrial
  'RMI1',
  'RMI2',
  'RMI3',
  // Sectores Camino del Buen Ayre (U.F. 12)
  'RC1',
  'RC2',
  'RC3',
] as const;
export type ZonaCodigo = (typeof ZONAS_CODIGO)[number];

export const MACROZONAS = [
  'DESARROLLO_PRIORITARIO',
  'PROMOCION_HABITAT',
  'PROTECCION_PATRIMONIAL',
] as const;
export type Macrozona = (typeof MACROZONAS)[number];

export const ESTADOS_AVISO = ['activo', 'baja', 'pausado'] as const;
export type EstadoAviso = (typeof ESTADOS_AVISO)[number];

export const ESTADOS_CORRIDA = ['OK', 'FALLO', 'EN_PROCESO'] as const;
export type EstadoCorrida = (typeof ESTADOS_CORRIDA)[number];
