import type { PathOptions } from 'leaflet';
import type { CategoriaZona } from '../schemas/geojson.schema';
import type { ZonaCodigo } from '../schemas/inmueble.schema';
import { COLOR_LIMITE_PARTIDO, COLOR_LOCALIDADES } from './mapa-base';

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

/* ==========================================================================
   DESGLOSE INDIVIDUAL POR CÓDIGO DE ZONA (CARD-GEO-10)
   Una zona se muestra solo si su grupo y su código están encendidos (AND).
   El desglose se limita a los códigos con geometría en /data/geojson:
   RC3 existe en el enum pero todavía no tiene polígono, por eso no se ofrece.
   ========================================================================== */

export interface DesgloseZona {
  categoria: CategoriaZona;
  codigos: readonly ZonaCodigo[];
}

export interface VisibilidadCapas {
  grupos: Record<GrupoCapaId, boolean>;
  codigos: Record<ZonaCodigo, boolean>;
}

const CODIGOS_POR_CATEGORIA: Record<CategoriaZona, readonly ZonaCodigo[]> = {
  industrial: ['RMI1', 'RMI2', 'RMI3'],
  comercial: ['C1', 'C2', 'C3'],
  logistica_pesada: ['RC1', 'RC2'],
  residencial: ['R1a', 'R1b', 'R2a', 'R2b'],
};

/** Orden alineado al de GRUPOS_CAPA (industrial → comercial → RC → residencial). */
export const DESGLOSE_ZONAS: readonly DesgloseZona[] = (
  ['industrial', 'comercial', 'logistica_pesada', 'residencial'] as const
).map((categoria) => ({
  categoria,
  codigos: CODIGOS_POR_CATEGORIA[categoria],
}));

/** Espejo de VISIBILIDAD_INICIAL: los códigos de grupos apagados arrancan apagados. */
export const VISIBILIDAD_CODIGO_INICIAL: Record<ZonaCodigo, boolean> = {
  C1: true,
  C2: true,
  C3: true,
  R1a: false,
  R1b: false,
  R2a: false,
  R2b: false,
  RMI1: true,
  RMI2: true,
  RMI3: true,
  RC1: true,
  RC2: true,
  // Sin geometría en /data/geojson: el toggle no se ofrece (ver DesgloseZona).
  RC3: false,
};

const CATEGORIAS_ZONA: readonly GrupoCapaId[] = [
  'comercial',
  'industrial',
  'residencial',
  'logistica_pesada',
];

/** Distingue los grupos de zonificación de los de referencia territorial. */
export function esCategoriaZona(id: GrupoCapaId): id is CategoriaZona {
  return CATEGORIAS_ZONA.includes(id);
}

/** Códigos con geometría que pertenecen a una categoría de zonificación. */
export function codigosDeGrupo(categoria: CategoriaZona): readonly ZonaCodigo[] {
  return CODIGOS_POR_CATEGORIA[categoria];
}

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
