import React, { useCallback, useMemo, useRef } from 'react';
import { GeoJSON, Popup, Tooltip } from 'react-leaflet';
import type { GeoJSON as LeafletGeoJSON, Path as LeafletPath } from 'leaflet';
import type { VisibilidadCapas } from '../constants/capas';
import type { FeatureZona, PropiedadesZona } from '../schemas/geojson.schema';
import { PopupZona } from './PopupZona';

interface CapasZonificacionProps {
  zonas: FeatureZona[];
  visibles: VisibilidadCapas;
}

const ATRIBUTOS_ACCESIBILIDAD = ['tabindex', 'role', 'aria-label', 'aria-haspopup'] as const;

type ListenerTeclado = (evento: KeyboardEvent) => void;

const ORDEN_PINTADO_CATEGORIA: Record<PropiedadesZona['categoria'], number> = {
  residencial: 1,
  industrial: 2,
  comercial: 3,
  logistica_pesada: 4,
};

/**
 * Renderiza un GeoJSON por feature para poder usar Tooltip/Popup React
 * específicos de cada zona. Orden visual de apilado: residencial < industrial <
 * comercial < logística pesada (RC).
 */
export const CapasZonificacion: React.FC<CapasZonificacionProps> = React.memo(
  ({ zonas, visibles }) => {
    const listenersRef = useRef<Map<SVGElement, ListenerTeclado>>(new Map());

    const zonasVisibles = useMemo(
      () =>
        zonas
          .filter(
            (zona) =>
              visibles.grupos[zona.properties.categoria] &&
              visibles.codigos[zona.properties.codigo]
          )
          .sort(
            (a, b) =>
              ORDEN_PINTADO_CATEGORIA[a.properties.categoria] -
              ORDEN_PINTADO_CATEGORIA[b.properties.categoria]
          ),
      [zonas, visibles]
    );

    // Leaflet 1.9 no hace focusables los paths SVG: se agregan tabindex, rol,
    // etiqueta y teclado cuando la capa se suma al mapa, y se limpian al quitarla.
    const aplicarAccesibilidad = useCallback(
      (capa: LeafletGeoJSON, propiedades: PropiedadesZona) => {
        capa.eachLayer((layer) => {
          const path = layer as LeafletPath;
          const elemento = path.getElement();
          if (!(elemento instanceof SVGElement) || listenersRef.current.has(elemento)) {
            return;
          }

          elemento.setAttribute('tabindex', '0');
          elemento.setAttribute('role', 'button');
          elemento.setAttribute('aria-haspopup', 'dialog');
          elemento.setAttribute('aria-label', `Zona ${propiedades.codigo}: ${propiedades.nombre}`);

          const alPresionar: ListenerTeclado = (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
              evento.preventDefault();
              // Popup y tooltip están enlazados al FeatureGroup (capa), no al path:
              // se abren en el centro del polígono enfocado.
              const centro = capa.getBounds().getCenter();
              capa.openPopup(centro);
              capa.openTooltip(centro);
            }

            if (evento.key === 'Escape') {
              capa.closePopup();
            }
          };

          elemento.addEventListener('keydown', alPresionar);
          listenersRef.current.set(elemento, alPresionar);
        });
      },
      []
    );

    const limpiarAccesibilidad = useCallback((capa: LeafletGeoJSON) => {
      capa.eachLayer((layer) => {
        const path = layer as LeafletPath;
        const elemento = path.getElement();
        if (!(elemento instanceof SVGElement)) {
          return;
        }

        const alPresionar = listenersRef.current.get(elemento);
        if (alPresionar) {
          elemento.removeEventListener('keydown', alPresionar);
          listenersRef.current.delete(elemento);
        }

        for (const atributo of ATRIBUTOS_ACCESIBILIDAD) {
          elemento.removeAttribute(atributo);
        }
      });
    }, []);

    return (
      <>
        {zonasVisibles.map((zona) => {
          const propiedades = zona.properties;

          return (
            <GeoJSON
              key={propiedades.codigo}
              data={zona}
              pane="zonificacion"
              style={{
                color: propiedades.color,
                weight: 1.5,
                opacity: 0.9,
                fillColor: propiedades.color,
                fillOpacity: propiedades.opacidad,
              }}
              eventHandlers={{
                add: (evento) => aplicarAccesibilidad(evento.target as LeafletGeoJSON, propiedades),
                remove: (evento) => limpiarAccesibilidad(evento.target as LeafletGeoJSON),
              }}
            >
              <Tooltip pane="tooltipPane" sticky direction="top" offset={[0, -8]} className="tooltip-zona">
                <span className="font-semibold">{propiedades.codigo}</span>
                {' · '}
                {propiedades.nombre}
              </Tooltip>
              <Popup pane="popupPane" className="popup-zona" maxWidth={280}>
                <PopupZona propiedades={propiedades} />
              </Popup>
            </GeoJSON>
          );
        })}
      </>
    );
  }
);

CapasZonificacion.displayName = 'CapasZonificacion';
