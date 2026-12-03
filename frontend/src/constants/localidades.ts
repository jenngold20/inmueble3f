import {
  ALIAS_LOCALIDADES_OFICIALES,
  CATALOGO_LOCALIDADES_3F,
  LOCALIDADES_TRES_DE_FEBRERO,
  normalizarTexto,
  type Localidad3F,
  type LocalidadInfo3F,
} from '../../../shared/src/index.js';

/**
 * Catálogo Oficial de Localidades del Partido de Tres de Febrero (PBA).
 * Fuente única en `shared/src/localidades.ts`.
 * Referencia Trello: [CARD-UI-09]
 */

export type LocalidadInfo = LocalidadInfo3F;
export const LOCALIDADES_3F: readonly LocalidadInfo[] = CATALOGO_LOCALIDADES_3F;

/** Lista de nombres puros de las localidades oficiales de Tres de Febrero */
export const NOMBRES_LOCALIDADES_3F: readonly string[] = LOCALIDADES_TRES_DE_FEBRERO;

export type LocalidadTresDeFebrero = Localidad3F;

/**
 * Normaliza un texto para comparación tolerante a mayúsculas y diacríticos (tildes).
 */
export const normalizarLocalidad = normalizarTexto;

function normalizarClaveLocalidad(nombre: string): string {
  const normalizado = normalizarLocalidad(nombre);
  const destino = ALIAS_LOCALIDADES_OFICIALES[normalizado];
  return destino ? normalizarLocalidad(destino) : normalizado;
}

/** Mapa para búsqueda O(1) insensible a tildes, mayúsculas y alias de fuentes externas */
const MAPA_LOCALIDADES_3F = new Map<string, LocalidadInfo>(
  LOCALIDADES_3F.map((loc) => [normalizarClaveLocalidad(loc.nombre), loc]),
);

/**
 * Busca si una localidad pertenece al catálogo oficial de Tres de Febrero.
 */
export function buscarLocalidadOficial(nombre: string): LocalidadInfo | undefined {
  return MAPA_LOCALIDADES_3F.get(normalizarClaveLocalidad(nombre));
}

/**
 * Retorna la etiqueta formal de una localidad (ej: "Caseros (cabecera)").
 * Si no está registrada en el catálogo oficial de 3F, retorna el string original.
 */
export function obtenerEtiquetaLocalidad(nombre: string): string {
  const encontrada = buscarLocalidadOficial(nombre);
  return encontrada ? encontrada.etiqueta : nombre;
}
