# Plan de Implementación: Renderizado de Capas de Zonificación en React-Leaflet
## Tarjeta: [CARD-GEO-08] | Estimación: 2 SP | Rama: feat/renderizado-capas-zonificacion
### Responsable: Equipo Frontend — Integración GIS & Capas GeoJSON

---

### 1. Contexto y Justificación

La plataforma ya cuenta con las capas validadas en `/data/geojson/` (zonificación 2020, sectores RC del Buen Ayre, límite del partido y localidades), pero **ninguna se dibuja en el mapa**: los componentes existían sin integrarse a `MapView.tsx`. Esta tarjeta cierra ese gap y agrega las localidades como capa de referencia territorial.

**Regla del proyecto:** `docs/FRONTEND_GUIDELINES.md` §7.2 indica que `MapView.tsx` es el responsable de orquestar el `MapContainer`, las capas base y los límites. `docs/ARCHITECTURE.md` exige que las capas GeoJSON se carguen una sola vez y se memoricen. `docs/IDENTIDAD_VISUAL.md` §1 aclara que los colores de zona **no son colores institucionales**.

**Fuera de alcance:**
- Edición o recarga dinámica de archivos GeoJSON.
- Persistencia de la visibilidad de capas (se resetea al recargar).
- Cruce espacial en el navegador (lo resuelve el backend con Turf.js).

---

### 2. Archivos a Crear y Modificar

```
frontend/src/
├── components/
│   ├── MapView.tsx              # MODIFICAR: estado de capas, panes y control
│   ├── CapaLocalidades.tsx      # NUEVO: límites de localidades con tooltip/popup
│   └── ControlCapas.tsx         # MODIFICAR: color neutro de localidades
├── constants/
│   ├── capas.ts                 # MODIFICAR: grupo localidades y estilo de trazo
│   └── mapa.ts                  # MODIFICAR: colores de límite y localidades
├── schemas/
│   └── geojson.schema.ts        # MODIFICAR: MultiPolygon y esquema de localidad
├── services/
│   └── geojson.service.ts       # MODIFICAR: cargar y validar localidades
├── scripts/
│   └── test-capas-geojson.ts    # MODIFICAR: asserts de localidades
└── package.json                 # MODIFICAR: scripts test:capas y test
```

Sin dependencias nuevas: `react-leaflet` v4.2.1 ya exporta `Pane` y `zod` ya está instalado.

---

### 3. Diseño

**3.A Orquestación.** `MapView.tsx` concentra el estado local `visibles` (inicializado con `VISIBILIDAD_INICIAL`) y pasa el callback `onToggle` a `ControlCapas`. `App.tsx` no cambia.

**3.B Panes y orden de apilado.** Se crean panes propios con `<Pane>`:

| Pane | zIndex | Contenido |
| :--- | ---: | :--- |
| `limite` | 410 | Perímetro del partido |
| `localidades` | 415 | Límites de las 15 localidades |
| `zonificacion` | 420 | Polígonos C, RMI, R y RC |

Quedan por debajo de `markerPane` (600) para que los pines de inmuebles estén siempre visibles, y por debajo de `popupPane` (700).

**3.C Colores.** Las zonas usan `color` y `opacidad` de cada feature (fuente de verdad compartida con el backend); el efecto semitransparente se logra con `fillOpacity: opacidad`. La paleta institucional (`municipal-*`) se usa solo en el chrome de UI: panel, tooltips y popups. El límite del partido usa azul oscuro de marca y las localidades un gris neutro discontinuo, sin relleno, para no competir con la zonificación.

**3.D Carga sin fetch.** Se mantiene el patrón `?raw` del service: import estático, validación Zod y memoización al importar el módulo. Si una capa no valida, `obtenerCapas()` devuelve `ok: false`, no se dibuja ningún GeoJSON y `ControlCapas` muestra "no disponibles" (degradación elegante).

**3.E Localidades.** El archivo tiene 15 features `MultiPolygon` con `fid`, `cod_ent`, `cod_loc` y `nombre`. Requiere un esquema propio porque no tiene categoría, color ni opacidad. El tooltip muestra el nombre oficial y el popup agrega el código INDEC. El nombre visible se resuelve contra el catálogo oficial de `dev` (`constants/localidades.ts`, CARD-UI-09): el alias `11 de Septiembre` del GeoJSON se muestra como `Once de Septiembre` para que coincida con el selector de filtros.

**3.F Overlays.** El "Floating Info Overlay" se mueve a `bottom-4 left-4` para no pisarse con `ControlCapas`, que conserva `top-4 right-4`.

---

### 4. Pasos de Implementación

1. **Schema:** agregar `GeometriaMultiPoligonoSchema`, `PropiedadesLocalidadSchema`, `LocalidadFeatureSchema` y `LocalidadesFeatureCollectionSchema`; parametrizar `crearFeatureSchema` por geometría.
2. **Service:** importar `localidades.geojson?raw`, validarlo y exponer `localidades` en `CapasGeoJSON`.
3. **Constantes:** ampliar `GrupoCapaId`/`PaneCapa` con `'localidades'`, sumar el grupo al control, `VISIBILIDAD_INICIAL.localidades = true` y `ESTILO_LOCALIDAD` (trazo discontinuo, sin relleno).
4. **Componente:** crear `CapaLocalidades.tsx` con un `GeoJSON` por feature en `pane="localidades"`, tooltip con nombre y popup con nombre + código INDEC.
5. **Control:** resolver el color neutro de localidades en `ControlCapas`.
6. **Integración:** en `MapView`, memoizar `obtenerCapas()`, crear los tres panes y alternar la visibilidad desde el control; mover el overlay informativo.
7. **Test:** cablear `test:capas` en `package.json` y validar 15 localidades, `MultiPolygon` no vacío, nombre/código presentes y coordenadas dentro del bbox.
8. **Verificación:** `npm run build`, `npm run test` y recorrido manual del checklist.

---

### 5. Pruebas

**Automatizadas** (`npm run test`):
- 25 casos de filtros (incluye catálogo oficial de localidades y alias del GeoJSON).
- 19 validaciones de capas: esquemas Zod de las cuatro fuentes, cantidades, códigos únicos, anillos cerrados, bbox, colores alineados, localidades `MultiPolygon`, identificación, nombres únicos y pertenencia al catálogo oficial.

**Manuales** (escritorio y móvil):
- La zonificación se ve con los colores del `.geojson` y transparencia.
- El límite del partido y las localidades se dibujan por debajo de las zonas.
- El selector prende y apaga cada grupo, incluidas localidades y límite.
- El panel de capas no se superpone con el overlay informativo ni con los controles de zoom.
- Los pines de inmuebles quedan por encima de todas las capas.

---

### 6. Criterios de Aceptación (DoD)

- [x] Zonificación 2020, sectores RC y localidades se cargan y validan una sola vez.
- [x] Polígonos con colores data-driven y relleno semitransparente.
- [x] Selector de capas conectado al mapa (prende/apaga los cuatro grupos de zonificación, localidades y límite).
- [x] Tooltips y popups muestran el código oficial (C1, RMI2, RC1…) y el nombre de la localidad.
- [x] Panes propios con orden correcto respecto de pines y popups.
- [x] `npm run build` y `npm run test` pasan sin errores.
- [x] Sin dependencias nuevas, sin `any` y sin `@ts-ignore`.
