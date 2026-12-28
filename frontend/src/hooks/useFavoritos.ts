import { useCallback, useEffect, useState } from 'react';
import type { Favoritos } from '../schemas/favoritos.schema';
import {
  alternarFavorito,
  CLAVE_FAVORITOS,
  guardarFavoritos,
  leerFavoritos,
  obtenerAlmacen,
} from '../utils/favoritos';

interface UseFavoritosResult {
  favoritos: Favoritos;
  alternar: (id: string) => void;
  vaciar: () => void;
}

/** Cartera de favoritos del asesor (CARD-FAV-01), persistida en este navegador. */
export const useFavoritos = (): UseFavoritosResult => {
  const [favoritos, setFavoritos] = useState<Favoritos>(() => leerFavoritos(obtenerAlmacen()));

  useEffect(() => {
    guardarFavoritos(obtenerAlmacen(), favoritos);
  }, [favoritos]);

  // El evento storage solo llega desde otras pestañas; key es null cuando se borra todo el almacenamiento.
  useEffect(() => {
    const sincronizar = (evento: StorageEvent) => {
      if (evento.key === CLAVE_FAVORITOS || evento.key === null) {
        setFavoritos(leerFavoritos(obtenerAlmacen()));
      }
    };
    window.addEventListener('storage', sincronizar);
    return () => window.removeEventListener('storage', sincronizar);
  }, []);

  const alternar = useCallback((id: string) => setFavoritos((prev) => alternarFavorito(prev, id)), []);
  const vaciar = useCallback(() => setFavoritos([]), []);

  return { favoritos, alternar, vaciar };
};
