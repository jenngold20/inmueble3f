import type { ZonaCodigo } from '../types/dominio.types.js';

export {
  ALIAS_LOCALIDADES_OFICIALES,
  LOCALIDADES_TRES_DE_FEBRERO,
  detectarLocalidadOficial,
  normalizarTexto,
  resolverLocalidadDesdeUbicacion,
  resolverLocalidadOficial,
  type Localidad3F,
  type LocalidadResuelta,
} from '../../../shared/dist/index.js';

export interface CentroLocalidad {
  lat: number;
  lng: number;
  defaultZona: ZonaCodigo;
}

/**
 * Coordenadas de referencia (centroides reales calculados desde localidades.geojson)
 * y zonificación predominante por localidad.
 * Utilizado como fallback determinista en georreferenciación y benchmarks.
 */
export const CENTROS_LOCALIDADES: Record<string, CentroLocalidad> = {
  caseros: { lat: -34.6091, lng: -58.5658, defaultZona: 'C1' },
  churruca: { lat: -34.5577, lng: -58.6259, defaultZona: 'RC1' },
  'ciudad jardin lomas del palomar': { lat: -34.5967, lng: -58.5956, defaultZona: 'C3' },
  'ciudad jardin': { lat: -34.5967, lng: -58.5956, defaultZona: 'C3' },
  ciudadela: { lat: -34.6332, lng: -58.543, defaultZona: 'RMI2' },
  'el libertador': { lat: -34.5554, lng: -58.6153, defaultZona: 'RC1' },
  'jose ingenieros': { lat: -34.6189, lng: -58.5357, defaultZona: 'R2b' },
  'loma hermosa': { lat: -34.5684, lng: -58.6032, defaultZona: 'RMI1' },
  'martin coronado': { lat: -34.5856, lng: -58.5919, defaultZona: 'RMI1' },
  'once de septiembre': { lat: -34.566, lng: -58.6189, defaultZona: 'RMI1' },
  'pablo podesta': { lat: -34.5811, lng: -58.6112, defaultZona: 'RMI1' },
  'remedios de escalada de san martin': { lat: -34.5682, lng: -58.6291, defaultZona: 'RMI1' },
  'remedios de escalada': { lat: -34.5682, lng: -58.6291, defaultZona: 'RMI1' },
  'saenz pena': { lat: -34.5993, lng: -58.5323, defaultZona: 'R2b' },
  'santos lugares': { lat: -34.6011, lng: -58.5456, defaultZona: 'R1a' },
  'villa bosch': { lat: -34.5823, lng: -58.5804, defaultZona: 'RMI2' },
  'villa raffo': { lat: -34.61, lng: -58.5342, defaultZona: 'R2b' },
};
