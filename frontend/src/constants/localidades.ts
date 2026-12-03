/**
 * Catálogo Oficial de Localidades del Partido de Tres de Febrero (PBA).
 * Fuente: Secretaría de Trabajo y Producción / Municipalidad de Tres de Febrero.
 * Caseros es la cabecera del partido.
 * Referencia Trello: [CARD-UI-09]
 */

export interface LocalidadInfo {
  /** Nombre canónico/normalizado para persistencia y filtrado */
  nombre: string;
  /** Etiqueta descriptiva para visualización en el componente Select y UI */
  etiqueta: string;
  /** Identifica si es la cabecera distrital */
  esCabecera?: boolean;
}

export const LOCALIDADES_3F: readonly LocalidadInfo[] = [
  { nombre: 'Caseros', etiqueta: 'Caseros (cabecera)', esCabecera: true },
  { nombre: 'Churruca', etiqueta: 'Churruca' },
  { nombre: 'Ciudad Jardín Lomas del Palomar', etiqueta: 'Ciudad Jardín Lomas del Palomar' },
  { nombre: 'Ciudadela', etiqueta: 'Ciudadela' },
  { nombre: 'El Libertador', etiqueta: 'El Libertador' },
  { nombre: 'José Ingenieros', etiqueta: 'José Ingenieros' },
  { nombre: 'Loma Hermosa', etiqueta: 'Loma Hermosa' },
  { nombre: 'Martín Coronado', etiqueta: 'Martín Coronado' },
  { nombre: 'Once de Septiembre', etiqueta: 'Once de Septiembre' },
  { nombre: 'Pablo Podestá', etiqueta: 'Pablo Podestá' },
  { nombre: 'Remedios de Escalada de San Martín', etiqueta: 'Remedios de Escalada de San Martín' },
  { nombre: 'Sáenz Peña', etiqueta: 'Sáenz Peña' },
  { nombre: 'Santos Lugares', etiqueta: 'Santos Lugares' },
  { nombre: 'Villa Bosch', etiqueta: 'Villa Bosch' },
  { nombre: 'Villa Raffo', etiqueta: 'Villa Raffo' },
] as const;

/** Lista de nombres puros de las localidades oficiales de Tres de Febrero */
export const NOMBRES_LOCALIDADES_3F: readonly string[] = LOCALIDADES_3F.map((loc) => loc.nombre);

export type LocalidadTresDeFebrero = (typeof LOCALIDADES_3F)[number]['nombre'];

/**
 * Normaliza un texto para comparación tolerante a mayúsculas y diacríticos (tildes).
 */
export function normalizarLocalidad(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Alias usados por fuentes externas (p. ej. `data/geojson/localidades.geojson`)
 * para referirse a una misma localidad del catálogo oficial.
 */
const ALIAS_LOCALIDADES_3F: Readonly<Record<string, string>> = {
  '11 de septiembre': 'Once de Septiembre',
};

function normalizarClaveLocalidad(nombre: string): string {
  const normalizado = normalizarLocalidad(nombre);
  const destino = ALIAS_LOCALIDADES_3F[normalizado];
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
