# Plan de Implementación: Pipeline Offline de Conversión de HTML Fixtures a Catálogo de Inmuebles
## Tarjeta: [CARD-ING-04] | Estimación: 2 SP | Rama: feat/pipeline-html-fixtures-a-inmuebles
### Responsable: Leonardo Murano (@leonardomurano)

---

### 1. Contexto y Justificación
Para la demo del Sprint 1, el equipo necesita mostrar la aplicación frontend (mapa interactivo, filtros multicriterio, drawer de ficha detallada y listado lateral) alimentada con capturas HTML reales descargadas de Argenprop (almacenadas en `data/html-fixtures/`), sin necesidad de depender de Docker, PostgreSQL o conexiones en vivo con riesgo de bloqueo anti-bot.

El scraper extrae actualmente avisos crudos en `scraper/src/parsers/argenprop.parser.ts` y los valida contra `AvisoCrudoSchema`. Sin embargo, el frontend consume un catálogo consolidado de entidades `Inmueble` (`InmuebleSchema`) que requiere:
1. Coordenadas geográficas válidas dentro del partido de Tres de Febrero (`lat`, `lng`).
2. Cruce espacial con la zonificación municipal oficial 2020 (`zonificacion-2020.geojson`) y el Plan Buen Ayre (`buen-ayre-uf12.geojson`) vía Turf.js.
3. Normalización y tipificación estricta de usos comerciales (`local`, `galpon`, `oficina`, `terreno`).
4. Estructura relacional donde cada `Inmueble` contiene su array de `avisos` y `fotos` con URLs utilizables o imágenes mock de respaldo.
5. Emisión directa y validada contra `InmueblesSchema` en `frontend/src/mocks/mock-inmuebles.json`.

---

### 2. Archivos a Crear y Modificar

```
scraper/
├── package.json                       # Scripts: agregar "pipeline:fixtures"
└── src/
    └── scripts/
        └── pipeline-fixtures.ts       # NUEVO: Pipeline offline de extracción, geocodificación, zonificación y exportación

docs/
├── planes/
│   └── sprint-1/
│       └── 12-plan-pipeline-html-fixtures-a-inmuebles.md # Este plan
└── COMANDOS_TEST.md                   # Documentación del comando de ejecución

frontend/
└── src/
    └── mocks/
        ├── mock-inmuebles.json        # Salida actualizada generada por el pipeline
        └── mock-inmuebles.backup.json # Respaldo del catálogo base
```

---

### 3. Diseño del Pipeline (`pipeline-fixtures.ts`)

#### 3.A Extracción de Fixtures HTML
- Escanea todos los archivos `.html` y `.htm` en `data/html-fixtures/`.
- Ejecuta `parsearArgenprop(html, url)` de `scraper/src/parsers/argenprop.parser.ts`.
- Valida cada aviso con `AvisoCrudoSchema`. Si algún aviso es inválido, registra un warning y continúa con los válidos.

#### 3.B Normalización de Tipología de Inmueble
El esquema de `AvisoCrudo` admite `['local', 'galpon', 'oficina', 'terreno', 'otro']`, mientras que `InmuebleSchema` del frontend exige estrictamente `['local', 'galpon', 'oficina', 'terreno']`.
- Si `tipo === 'otro'`:
  - Se analiza el título y descripción con expresiones regulares:
    - `/galp[oó]n|dep[oó]sito|nave|industrial|almac[eé]n/i` $\rightarrow$ `'galpon'`
    - `/oficina|consultorio|estudio|apto profesional/i` $\rightarrow$ `'oficina'`
    - `/terreno|lote|fracci[oó]n|predio/i` $\rightarrow$ `'terreno'`
    - Default $\rightarrow$ `'local'` (comercial general).

#### 3.C Geocodificación Resiliente y Fallback Coordenadas 3F
- Cuando el aviso no provee `lat` o `lng` (caso común en capturas de listados):
  1. Si hay conectividad, se consulta la API de Georef Argentina filtrada por `Tres de Febrero`.
  2. Si Georef falla o se ejecuta 100% offline, se asigna el centro geográfico oficial de la localidad correspondiente (Caseros, Ciudadela, Villa Bosch, etc.) con una micro-dispersión determinista (jitter pseudoaleatorio basado en el hash del ID) de $\pm 300\text{ m}$, garantizando que los marcadores no se superpongan en el mapa y caigan siempre dentro del territorio municipal.

#### 3.D Cruce Espacial y Zonificación Oficial con Turf.js
- Carga `zonificacion-2020.geojson` y `buen-ayre-uf12.geojson`.
- Utiliza `@turf/boolean-point-in-polygon` para calcular:
  - `zonaCodigo`: `'C1'`, `'C2'`, `'RMI1'`, `'RMI2'`, `'RC1'`, etc.
  - `macrozona`: `'DESARROLLO_PRIORITARIO'`, `'PROMOCION_HABITAT'`, `'PROTECCION_PATRIMONIAL'` o `null`.

#### 3.E Generación de Entidades y Validación Zod
- Agrupa avisos similares o genera la entidad `Inmueble` con UUID deterministas o generados vía `crypto.randomUUID()`.
- Resuelve fotos: si las fotos de Argenprop son accesibles vía CDN absoluto se conservan; si son relativas (`/argenprop-real_files/...`) se mapean a URLs válidas o se asignan fotos mock en `/mock/inmuebles/...`.
- Valida la totalidad del array resultante con `InmueblesSchema.parse(inmuebles)`.
- Si pasa la validación Zod, escribe `frontend/src/mocks/mock-inmuebles.json`.

---

### 4. Criterios de Aceptación y Verificación

1. **Determinismo:** El comando `npm run pipeline:fixtures` se ejecuta en `< 3` segundos sin requerir Docker ni PostgreSQL.
2. **Validación Zod:** El archivo generado en `frontend/src/mocks/mock-inmuebles.json` debe satisfacer al 100% `InmueblesSchema`.
3. **Compatibilidad Frontend:** `npm test` y `npm run build` en `frontend/` deben compilar y pasar exitosamente.
4. **Respaldo de Seguridad:** Crea automáticamente `mock-inmuebles.backup.json` antes de sobreescribir el mock original.
