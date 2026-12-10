import React from 'react';
import { WMSTileLayer } from 'react-leaflet';
import { ENV } from '../config/env';
import { CAPAS_WMS, type CapaWmsId, type EstadoCapaWms } from '../constants/mapa-base';

interface CapasWmsOficialesProps {
  estados: Record<CapaWmsId, EstadoCapaWms>;
}

/**
 * Capas WMS oficiales curadas (CARD-GEO-10, D3).
 * Solo se montan las activas: la opacidad 0 las deja invisibles sin desmontar,
 * así al volver a 100% no se re-piden las teselas. Si el geoportal cae,
 * Leaflet no pinta la capa y el resto del mapa sigue operativo.
 */
export const CapasWmsOficiales: React.FC<CapasWmsOficialesProps> = React.memo(
  ({ estados }) => (
    <>
      {CAPAS_WMS.map((capa) => {
        const estado = estados[capa.id];
        if (!estado.activa) {
          return null;
        }

        return (
          <WMSTileLayer
            key={capa.id}
            url={ENV.VITE_GEOPORTAL_WMS_URL}
            params={capa.params}
            opacity={estado.opacidad / 100}
          />
        );
      })}
    </>
  )
);

CapasWmsOficiales.displayName = 'CapasWmsOficiales';
