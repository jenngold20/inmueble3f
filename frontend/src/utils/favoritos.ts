import { FavoritosSchema, type Favoritos } from '../schemas/favoritos.schema';

export const CLAVE_FAVORITOS = 'inmuebles3f:favoritos';

/** Subconjunto de Storage que necesita la cartera (permite probarla sin navegador). */
export type AlmacenFavoritos = Pick<Storage, 'getItem' | 'setItem'>;

/** El navegador puede bloquear el acceso a localStorage (modo privado, políticas): en ese caso devuelve null. */
export const obtenerAlmacen = (): AlmacenFavoritos | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Lee la cartera guardada. Ante datos ausentes, corruptos o inaccesibles devuelve una cartera vacía. */
export const leerFavoritos = (almacen: AlmacenFavoritos | null): Favoritos => {
  try {
    const crudo = almacen?.getItem(CLAVE_FAVORITOS);
    if (!crudo) return [];
    const datos: unknown = JSON.parse(crudo);
    const resultado = FavoritosSchema.safeParse(datos);
    return resultado.success ? [...new Set(resultado.data)] : [];
  } catch {
    return [];
  }
};

/** Guarda la cartera. Devuelve false si el navegador no lo permite; la selección sigue vigente en memoria. */
export const guardarFavoritos = (almacen: AlmacenFavoritos | null, favoritos: Favoritos): boolean => {
  if (!almacen) return false;
  try {
    almacen.setItem(CLAVE_FAVORITOS, JSON.stringify(favoritos));
    return true;
  } catch {
    return false;
  }
};

export const alternarFavorito = (favoritos: Favoritos, id: string): Favoritos =>
  favoritos.includes(id) ? favoritos.filter((favorito) => favorito !== id) : [...favoritos, id];

/** Inmuebles de la cartera que existen en el catálogo actual, en el orden del catálogo. */
export const filtrarCartera = <T extends { id: string }>(inmuebles: T[], favoritos: Favoritos): T[] => {
  const ids = new Set(favoritos);
  return inmuebles.filter((inmueble) => ids.has(inmueble.id));
};
