import { DatosCatastralesSchema, type DatosCatastrales } from '../schemas/catastro.schema';

const cachePorCoordenada = new Map<string, DatosCatastrales>();

function claveCoord(lat: number, lng: number): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

/**
 * Consulta datos catastrales orientativos de una parcela a través del adaptador
 * del backend (`GET /api/catastro/parcela`), manteniendo el frontend desacoplado
 * del geoportal externo.
 */
export const fetchParcelaPorCoordenada = async (
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<DatosCatastrales> => {
  const clave = claveCoord(lat, lng);
  const enCache = cachePorCoordenada.get(clave);
  if (enCache) {
    return enCache;
  }

  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
  });

  const response = await fetch(`/api/catastro/parcela?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Error al consultar datos parcelarios (${response.status})`);
  }

  const json: unknown = await response.json();
  if (typeof json !== 'object' || json === null || !('data' in json)) {
    throw new Error('Respuesta inválida del servicio catastral');
  }

  const parseado = DatosCatastralesSchema.safeParse((json as Record<string, unknown>).data);
  if (!parseado.success) {
    throw new Error('Los datos catastrales recibidos no cumplen el formato esperado');
  }

  cachePorCoordenada.set(clave, parseado.data);
  return parseado.data;
};
