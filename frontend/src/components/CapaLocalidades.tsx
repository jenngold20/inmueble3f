import React from 'react';
import { GeoJSON, Popup, Tooltip } from 'react-leaflet';
import { ESTILO_LOCALIDAD } from '../constants/capas';
import { buscarLocalidadOficial } from '../constants/localidades';
import type { FeatureLocalidad } from '../schemas/geojson.schema';

interface CapaLocalidadesProps {
  localidades: FeatureLocalidad[];
}

/**
 * Límites de las localidades del partido. Se dibujan como referencia
 * territorial (trazo neutro discontinuo, sin relleno) por debajo de la
 * zonificación, para no competir con los colores de zona.
 */
export const CapaLocalidades: React.FC<CapaLocalidadesProps> = React.memo(
  ({ localidades }) => (
    <>
      {localidades.map((feature) => {
        const { nombre, cod_loc } = feature.properties;
        // El GeoJSON puede traer alias ("11 de Septiembre"): se muestra el
        // nombre oficial del catálogo de dev (CARD-UI-09) cuando coincide.
        const infoOficial = buscarLocalidadOficial(nombre);
        const nombreVisible = infoOficial?.nombre ?? nombre;
        const etiquetaVisible = infoOficial?.etiqueta ?? nombre;

        return (
          <GeoJSON
            key={`${cod_loc}-${nombre}`}
            data={feature}
            pane="localidades"
            style={ESTILO_LOCALIDAD}
            interactive
          >
            <Tooltip sticky direction="top" offset={[0, -8]} className="tooltip-localidad">
              {nombreVisible}
            </Tooltip>
            <Popup className="popup-zona" maxWidth={280}>
              <div className="space-y-1">
                <p className="text-sm font-bold text-municipal-800">{etiquetaVisible}</p>
                <p className="text-xs text-slate-600">Localidad de Tres de Febrero</p>
                <p className="text-[11px] text-slate-500">Código INDEC: {cod_loc}</p>
              </div>
            </Popup>
          </GeoJSON>
        );
      })}
    </>
  )
);

CapaLocalidades.displayName = 'CapaLocalidades';
