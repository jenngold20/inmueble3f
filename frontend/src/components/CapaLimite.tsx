import React from 'react';
import { GeoJSON, Popup } from 'react-leaflet';
import { ESTILO_LIMITE } from '../constants/capas';
import type { FeatureLimite } from '../schemas/geojson.schema';

interface CapaLimiteProps {
  limite: FeatureLimite[];
}

/** Contorno del partido: debajo de la zonificación, sin relleno y sin tooltip. */
export const CapaLimite: React.FC<CapaLimiteProps> = React.memo(({ limite }) => (
  <>
    {limite.map((feature) => {
      const { partido, provincia, codigoIndec, cabecera, superficieKm2 } = feature.properties;

      return (
        <GeoJSON
          key={codigoIndec}
          data={feature}
          pane="limite"
          style={ESTILO_LIMITE}
          interactive
        >
          <Popup pane="popupPane" className="popup-zona" maxWidth={280}>
            <div className="space-y-1">
              <p className="text-sm font-bold text-municipal-800">{partido}</p>
              <p className="text-xs text-slate-600">
                {provincia} · Cabecera: {cabecera}
              </p>
              <p className="text-xs text-slate-600">Superficie: {superficieKm2} km²</p>
            </div>
          </Popup>
        </GeoJSON>
      );
    })}
  </>
));

CapaLimite.displayName = 'CapaLimite';
