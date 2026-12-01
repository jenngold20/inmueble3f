import type { PathOptions } from 'leaflet';
import type { CategoriaZona } from '../schemas/geojson.schema';
import { COLOR_LIMITE_PARTIDO, COLOR_LOCALIDADES } from './mapa';

/* ==========================================================================
   GRUPOS DE CAPAS DEL MAPA (CARD-GEO-08)
   Cada grupo agrupa una categoría de zonificación, las localidades o el
   límite del partido. La visibilidad inicial es editable en una sola línea.
   ========================================================================== */

export type GrupoCapaId = CategoriaZona | 'limite' | 'localidades';

export type PaneCapa = 'zonificacion' | 'limite' | 'localidades';

export interface GrupoCapa {
  id: GrupoCapaId;
  /** Etiqueta visible del control de capas. */
  titulo: string;
  /** Detalle con los códigos oficiales que agrupa. */
  detalle: string;
  pane: PaneCapa;
}

export const GRUPOS_CAPA: readonly GrupoCapa[] = [
  {
    id: 'industrial',
    titulo: 'Zonas Industriales (RMI)',
    detalle: 'Mixto industrial — RMI1 · RMI2 · RMI3',
    pane: 'zonificacion',
  },
  {
    id: 'comercial',
    titulo: 'Zonas Comerciales (C)',
    detalle: 'Comercial — C1 · C2 · C3',
    pane: 'zonificacion',
  },
  {
    id: 'logistica_pesada',
    titulo: 'Sectores Camino del Buen Ayre (RC)',
    detalle: 'Logística e industria pesada — RC1 · RC2 · RC3',
    pane: 'zonificacion',
  },
  {
    id: 'residencial',
    titulo: 'Zonas Residenciales (R)',
    detalle: 'Residencial — R1a · R2a',
    pane: 'zonificacion',
  },
  {
    id: 'localidades',
    titulo: 'Localidades',
    detalle: 'Referencia territorial — 15 localidades del partido',
    pane: 'localidades',
  },
  {
    id: 'limite',
    titulo: 'Límite del partido',
    detalle: 'Perímetro de Tres de Febrero',
    pane: 'limite',
  },
];

export const VISIBILIDAD_INICIAL: Record<GrupoCapaId, boolean> = {
  industrial: true,
  comercial: true,
  logistica_pesada: true,
  limite: true,
  // Referencia territorial de base: se puede apagar desde el control de capas.
  localidades: true,
  // Ruido para el caso de uso de radicación productiva: se activa a demanda.
  residencial: false,
};

export const CATEGORIA_LABEL: Record<CategoriaZona, string> = {
  comercial: 'Comercial',
  industrial: 'Mixto industrial',
  residencial: 'Residencial',
  logistica_pesada: 'Logística e industria pesada',
};

export const ESTILO_LIMITE: PathOptions = {
  color: COLOR_LIMITE_PARTIDO,
  weight: 3,
  opacity: 0.9,
  dashArray: '8 5',
  fill: false,
};

/**
 * Paleta cartográfica por código de entidad (`cod_ent`) de `localidades.geojson`.
 * Seleccionada para que dos localidades lindantes nunca compartan el mismo tono
 * y mantengan legibles las calles, nombres y capas de zonificación.
 */
export const COLORES_LOCALIDAD: Readonly<Record<string, string>> = {
  '01': '#0284C7', // Caseros
  '02': '#7C3AED', // Churruca
  '03': '#16A34A', // Ciudad Jardín Lomas del Palomar
  '04': '#EA580C', // Ciudadela
  '05': '#0D9488', // El Libertador
  '06': '#4F46E5', // José Ingenieros
  '07': '#2563EB', // Loma Hermosa
  '08': '#9333EA', // Martín Coronado
  '09': '#EA580C', // Once de Septiembre
  '10': '#E11D48', // Pablo Podestá
  '11': '#65A30D', // Remedios de Escalada de San Martín
  '12': '#DC2626', // Sáenz Peña
  '13': '#0D9488', // Santos Lugares
  '14': '#DB2777', // Villa Bosch
  '15': '#D97706', // Villa Raffo
};

/** Límites de localidades: estilo base con relleno suave translúcido. */
export const ESTILO_LOCALIDAD: PathOptions = {
  color: COLOR_LOCALIDADES,
  weight: 2,
  opacity: 0.85,
  fill: true,
  fillColor: COLOR_LOCALIDADES,
  fillOpacity: 0.16,
};

export function obtenerColorLocalidad(codEnt: string): string {
  return COLORES_LOCALIDAD[codEnt] ?? COLOR_LOCALIDADES;
}

export function obtenerEstiloLocalidad(codEnt: string, resaltado = false): PathOptions {
  const color = obtenerColorLocalidad(codEnt);
  return {
    color,
    weight: resaltado ? 3.5 : 2,
    opacity: resaltado ? 1 : 0.85,
    fill: true,
    fillColor: color,
    fillOpacity: resaltado ? 0.3 : 0.16,
  };
}
