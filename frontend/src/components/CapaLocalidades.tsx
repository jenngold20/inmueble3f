import React, { useMemo } from 'react';
import L from 'leaflet';
import type { Path as LeafletPath } from 'leaflet';
import { GeoJSON, Marker, Popup, Tooltip } from 'react-leaflet';
import { COLOR_LOCALIDADES } from '../constants/mapa';
import { obtenerEstiloLocalidad } from '../constants/capas';
import { buscarLocalidadOficial } from '../constants/localidades';
import type { FeatureLocalidad } from '../schemas/geojson.schema';

interface CapaLocalidadesProps {
  localidades: FeatureLocalidad[];
}

/**
 * Calcula el centroide [lat, lng] del polígono principal de una localidad
 * usando la fórmula del área signada (shoelace) con fallback al promedio del anillo.
 */
function calcularCentroLocalidad(feature: FeatureLocalidad): [number, number] {
  const poligonos = feature.geometry.coordinates;
  let mejorAnillo = poligonos[0]?.[0] ?? [];
  let mayorSpan = -1;

  for (const poligono of poligonos) {
    const anillo = poligono[0];
    if (!anillo || anillo.length === 0) continue;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of anillo) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    const span = (maxLng - minLng) * (maxLat - minLat);
    if (span > mayorSpan) {
      mayorSpan = span;
      mejorAnillo = anillo;
    }
  }

  if (mejorAnillo.length < 3) {
    return [-34.6037, -58.5626];
  }

  let areaDoble = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < mejorAnillo.length - 1; i++) {
    const [x0, y0] = mejorAnillo[i];
    const [x1, y1] = mejorAnillo[i + 1];
    const cross = x0 * y1 - x1 * y0;
    areaDoble += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  if (Math.abs(areaDoble) < 1e-12) {
    const sum = mejorAnillo.reduce(
      (acc, [lng, lat]) => [acc[0] + lng, acc[1] + lat],
      [0, 0]
    );
    return [sum[1] / mejorAnillo.length, sum[0] / mejorAnillo.length];
  }

  const factor = 1 / (3 * areaDoble);
  return [cy * factor, cx * factor];
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function crearIconoEtiqueta(nombre: string): L.DivIcon {
  return L.divIcon({
    className: 'etiqueta-localidad',
    html: `<span class="etiqueta-localidad-texto">${escaparHtml(nombre)}</span>`,
    iconSize: [0, 0],
  });
}

/**
 * Límites de las localidades del partido. Usan contorno discontinuo sin relleno
 * permanente y etiquetas tipográficas centradas para distinguirse claramente
 * de los polígonos de zonificación (que usan relleno de color sólido).
 */
export const CapaLocalidades: React.FC<CapaLocalidadesProps> = React.memo(
  ({ localidades }) => {
    const items = useMemo(
      () =>
        localidades.map((feature) => {
          const { nombre, cod_loc, cod_ent } = feature.properties;
          const infoOficial = buscarLocalidadOficial(nombre);
          const nombreVisible = infoOficial?.nombre ?? nombre;
          const etiquetaVisible = infoOficial?.etiqueta ?? nombre;
          return {
            feature,
            cod_loc,
            cod_ent,
            nombre,
            nombreVisible,
            etiquetaVisible,
            centro: calcularCentroLocalidad(feature),
            icono: crearIconoEtiqueta(nombreVisible),
          };
        }),
      [localidades]
    );

    return (
      <>
        {items.map(({ feature, cod_loc, cod_ent, nombre, nombreVisible, etiquetaVisible, centro, icono }) => {
          const estiloBase = obtenerEstiloLocalidad(cod_ent, false);
          const estiloHover = obtenerEstiloLocalidad(cod_ent, true);

          return (
            <React.Fragment key={`${cod_loc}-${cod_ent}-${nombre}`}>
              <GeoJSON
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
                <Tooltip pane="tooltipPane" sticky direction="top" offset={[0, -8]} className="tooltip-localidad">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span
                      className="inline-block h-0.5 w-3 border-t-2 border-dashed"
                      style={{ borderColor: COLOR_LOCALIDADES }}
                      aria-hidden="true"
                    />
                    Localidad: {nombreVisible}
                  </span>
                </Tooltip>
                <Popup pane="popupPane" className="popup-zona" maxWidth={280}>
                  <div className="space-y-1">
                    <p className="flex items-center gap-1.5 text-sm font-bold text-municipal-800">
                      <span
                        className="inline-block h-0.5 w-3.5 shrink-0 border-t-2 border-dashed"
                        style={{ borderColor: COLOR_LOCALIDADES }}
                        aria-hidden="true"
                      />
                      {etiquetaVisible}
                    </p>
                    <p className="text-xs text-slate-600">Localidad de Tres de Febrero</p>
                    <p className="text-[11px] text-slate-500">Código INDEC: {cod_loc}</p>
                  </div>
                </Popup>
              </GeoJSON>

              <Marker
                position={centro}
                icon={icono}
                pane="localidades-etiquetas"
                interactive={false}
              />
            </React.Fragment>
          );
        })}
      </>
    );
  }
);

CapaLocalidades.displayName = 'CapaLocalidades';
