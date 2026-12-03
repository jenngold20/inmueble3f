import { z } from 'zod';
import {
  FILTROS_INICIALES,
  parsearNumeroFiltro,
  ZonaGrupoEnum,
  type FiltrosInmuebles,
} from '../schemas/filtros.schema';
import { MonedaEnum, TipoInmuebleEnum, TipoOperacionEnum } from '../schemas/inmueble.schema';

/* ==========================================================================
   SINCRONIZACIÓN DE FILTROS CON LA URL (CARD-MAP-13)
   Formato de claves en español y cortas. Un parámetro inválido se descarta
   y deja el valor por defecto: nunca se lanza un error por la URL.
   ========================================================================== */

export const CLAVES_URL = {
  tipo: 'tipo',
  operacion: 'operacion',
  localidad: 'localidad',
  m2min: 'm2min',
  m2max: 'm2max',
  precioMin: 'precioMin',
  precioMax: 'precioMax',
  moneda: 'moneda',
  zona: 'zona',
  inmueble: 'inmueble',
} as const;

export interface EstadoURL {
  filtros: FiltrosInmuebles;
  inmuebleId: string | null;
}

function esValorDe<T extends string>(validos: readonly T[], valor: string): valor is T {
  return (validos as readonly string[]).includes(valor);
}

/** Lista separada por comas. Descarta los ítems inválidos y los repetidos. */
const listaDesde = <T extends string>(validos: readonly T[]) =>
  z
    .string()
    .transform((texto) =>
      texto
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    )
    .transform((items): T[] => {
      const resultado: T[] = [];
      for (const item of items) {
        if (esValorDe(validos, item) && !resultado.includes(item)) {
          resultado.push(item);
        }
      }
      return resultado;
    })
    .catch([]);

/** Valor único de un conjunto. Si no es válido, queda en null. */
const enumDesde = <T extends string>(validos: readonly T[]) =>
  z
    .string()
    .transform((valor): T | null => (esValorDe(validos, valor) ? valor : null))
    .nullable()
    .catch(null);

/** Número no negativo usando el mismo parser que el panel de filtros. */
const numeroDesde = z
  .string()
  .transform((texto) => parsearNumeroFiltro(texto))
  .transform((resultado) =>
    resultado.estado === 'valido' && resultado.valor >= 0 ? resultado.valor : null,
  )
  .catch(null);

const localidadDesde = z.string().trim().min(1).nullable().catch(null);
const inmuebleDesde = z.string().trim().min(1).nullable().catch(null);

export const FiltrosUrlSchema = z.object({
  [CLAVES_URL.tipo]: listaDesde(TipoInmuebleEnum.options),
  [CLAVES_URL.operacion]: enumDesde(TipoOperacionEnum.options),
  [CLAVES_URL.localidad]: localidadDesde,
  [CLAVES_URL.m2min]: numeroDesde,
  [CLAVES_URL.m2max]: numeroDesde,
  [CLAVES_URL.precioMin]: numeroDesde,
  [CLAVES_URL.precioMax]: numeroDesde,
  [CLAVES_URL.moneda]: enumDesde(MonedaEnum.options),
  [CLAVES_URL.zona]: listaDesde(ZonaGrupoEnum.options),
  [CLAVES_URL.inmueble]: inmuebleDesde,
});

/**
 * Lee el estado de filtros y de selección desde el query string.
 * - Para campos de lista múltiple (tipo, zona): combina tanto valores separados por comas
 *   (?tipo=galpon,local) como claves repetidas en query string (?tipo=galpon&tipo=local).
 * - Para campos escalares (operacion, moneda, precios, etc.): conserva el último valor especificado.
 */
export function leerEstadoURL(search: string): EstadoURL {
  const params = new URLSearchParams(search);

  const obtenerUltimo = (clave: string): string | null => {
    const todos = params.getAll(clave);
    return todos.length > 0 ? todos[todos.length - 1] : null;
  };

  const obtenerLista = (clave: string): string => {
    return params.getAll(clave).join(',');
  };

  const crudo = {
    [CLAVES_URL.tipo]: obtenerLista(CLAVES_URL.tipo),
    [CLAVES_URL.operacion]: obtenerUltimo(CLAVES_URL.operacion),
    [CLAVES_URL.localidad]: obtenerUltimo(CLAVES_URL.localidad),
    [CLAVES_URL.m2min]: obtenerUltimo(CLAVES_URL.m2min),
    [CLAVES_URL.m2max]: obtenerUltimo(CLAVES_URL.m2max),
    [CLAVES_URL.precioMin]: obtenerUltimo(CLAVES_URL.precioMin),
    [CLAVES_URL.precioMax]: obtenerUltimo(CLAVES_URL.precioMax),
    [CLAVES_URL.moneda]: obtenerUltimo(CLAVES_URL.moneda),
    [CLAVES_URL.zona]: obtenerLista(CLAVES_URL.zona),
    [CLAVES_URL.inmueble]: obtenerUltimo(CLAVES_URL.inmueble),
  };

  const resultado = FiltrosUrlSchema.safeParse(crudo);

  if (!resultado.success) {
    return { filtros: { ...FILTROS_INICIALES }, inmuebleId: null };
  }

  const datos = resultado.data;
  return {
    filtros: {
      tipos: datos[CLAVES_URL.tipo],
      operacion: datos[CLAVES_URL.operacion],
      localidad: datos[CLAVES_URL.localidad],
      minM2: datos[CLAVES_URL.m2min],
      maxM2: datos[CLAVES_URL.m2max],
      minPrecio: datos[CLAVES_URL.precioMin],
      maxPrecio: datos[CLAVES_URL.precioMax],
      moneda: datos[CLAVES_URL.moneda],
      zonaGrupos: datos[CLAVES_URL.zona],
    },
    inmuebleId: datos[CLAVES_URL.inmueble],
  };
}

/**
 * Construye el query string (con "?" o vacío) a partir del estado.
 * Los valores null o listas vacías no se escriben, así la URL base queda limpia.
 * Un 0 sí se escribe: no es lo mismo que "sin filtro".
 */
export function escribirEstadoURL(filtros: FiltrosInmuebles, inmuebleId: string | null): string {
  const params = new URLSearchParams();

  if (filtros.tipos.length > 0) params.set(CLAVES_URL.tipo, filtros.tipos.join(','));
  if (filtros.operacion !== null) params.set(CLAVES_URL.operacion, filtros.operacion);
  if (filtros.localidad !== null) params.set(CLAVES_URL.localidad, filtros.localidad);
  if (filtros.minM2 !== null) params.set(CLAVES_URL.m2min, String(filtros.minM2));
  if (filtros.maxM2 !== null) params.set(CLAVES_URL.m2max, String(filtros.maxM2));
  if (filtros.minPrecio !== null) params.set(CLAVES_URL.precioMin, String(filtros.minPrecio));
  if (filtros.maxPrecio !== null) params.set(CLAVES_URL.precioMax, String(filtros.maxPrecio));
  if (filtros.moneda !== null) params.set(CLAVES_URL.moneda, filtros.moneda);
  if (filtros.zonaGrupos.length > 0) params.set(CLAVES_URL.zona, filtros.zonaGrupos.join(','));
  if (inmuebleId !== null) params.set(CLAVES_URL.inmueble, inmuebleId);

  const texto = params.toString();
  return texto.length > 0 ? `?${texto}` : '';
}
