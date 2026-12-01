import React from 'react';
import { GeoJSON, Popup, Tooltip } from 'react-leaflet';
import type { Path as LeafletPath } from 'leaflet';
import { obtenerColorLocalidad, obtenerEstiloLocalidad } from '../constants/capas';
import { buscarLocalidadOficial } from '../constants/localidades';
import type { FeatureLocalidad } from '../schemas/geojson.schema';

interface CapaLocalidadesProps {
  localidades: FeatureLocalidad[];
}

/**
 * Límites de las localidades del partido. Cada localidad usa un relleno suave
 * translúcido y un trazo nítido para distinguirla sobre el mapa base sin tapar
 * calles, pines ni las capas de zonificación (z-index superior).
 */
export const CapaLocalidades: React.FC<CapaLocalidadesProps> = React.memo(
  ({ localidades }) => (
    <>
      {localidades.map((feature) => {
        const { nombre, cod_loc, cod_ent } = feature.properties;
        // El GeoJSON puede traer alias ("11 de Septiembre"): se muestra el
        // nombre oficial del catálogo de dev (CARD-UI-09) cuando coincide.
        const infoOficial = buscarLocalidadOficial(nombre);
        const nombreVisible = infoOficial?.nombre ?? nombre;
        const etiquetaVisible = infoOficial?.etiqueta ?? nombre;
        const color = obtenerColorLocalidad(cod_ent);
        const estiloBase = obtenerEstiloLocalidad(cod_ent, false);
        const estiloHover = obtenerEstiloLocalidad(cod_ent, true);

        return (
          <GeoJSON
            key={`${cod_loc}-${cod_ent}-${nombre}`}
            data={feature}
            pane="localidades"
            style={estiloBase}
            interactive
            eventHandlers={{
              mouseover: (e) => {
                (e.target as LeafletPath).setStyle(estiloHover);
              },
              mouseout: (e) => {
                (e.target as LeafletPath).setStyle(estiloBase);
              },
            }}
          >
            <Tooltip sticky direction="top" offset={[0, -8]} className="tooltip-localidad">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-white shadow-sm"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                {nombreVisible}
              </span>
            </Tooltip>
            <Popup className="popup-zona" maxWidth={280}>
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-bold text-municipal-800">
                  <span
                    className="inline-block h-3 w-3 shrink-0 rounded-full border border-slate-300"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  {etiquetaVisible}
                </p>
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
