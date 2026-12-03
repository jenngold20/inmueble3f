import type { ZonaCodigo } from '../types/dominio.types.js';

/* ==========================================================================
   PADRÓN OFICIAL DE LOCALIDADES DE TRES DE FEBRERO
   Fuente: Municipalidad de Tres de Febrero (15 localidades oficiales)
   ========================================================================== */

export const LOCALIDADES_TRES_DE_FEBRERO = [
  'Caseros',
  'Churruca',
  'Ciudad Jardín Lomas del Palomar',
  'Ciudadela',
  'El Libertador',
  'José Ingenieros',
  'Loma Hermosa',
  'Martín Coronado',
  'Once de Septiembre',
  'Pablo Podestá',
  'Remedios de Escalada de San Martín',
  'Sáenz Peña',
  'Santos Lugares',
  'Villa Bosch',
  'Villa Raffo',
] as const;

export type Localidad3F = (typeof LOCALIDADES_TRES_DE_FEBRERO)[number];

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

/**
 * Normaliza una cadena de texto para comparación (minúsculas, sin acentos ni espacios extra).
 */
export function normalizarTexto(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

const ALIAS_LOCALIDADES_OFICIALES: Readonly<Record<string, Localidad3F>> = {
  'ciudad jardin': 'Ciudad Jardín Lomas del Palomar',
  '11 de septiembre': 'Once de Septiembre',
  'remedios de escalada': 'Remedios de Escalada de San Martín',
};

const PATRONES_LOCALIDADES_ORDENADOS: ReadonlyArray<{
  patronNorm: string;
  nombreOficial: Localidad3F;
  clave: string;
}> = [
  ...LOCALIDADES_TRES_DE_FEBRERO.map((nombreOficial) => ({
    patronNorm: normalizarTexto(nombreOficial),
    nombreOficial,
    clave: normalizarTexto(nombreOficial),
  })),
  ...Object.entries(ALIAS_LOCALIDADES_OFICIALES).map(([alias, nombreOficial]) => ({
    patronNorm: normalizarTexto(alias),
    nombreOficial,
    clave: normalizarTexto(nombreOficial),
  })),
].sort((a, b) => b.patronNorm.length - a.patronNorm.length);

function escaparRegExp(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function contieneFraseCompleta(textoNorm: string, fraseNorm: string): boolean {
  const regex = new RegExp(`(^|[^a-z0-9])${escaparRegExp(fraseNorm)}([^a-z0-9]|$)`);
  return regex.test(textoNorm);
}

const SUFIJOS_GENERICOS_REGION = new Set([
  'argentina',
  'provincia de buenos aires',
  'buenos aires',
  'gba oeste',
  'zona oeste',
  'gran buenos aires',
  'tres de febrero',
  'partido de tres de febrero',
]);

function esSegmentoUnidadOPiso(segmentoNorm: string): boolean {
  return /^(piso|pb|planta baja|dpto|depto|departamento|oficina|of|uf|local|lote|manzana|mz)\b/.test(
    segmentoNorm
  ) || /^\d+$/.test(segmentoNorm);
}

export interface LocalidadResuelta {
  nombreOficial: Localidad3F;
  clave: string;
}

/**
 * Detecta si un texto contiene alguna de las 15 localidades oficiales de Tres de Febrero
 * (o sus alias válidos). Devuelve `null` si no hay coincidencia, sin fallback silencioso.
 */
export function detectarLocalidadOficial(texto: string | null | undefined): LocalidadResuelta | null {
  if (!texto) return null;
  const norm = normalizarTexto(texto);
  if (!norm) return null;

  for (const entrada of PATRONES_LOCALIDADES_ORDENADOS) {
    if (contieneFraseCompleta(norm, entrada.patronNorm)) {
      return { nombreOficial: entrada.nombreOficial, clave: entrada.clave };
    }
  }

  return null;
}

/**
 * Resuelve la localidad oficial de 3F a partir de campos estructurados de ubicación.
 * - Si `localidad` o el sufijo de `direccion` nombran explícitamente una localidad externa
 *   (ej. "Formosa 2600, Ramos Mejía" o "Calle Caseros 100, San Martín"), retorna `null`
 *   para evitar falsos positivos con nombres de calles o menciones en el título.
 */
export function resolverLocalidadDesdeUbicacion(params: {
  localidad?: string | null;
  direccion?: string | null;
  titulo?: string | null;
}): LocalidadResuelta | null {
  const locNorm = params.localidad ? normalizarTexto(params.localidad) : '';
  if (locNorm) {
    const matchLocalidad = detectarLocalidadOficial(locNorm);
    if (matchLocalidad) {
      return matchLocalidad;
    }
    if (!SUFIJOS_GENERICOS_REGION.has(locNorm)) {
      return null;
    }
  }

  const direccion = params.direccion?.trim() ?? '';
  if (direccion) {
    const segmentos = direccion
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (segmentos.length >= 2) {
      for (let i = segmentos.length - 1; i >= 1; i--) {
        const segNorm = normalizarTexto(segmentos[i]);
        if (!segNorm || SUFIJOS_GENERICOS_REGION.has(segNorm) || esSegmentoUnidadOPiso(segNorm)) {
          continue;
        }
        return detectarLocalidadOficial(segNorm);
      }
    }

    const matchDireccion = detectarLocalidadOficial(direccion);
    if (matchDireccion) {
      return matchDireccion;
    }
  }

  if (params.titulo) {
    return detectarLocalidadOficial(params.titulo);
  }

  return null;
}

/**
 * Resuelve una localidad a partir de cualquier texto con fallback a Caseros (cabecera municipal).
 * Preferir `detectarLocalidadOficial` o `resolverLocalidadDesdeUbicacion` cuando se requiera
 * validación territorial estricta.
 */
export function resolverLocalidadOficial(texto: string): LocalidadResuelta {
  return detectarLocalidadOficial(texto) ?? { nombreOficial: 'Caseros', clave: 'caseros' };
}
