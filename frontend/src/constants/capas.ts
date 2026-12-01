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
  weight: 2,
  opacity: 0.7,
  dashArray: '6 4',
  fill: false,
};

/** Límites de localidades: trazo discontinuo fino y sin relleno. */
export const ESTILO_LOCALIDAD: PathOptions = {
  color: COLOR_LOCALIDADES,
  weight: 1.5,
  opacity: 0.8,
  dashArray: '2 4',
  fill: false,
};
