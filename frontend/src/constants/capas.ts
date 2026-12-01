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

export type TipoVisualCapa = 'area' | 'linea';

export interface GrupoCapa {
  id: GrupoCapaId;
  /** Etiqueta visible del control de capas. */
  titulo: string;
  /** Detalle con los códigos oficiales que agrupa. */
  detalle: string;
  pane: PaneCapa;
  /** Diferencia áreas rellenas (zonas) de límites administrativos (líneas). */
  tipoVisual: TipoVisualCapa;
}

export const GRUPOS_CAPA: readonly GrupoCapa[] = [
  {
    id: 'industrial',
    titulo: 'Zonas Industriales (RMI)',
    detalle: 'Mixto industrial — RMI1 · RMI2 · RMI3',
    pane: 'zonificacion',
    tipoVisual: 'area',
  },
  {
    id: 'comercial',
    titulo: 'Zonas Comerciales (C)',
    detalle: 'Comercial — C1 · C2 · C3',
    pane: 'zonificacion',
    tipoVisual: 'area',
  },
  {
    id: 'logistica_pesada',
    titulo: 'Sectores Camino del Buen Ayre (RC)',
    detalle: 'Logística e industria pesada — RC1 · RC2',
    pane: 'zonificacion',
    tipoVisual: 'area',
  },
  {
    id: 'residencial',
    titulo: 'Zonas Residenciales (R)',
    detalle: 'Residencial — R1a · R1b · R2a · R2b',
    pane: 'zonificacion',
    tipoVisual: 'area',
  },
  {
    id: 'localidades',
    titulo: 'Localidades',
    detalle: 'Límites discontinuos — 15 localidades',
    pane: 'localidades',
    tipoVisual: 'linea',
  },
  {
    id: 'limite',
    titulo: 'Límite del partido',
    detalle: 'Perímetro de Tres de Febrero',
    pane: 'limite',
    tipoVisual: 'linea',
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
 * Límites de localidades: contorno discontinuo sin relleno permanente para no
 * superponer ni mezclar colores con los polígonos de zonificación.
 * El relleno se mantiene en `fill: true` con `fillOpacity: 0` para conservar
 * el área interactiva de tooltip/popup sin teñir el mapa.
 */
export const ESTILO_LOCALIDAD: PathOptions = {
  color: COLOR_LOCALIDADES,
  weight: 2,
  opacity: 0.8,
  dashArray: '6 4',
  fill: true,
  fillColor: '#0F172A',
  fillOpacity: 0,
};

export function obtenerEstiloLocalidad(_codEnt: string, resaltado = false): PathOptions {
  if (resaltado) {
    return {
      color: '#0F172A',
      weight: 3,
      opacity: 1,
      dashArray: undefined,
      fill: true,
      fillColor: '#0F172A',
      fillOpacity: 0.06,
    };
  }
  return ESTILO_LOCALIDAD;
}
