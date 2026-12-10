# Plan de Implementación: Desglose Individual de Capas de Zonificación y Mejoras de Plano Abierto

**Tarjeta:** CARD-GEO-10 | **Estimación:** 2 SP | **Rama:** `feat/capas-zonificacion-desglosadas`  
**Responsable:** Luis M | **Etiquetas:** Frontend · GIS / UX de Mapa  
**URL:** https://trello.com/c/VSgH2HIG

---

## 0. Verificación de Dependencias y Contexto (Pre-flight)

| Dependencia / Artefacto | Estado en rama base (`dev`) | Reutilización / Refactor |
| :--- | :--- | :--- |
| `frontend/src/components/ControlCapas.tsx` | ✅ Presente (panel colapsable con toggles por grupo) | Reescrito: desglose anidado + mapa base + WMS |
| `frontend/src/components/MapView.tsx` | ✅ Presente (`GeoJSON` + `TileLayer` OSM + pane de etiquetas) | Sumar estado de dos niveles, WMS, mapa base y barra de controles |
| `frontend/src/constants/capas.ts` | ✅ Presente (`GrupoCapaId`, `VISIBILIDAD_INICIAL`, `GRUPOS_CAPA`) | Extender con `VisibilidadCapas`, `DESGLOSE_ZONAS`, helpers |
| `frontend/src/constants/mapa.ts` | ✅ Presente (URL de OSM y colores de límites) | Re-exporta desde `mapa-base.ts` para no romper imports |
| `frontend/src/constants/zonas.ts` | ✅ Presente (`ZONA_INFO` con colores) | Alinear colores RMI con el GeoJSON |
| `data/geojson/zonificacion-2020.geojson` | ✅ Presente (12 códigos con geometría) | Reasignar `properties.color` de RMI1/2/3 |
| `frontend/src/scripts/test-capas-geojson.ts` | ✅ Presente (`TestRunner` offline) | Reutilizar estilo para `test-capas-desglose.ts` |
| `react-leaflet` / `leaflet` | ✅ Instalados (`WMSTileLayer`, `useMap`) | Sin dependencias nuevas |

> **Aislamiento:** la tarjeta es exclusivamente frontend + un único activo GeoJSON.
> No se tocan `backend/`, `scraper/` ni `shared/`.

---

## 1. Contexto y Objetivos

El mapa sólo permitía encender zonificación por **categoría** (`industrial`, `comercial`,
`logistica_pesada`, `residencial`). Planeamiento necesita distinguir códigos dentro de una
misma categoría (por ejemplo RMI1 vs RMI3) y comparar contra la referencia de
`planoabierto.tresdefebrero.gob.ar`. La tarjeta agrupa cuatro mejoras:

1. **Desglose individual** por los 12 códigos con geometría.
2. **Degradado RMI corregido**: hoy `RMI1` es el más oscuro y `RMI3` el más claro, al revés
   de la lectura progresiva de Plano Abierto.
3. **Capas WMS oficiales curadas** (Parcelario y Red de Tránsito Pesado) con opacidad regulable.
4. **Mapa base, zoom fraccional y barra de controles** para acercar la UX a la referencia.

---

## 2. Decisiones de Arquitectura

### D1 — Visibilidad en dos niveles con semántica AND
```ts
visibles.grupos[categoria] && visibles.codigos[codigo]
```
- El toggle grupal sigue existiendo y hace **cascada** sobre todos los códigos de su grupo.
- Cada código se puede apagar sin apagar el grupo.
- El checkbox grupal se muestra `indeterminate` cuando la selección es mixta (accesibilidad:
  se informa además con `aria-checked="mixed"`).
- `VISIBILIDAD_CODIGO_INICIAL` es espejo de `VISIBILIDAD_INICIAL`: los grupos que arrancan
  apagados (residencial) arrancan con todos sus códigos apagados, así el primer render no
  cambia respecto de la versión anterior.

### D2 — Sólo se ofrece lo que tiene geometría
`RC3` existe en el enum `ZonaCodigo` pero no tiene polígono en `/data/geojson`. Por eso
`DESGLOSE_ZONAS` se limita a los 12 códigos con geometría y `RC3` queda fuera del panel, en
lugar de mostrar un toggle que no produce ningún efecto visible.

### D3 — `mapa-base.ts` sin Leaflet para poder testear offline
`leaflet` importa `window` al cargarse, por lo que no se puede requerir desde `tsx` en Node.
Las constantes de mapas base y WMS viven en `constants/mapa-base.ts`, que sólo
depende de `config/env.ts`. `constants/mapa.ts` las re-exporta para que la app siga
importando desde un único lugar y la suite offline importe el módulo seguro.

### D4 — Variables `VITE_*` validadas con Zod y fallback por campo
`config/env.ts` define `EnvFrontendSchema` con defaults productivos. Si una variable llega
inválida (URL mal formada o nombre de capa vacío), se descarta **sólo ese valor** y se usa el
default, sin romper el arranque de la SPA.

### D5 — WMS montado condicionalmente y opacidad por prop
- Una capa inactiva **no se monta**: no se piden teselas al GeoServer.
- La opacidad llega como `opacity={porcentaje / 100}`; `react-leaflet` v4 actualiza el layer
  existente sin remontarlo, así que el slider no genera tráfico nuevo.
- Bajar a 0 % **no** desmonta la capa: es una decisión de UX (el slider no "pierde" el estado).
- `params` es un objeto estable en la constante (no se recrea en cada render) para evitar
  recargas de teselas; las capas se dibujan en un `pane` propio por encima de la zonificación.

### D6 — Degradado RMI
Paleta existente reutilizada, de lavanda a azul-violeta oscuro:

| Código | Hex | Rol |
| :--- | :--- | :--- |
| `RMI1` | `#9575CD` | Baja densidad (más claro) |
| `RMI2` | `#7E57C2` | Media densidad |
| `RMI3` | `#5E35B1` | Alta densidad (más oscuro) |

Se corrige en el GeoJSON **y** en `ZONA_INFO` para que la leyenda y el polígono coincidan
(la suite valida que las luminancias sean estrictamente decrecientes).

### D7 — Zoom fraccional y sin control de atribución de Leaflet
`zoomSnap={0.25}`, `zoomDelta={0.5}` y `wheelPxPerZoomLevel={120}` dan el zoom suave de la
referencia. Con `attributionControl={false}` se libera la esquina inferior derecha para la
barra de controles; la atribución se mantiene declarada en cada `TileLayer`/`WMSTileLayer`,
pero no se muestra en pantalla.

### D8 — Barra de controles sin propagar eventos al mapa
`BarraControlesMapa` agrupa zoom, ubicación (`map.locate`) y pantalla completa. Usa
`L.DomEvent.disableClickPropagation` y `disableScrollPropagation` para que clics y rueda no
lleguen al mapa, y anuncia el resultado del geolocalizado por `role="status"` (sin `alert`).

---

## 3. Archivos Tocados

**Nuevos**
- `frontend/src/config/env.ts` — esquema Zod de `VITE_*` y objeto `ENV`.
- `frontend/src/constants/mapa-base.ts` — mapas base, capas WMS y colores de límites.
- `frontend/src/components/SelectorMapaBase.tsx` — `radiogroup` nativo de mapa base.
- `frontend/src/components/CapasWmsOficiales.tsx` — render de `WMSTileLayer` activos.
- `frontend/src/components/BarraControlesMapa.tsx` — zoom, ubicación y pantalla completa.
- `frontend/src/scripts/test-capas-desglose.ts` — 27 aserciones offline.
- `frontend/.env.example` — documentación de variables `VITE_*`.

**Modificados**
- `frontend/src/constants/capas.ts` — contrato `VisibilidadCapas` y desglose por categoría.
- `frontend/src/constants/mapa.ts` — re-export desde `mapa-base.ts`.
- `frontend/src/constants/zonas.ts` — colores RMI alineados al GeoJSON.
- `frontend/src/components/CapasZonificacion.tsx` — predicado grupo AND código.
- `frontend/src/components/MapView.tsx` — estado de dos niveles, WMS, mapa base, barra, zoom.
- `frontend/src/components/ControlCapas.tsx` — panel integrado (desglose, base y WMS).
- `frontend/package.json` — script `test:capas-desglose` encadenado en `test`.
- `data/geojson/zonificacion-2020.geojson` — `properties.color` de RMI1/2/3.
- `.env.example` — variables `VITE_*` equivalentes a las del backend.
- `docs/COMANDOS_TEST.md` — comando y conteo de la nueva suite.

---

## 4. Criterios de Aceptación

- [x] Los 12 códigos con geometría se pueden encender/apagar individualmente.
- [x] El toggle grupal hace cascada y muestra estado `indeterminate` en selección mixta.
- [x] `RMI1` → `RMI2` → `RMI3` se lee como degradado progresivo (claro → oscuro).
- [x] Las dos capas WMS curadas se activan, y su slider regula la opacidad 0–100 %.
- [x] Selector de mapa base con Claro (OSM), Argenmap (IGN) y Satelital.
- [x] Zoom fraccional y barra inferior derecha con zoom, ubicación y pantalla completa.
- [x] `attributionControl` desactivado, sin solapa de créditos en el panel.
- [x] Tooltips, popups y navegación por teclado de zonas se mantienen.
- [x] Panel con `max-h-[70vh]`, nota orientativa y overlay institucional intactos.
- [x] Sin `any`, sin `@ts-ignore`, sin dependencias nuevas.
- [x] `npm run build` y `npm test` en `frontend/` en verde (26 + 19 + 27 aserciones).

---

## 5. Verificación Manual

Smoke test con Chrome headless sobre `npm run dev`:

| Escenario | Resultado |
| :--- | :--- |
| Panel en desktop y mobile | Abre/cierra, sin clipping horizontal del `fieldset` |
| Toggles de mapa base | 3 radios, cambia teselas (OSM / Argenmap / Esri) |
| Capas WMS | 2 toggles, teselas del GeoServer con opacidad 70 % y 90 % |
| Desglose | 18 checkboxes (12 códigos + 6 grupos), cascada e `indeterminate` |
| Slider de opacidad | 0–100 % sin recarga de la página |
| Panel sin créditos y consola | Sin solapa de créditos, sin errores JS |

---

## 6. Riesgos y Mitigaciones

| Riesgo | Mitigación |
| :--- | :--- |
| El GeoServer no responde o cambia de capa | URLs y nombres en `VITE_*`; la app funciona sin WMS activo |
| Argenmap/Esri caídos | El mapa base inicial es OSM; el error queda acotado a las teselas |
| Panel demasiado alto en mobile | `max-h-[70vh]` con scroll interno y `overflow-x-hidden` |
| Regresión en filtros por categoría | La suite offline valida la cobertura exacta de códigos y el AND de dos niveles |
