# Plan de Implementación: Integración y Pulido del Parcelario Oficial de Sistemas 3F

**Tarjeta:** CARD-GEO-09 | **Estimación:** 3 SP | **Rama:** `feat/integracion-parcelario-oficial`  
**Responsable:** Leonardo Murano | **Etiquetas:** Backend · Frontend GIS  
**URL:** https://trello.com/c/X0imb4x0

---

## 0. Verificación de Dependencias y Contexto (Pre-flight)

| Dependencia / Artefacto | Estado en rama actual (`main` base) | Reutilización / Refactor |
| :--- | :--- | :--- |
| `backend/src/config/env.ts` | ✅ Presente (Zod) | Extender con variables opcionales `GEOPORTAL_*` con defaults |
| `backend/src/services/geo.service.ts` | ✅ Presente (`Turf.js`, `estaEnTresDeFebrero`, `determinarZonaMunicipal`, patrón timeout/caché Georef) | Reutilizar `estaEnTresDeFebrero`, `determinarZonaMunicipal` y `@turf/boolean-point-in-polygon` |
| `backend/src/models/Inmueble.model.ts` | ✅ Presente (Sequelize) | Agregar columnas catastrales opcionales (`allowNull: true`) |
| `backend/src/services/persistencia-aviso.service.ts` | ✅ Presente (tx SERIALIZABLE + advisory lock) | Enriquecer **fuera** de la tx para no retener locks durante HTTP |
| `backend/src/middlewares/validateSchema.ts` + `errorHandler.ts` | ✅ Presentes | Reutilizar sin cambios para el nuevo endpoint `GET /api/catastro/parcela` |
| `backend/src/scripts/test-helpers.ts` | ✅ Presente (`TestRunner`) | Reutilizar para la suite offline `test-catastro.ts` |
| `frontend/src/components/InmuebleDrawer.tsx` | ✅ Presente | Sumar sección catastral orientativa + disclaimer obligatorio |
| `frontend/src/components/ControlCapas.tsx` | ✅ Presente | Sumar nota discreta de carácter orientativo |
| `data/geojson/buen-ayre-uf12.geojson` | ✅ Presente (`RC1` y `RC2`) | Mantener como respaldo offline; revisar `aptoLogistica` en `RC2` |

> **Aislamiento respecto al PR #29 (`feat-depuracion-territorial`):** este plan **no modifica** `localidades.ts`, `ingesta.service.ts`, `argenprop.parser.ts`, `inmuebles.routes.ts`, `ImageWithFallback.tsx` ni `shared/`, minimizando conflictos al mergear ambos PRs.

---

## 1. Contexto y Objetivos

Tras la reunión con Sistemas 3F se relevó el GeoServer oficial (`geonode:Parcelario`, 77.714 parcelas) y se definieron cuatro restricciones arquitectónicas:
1. **No descargar el parcelario completo a disco/memoria:** consultar únicamente por **WFS puntual (`BBOX` en `EPSG:4326`)**, con latencia verificada ~60 ms.
2. **Blindaje ante cambio futuro del Geoportal:** encapsular todo el acceso externo en un único adaptador en `backend/` (`catastro.service.ts`), con URLs/capas en `.env` y traducción estricta con **Zod** a un contrato propio (`DatosCatastralesSchema`).
3. **Curaduría de capas:** usar únicamente `Parcelario`, `RED_DE_TRANSITO_PESADO` y `Macrozonas`; **descartar** red de cloacas/agua (desactualizadas).
4. **Carácter orientativo obligatorio:** el sistema **nunca garantiza** aptitud de uso ni habilitación comercial; la UI debe indicar siempre verificación ante Planeamiento Urbano / Habilitaciones Comerciales.

---

## 2. Decisiones de Arquitectura

### D1 — Adaptador único `catastro.service.ts` + selección exacta de parcela con Turf.js
Una consulta WFS por `BBOX` reducido (`±0.0001°`, ~11 m) devuelve típicamente entre 1 y 3 parcelas contiguas. En lugar de tomar `features[0]` a ciegas (riesgo de asignar la partida ARBA del lote vecino):
1. El adaptador recibe el `FeatureCollection` del WFS.
2. Reutiliza `@turf/boolean-point-in-polygon` (ya instalado en `backend/`) para elegir la feature cuya geometría contiene exactamente `point([lng, lat])`.
3. Si el punto cae justo sobre línea municipal/vereda y ninguna feature lo contiene estrictamente, toma la primera parcela válida devuelta dentro del micro-BBOX marcando `precision: 'aproximada'` (vs `'exacta'`).

### D2 — Contrato interno Zod (`DatosCatastralesSchema`) independiente del GeoServer
Ningún consumidor (ni `InmuebleModel`, ni controllers, ni frontend) conoce los nombres crudos del GeoServer (`PDA`, `CCA`, `ARA1`, `zona_cpu`, `c2`, `h_max`). El adaptador normaliza hacia:

```ts
export const DatosCatastralesSchema = z.object({
  partidaArba: z.string().nullable(),            // PDA (clave para futura API de Habilitaciones)
  nomenclaturaCatastral: z.string().nullable(),  // CCA
  zonaVigente: z.string().nullable(),            // zona (COU 2020)
  zonaAnteriorCpu: z.string().nullable(),        // zona_cpu (referencia histórica)
  subzona: z.string().nullable(),                // subzona (ej. UF 12: Rc1 / Rc2)
  macrozonaTexto: z.string().nullable(),         // macrozona
  usosSuelo: z.string().nullable(),              // usos
  enCorredorC2: z.boolean().nullable(),          // c2 === 1
  fos: z.number().nullable(),                    // fos
  fot: z.number().nullable(),                    // fot
  alturaMax: z.number().nullable(),              // h_max
  superficieParcelaM2: z.number().nullable(),    // ARA1
  fuente: z.enum(['geoportal_wfs', 'fallback_geojson']),
  precision: z.enum(['exacta', 'aproximada']),
});
```

- **Resiliencia:** timeout defensivo (`GEOPORTAL_TIMEOUT_MS`, default `3500` ms) con `AbortController`, caché acotada en memoria (clave por coordenada redondeada a 5 decimales ≈ 1,1 m, `MAX_CACHE_SIZE = 1000`, TTL 24 h) y **fallback automático** a `determinarZonaMunicipal(lat, lng)` (`geo.service.ts`) si el GeoServer falla o devuelve timeout.
- **Sin dependencias nuevas:** usa `fetch` nativo de Node 18+, `Zod` y `@turf/boolean-point-in-polygon`.

### D3 — Enriquecimiento fuera de la transacción SERIALIZABLE
En `persistencia-aviso.service.ts` (`guardarAvisoDeduplicado()`), si se habilita el enriquecimiento catastral al crear un `Inmueble`:
- La llamada HTTP al WFS **nunca** se ejecuta dentro de `sequelize.transaction` ni sosteniendo `pg_advisory_xact_lock`, porque una latencia externa bloquearía concurrencia y dispararía timeouts de transacción.
- Se resuelve de forma opcional/asíncrona antes o por flag (`GEOPORTAL_ENRIQUECIMIENTO_ACTIVO`, `false` por defecto en tests) con fallback inmediato a Turf.js local.

### D4 — Endpoint propio `GET /api/catastro/parcela` (MVC estricto)
Se expone `GET /api/catastro/parcela?lat=-34.6061&lng=-58.5645` siguiendo `ARCHITECTURE.md`:
`Route` (`catastro.routes.ts`) → `validateSchema(ConsultaParcelaQuerySchema, 'query')` → `Controller` (`catastro.controller.ts`) → `Service` (`catastro.service.ts`).
- Permite que `InmuebleDrawer.tsx` muestre datos catastrales oficiales en vivo **desde hoy** (incluso mientras el listado use `mock-inmuebles.json`), manteniendo el frontend 100% desacoplado de GeoServer.
- Valida con `estaEnTresDeFebrero(lat, lng)` que la coordenada pertenezca al partido antes de consultar el WFS (si está fuera, devuelve `422 BusinessRuleError`).

### D5 — Aviso orientativo obligatorio en UI (sin garantías de habilitación)
- En `InmuebleDrawer.tsx`: debajo de la zonificación e indicadores (`Partida ARBA`, `Nomenclatura`, `Zona COU`, `Subzona`, `Usos`, `Corredor C2`, `FOS`, `FOT`, `Sup. parcela`), mostrar un aviso institucional claro (`role="note"`):
  > *"Información urbanística de carácter orientativo. No garantiza factibilidad ni habilitación comercial; verificar siempre ante Planeamiento Urbano / Habilitaciones Comerciales."*
- En `ControlCapas.tsx`: nota breve al pie indicando que las capas son referenciales y excluyen redes desactualizadas.

---

## 3. Archivos a Crear y Modificar

```text
backend/src/
├── config/env.ts                          # MODIFICAR: +variables GEOPORTAL_* con defaults
├── schemas/catastro.schema.ts             # NUEVO: ConsultaParcelaQuerySchema + DatosCatastralesSchema
├── services/catastro.service.ts           # NUEVO: adaptador WFS + Turf point-in-polygon + caché + fallback
├── controllers/catastro.controller.ts     # NUEVO: getParcelaPorCoordenada (sobre estándar { success, data })
├── routes/catastro.routes.ts              # NUEVO: GET /parcela con validateSchema(..., 'query')
├── routes/index.ts                        # MODIFICAR: montar /catastro
├── models/Inmueble.model.ts               # MODIFICAR: columnas catastrales opcionales (allowNull: true)
├── services/persistencia-aviso.service.ts # MODIFICAR (opcional según D3): persistir datos catastrales si existen
├── scripts/test-catastro.ts               # NUEVO: suite offline con fetcher inyectable + HTTP test
└── package.json                           # MODIFICAR: agregar catastro:test y sumarlo a test:fast

frontend/src/
├── schemas/catastro.schema.ts             # NUEVO: espejo Zod de respuesta GET /api/catastro/parcela
├── services/catastro.service.ts           # NUEVO: fetchParcelaPorCoordenada(lat, lng, signal)
├── hooks/useDatosCatastrales.ts           # NUEVO: hook con AbortController y caché en memoria por inmueble
├── components/InmuebleDrawer.tsx          # MODIFICAR: bloque de indicadores catastrales + disclaimer obligatorio
└── components/ControlCapas.tsx            # MODIFICAR: nota discreta de carácter orientativo

data/geojson/
└── buen-ayre-uf12.geojson                 # REVISAR (según definición): aptoLogistica en RC2 (zona inundable)

.env.example                               # MODIFICAR: documentar variables GEOPORTAL_*
```

---

## 4. Plan de Pruebas y Verificación

1. **Suite offline `backend/src/scripts/test-catastro.ts` (`npm run catastro:test`):**
   - Mapeo completo de payload WFS real (`PDA`, `CCA`, `zona`, `zona_cpu`, `subzona`, `usos`, `c2`, `fos`, `fot`, `h_max`, `ARA1`) hacia `DatosCatastralesSchema`.
   - Desambiguación espacial con `@turf/boolean-point-in-polygon` cuando WFS devuelve 2–3 parcelas en el BBOX (elige la que contiene el punto, no `features[0]`).
   - Caché en memoria: 1° pedido `MISS` → 2° pedido `HIT` sin re-llamar al `fetcher`.
   - Fallback resiliente a `determinarZonaMunicipal()` ante timeout (`AbortError`), HTTP `500` o JSON malformado.
   - Validación HTTP con `createApp()`: query faltante/inválida → `400`; coordenada fuera de 3F → `422`; coordenada válida → `200` con sobre `{ success: true, data }`.
2. **Regresión completa:**
   - `cd backend && npm run build && npm test` (incluye `catastro:test`) y `npm run ingesta:test` (si Postgres está levantado).
   - `cd frontend && npm run build && npm test`.
   - Prueba manual en navegador: abrir 2–3 fichas en `InmuebleDrawer` (ej. Caseros centro y zona Buen Ayre) y verificar carga de Partida ARBA, FOS/FOT, disclaimer y degradación limpia si el backend está apagado.

---

## 5. Riesgos y Mitigaciones

| Riesgo | Mitigación |
| :--- | :--- |
| El Geoportal cambia URL, capa o nombres de atributos | Todo aislado en `.env` + mapper único en `catastro.service.ts` |
| El Geoportal se cae o tarda > 3.5 s | `AbortController` + fallback automático a `geo.service.ts` (`Turf.js`) |
| Punto geocodificado cae en vereda entre dos parcelas | Micro-BBOX + Turf point-in-polygon + `precision: 'aproximada'` si no cae dentro estricto |
| Conflicto con PR #29 al mergear | Cero archivos superpuestos con `feat-depuracion-territorial` (excepto potencialmente `backend/src/routes/index.ts` y `backend/package.json`, triviales de resolver) |
| Error de esquema en BD existente al agregar columnas | Columnas con `allowNull: true` y verificación vía `npm run db:sync` |

---

## 6. Definición de Terminado (DoD)

- [ ] `catastro.service.ts` desacoplado con `.env`, caché, timeout, desambiguación Turf y fallback offline.
- [ ] Endpoint `GET /api/catastro/parcela` validado con Zod y respetando capas MVC (`ARCHITECTURE.md`).
- [ ] Columnas catastrales opcionales en `InmuebleModel` compatibles con `test-ingesta.ts`.
- [ ] `InmuebleDrawer.tsx` muestra datos catastrales orientativos (con degradación limpia si no hay conexión) y **disclaimer obligatorio** de verificación ante Habilitaciones/Planeamiento.
- [ ] `npm run build` y `npm test` en verde en `backend/` y `frontend/`.
- [ ] Cero `any`, cero `@ts-ignore`, cero dependencias nuevas.
