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
 * Coordenadas de referencia (centroides) y zonificación predominante por localidad.
 * Utilizado como fallback determinista en georreferenciación y benchmarks.
 */
export const CENTROS_LOCALIDADES: Record<string, CentroLocalidad> = {
  caseros: { lat: -34.6064, lng: -58.5645, defaultZona: 'C1' },
  churruca: { lat: -34.5682, lng: -58.6012, defaultZona: 'RMI1' },
  'ciudad jardin lomas del palomar': { lat: -34.5985, lng: -58.588, defaultZona: 'R1a' },
  'ciudad jardin': { lat: -34.5985, lng: -58.588, defaultZona: 'R1a' },
  ciudadela: { lat: -34.6385, lng: -58.5362, defaultZona: 'C2' },
  'el libertador': { lat: -34.5582, lng: -58.5891, defaultZona: 'RC1' },
  'jose ingenieros': { lat: -34.6221, lng: -58.5284, defaultZona: 'R2a' },
  'loma hermosa': { lat: -34.5654, lng: -58.5952, defaultZona: 'RMI2' },
  'martin coronado': { lat: -34.5883, lng: -58.5821, defaultZona: 'RMI2' },
  'once de septiembre': { lat: -34.5671, lng: -58.6083, defaultZona: 'RMI3' },
  'pablo podesta': { lat: -34.5772, lng: -58.6042, defaultZona: 'RC2' },
  'remedios de escalada de san martin': { lat: -34.5721, lng: -58.5873, defaultZona: 'RC3' },
  'remedios de escalada': { lat: -34.5721, lng: -58.5873, defaultZona: 'RC3' },
  'saenz pena': { lat: -34.5992, lng: -58.5321, defaultZona: 'C3' },
  'santos lugares': { lat: -34.6001, lng: -58.5482, defaultZona: 'C2' },
  'villa bosch': { lat: -34.5912, lng: -58.5771, defaultZona: 'RMI1' },
  'villa raffo': { lat: -34.6132, lng: -58.5251, defaultZona: 'R2b' },
};

/**
 * Normaliza una cadena de texto para comparación (minúsculas, sin acentos ni espacios extra).
 */
export function normalizarTexto(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Resuelve una localidad a partir de cualquier texto (dirección, título, localidad cruda),
 * devolviendo el nombre oficial normalizado y su clave normalizada.
 */
export function resolverLocalidadOficial(texto: string): { nombreOficial: Localidad3F; clave: string } {
  const norm = normalizarTexto(texto);

  for (const loc of LOCALIDADES_TRES_DE_FEBRERO) {
    const locNorm = normalizarTexto(loc);
    if (norm.includes(locNorm)) {
      return { nombreOficial: loc, clave: locNorm };
    }
  }

  // Si incluye "ciudad jardin" abreviado
  if (norm.includes('ciudad jardin')) {
    return { nombreOficial: 'Ciudad Jardín Lomas del Palomar', clave: 'ciudad jardin lomas del palomar' };
  }

  // Default a Caseros (cabecera municipal)
  return { nombreOficial: 'Caseros', clave: 'caseros' };
}
