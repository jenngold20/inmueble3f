import { useEffect, useState } from 'react';
import type { DatosCatastrales } from '../schemas/catastro.schema';
import { fetchParcelaPorCoordenada } from '../services/catastro.service';

export interface EstadoDatosCatastrales {
  datos: DatosCatastrales | null;
  cargando: boolean;
  disponible: boolean;
}

/**
 * Obtiene indicadores catastrales orientativos para las coordenadas de un inmueble.
 * Cancela solicitudes pendientes al cambiar de selección o desmontar el drawer.
 */
export function useDatosCatastrales(lat: number, lng: number): EstadoDatosCatastrales {
  const [estado, setEstado] = useState<EstadoDatosCatastrales>({
    datos: null,
    cargando: true,
    disponible: true,
  });

  useEffect(() => {
    const controller = new AbortController();
    let activo = true;

    setEstado({ datos: null, cargando: true, disponible: true });

    fetchParcelaPorCoordenada(lat, lng, controller.signal)
      .then((datos) => {
        if (!activo) return;
        setEstado({ datos, cargando: false, disponible: true });
      })
      .catch(() => {
        if (!activo || controller.signal.aborted) return;
        setEstado({ datos: null, cargando: false, disponible: false });
      });

    return () => {
      activo = false;
      controller.abort();
    };
  }, [lat, lng]);

  return estado;
}
