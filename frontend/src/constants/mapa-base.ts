import { ENV } from '../config/env';

/* ==========================================================================
   MAPAS BASE, CAPAS WMS OFICIALES Y CRÉDITOS (CARD-GEO-10)
   Módulo sin dependencias de Leaflet para poder validarse offline en
   `src/scripts/test-capas-desglose.ts` (leaflet requiere DOM).
   ========================================================================== */

export type MapaBaseId = 'claro' | 'argenmap' | 'satelital';

export interface MapaBase {
  id: MapaBaseId;
  titulo: string;
  url: string;
  attribution: string;
}

export const TILE_LAYER_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_LAYER_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const MAPAS_BASE: readonly MapaBase[] = [
  {
    id: 'claro',
    titulo: 'Claro',
    url: TILE_LAYER_URL,
    attribution: TILE_LAYER_ATTRIBUTION,
  },
  {
    id: 'argenmap',
    titulo: 'Argenmap (IGN)',
    url: ENV.VITE_ARGENMAP_TMS_URL,
    attribution:
      '&copy; <a href="https://www.ign.gob.ar/">Instituto Geográfico Nacional</a> — Argenmap',
  },
  {
    id: 'satelital',
    titulo: 'Satelital',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri — World Imagery',
  },
];

/** Mapa base inicial: OSM, no altera la experiencia vigente (se cambia con un clic). */
export const MAPA_BASE_INICIAL: MapaBaseId = 'claro';

/**
 * Trazos de las capas de límites (no son colores de zona, ver IDENTIDAD_VISUAL §1).
 * Viven acá (sin Leaflet) para que las suites offline puedan importarlos.
 * - Límite del partido: azul oscuro de marca (municipal-800, #00365B).
 * - Localidades: pizarra oscuro (slate-700, #334155).
 */
export const COLOR_LIMITE_PARTIDO = '#00365B';
export const COLOR_LOCALIDADES = '#334155';

/** Créditos visibles en el panel de capas (la atribución de Leaflet está desactivada). */
export interface CreditoMapa {
  texto: string;
  url: string;
}

export const CREDITOS_MAPA: readonly CreditoMapa[] = [
  { texto: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
  { texto: 'Instituto Geográfico Nacional (Argenmap)', url: 'https://www.ign.gob.ar/' },
  { texto: 'Esri World Imagery', url: 'https://www.esri.com/' },
  {
    texto: 'Geoportal — Municipalidad de Tres de Febrero',
    url: 'https://geoportal.tresdefebrero.gob.ar/',
  },
];

/* ==========================================================================
   CAPAS WMS OFICIALES CURADAS (INTEGRACION_GEOPORTAL.md §3)
   Solo Parcelario y Red de Tránsito Pesado: cloacas/agua están desactualizadas.
   ========================================================================== */

export type CapaWmsId = 'parcelario' | 'transito_pesado';

export interface ParametrosCapaWms {
  layers: string;
  format: 'image/png';
  transparent: boolean;
  version: '1.1.1';
}

export interface DefinicionCapaWms {
  id: CapaWmsId;
  titulo: string;
  descripcion: string;
  /** Opacidad inicial en porcentaje (0–100), calibrable acá. */
  opacidadInicial: number;
  /** Objeto estable: evita re-pedir teselas en cada render de React. */
  params: ParametrosCapaWms;
}

export const CAPAS_WMS: readonly DefinicionCapaWms[] = [
  {
    id: 'parcelario',
    titulo: 'Parcelario catastral',
    descripcion: 'Límites de parcelas del padrón municipal (uso orientativo).',
    opacidadInicial: 70,
    params: {
      layers: ENV.VITE_GEOPORTAL_LAYER_PARCELARIO,
      format: 'image/png',
      transparent: true,
      version: '1.1.1',
    },
  },
  {
    id: 'transito_pesado',
    titulo: 'Red de tránsito pesado',
    descripcion: 'Corredores habilitados para vehículos de carga pesada.',
    opacidadInicial: 90,
    params: {
      layers: ENV.VITE_GEOPORTAL_LAYER_TRANSITO_PESADO,
      format: 'image/png',
      transparent: true,
      version: '1.1.1',
    },
  },
];

export const OPACIDAD_WMS_MIN = 0;
export const OPACIDAD_WMS_MAX = 100;

export interface EstadoCapaWms {
  activa: boolean;
  /** Porcentaje 0–100. */
  opacidad: number;
}

export const CAPAS_WMS_INICIALES: Record<CapaWmsId, EstadoCapaWms> = {
  parcelario: { activa: false, opacidad: 70 },
  transito_pesado: { activa: false, opacidad: 90 },
};
