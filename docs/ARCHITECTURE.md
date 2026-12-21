# Arquitectura y Estándares de Código

## 0. Vista general del sistema

Plataforma web de uso interno para la Dirección de Inversiones de Tres de Febrero, organizada como monorepo ligero en TypeScript con contratos compartidos en `shared/` y persistencia en PostgreSQL 16 (sin PostGIS: todo cruce espacial se resuelve en aplicación con Turf.js).

> **Estado del listado en Frontend:** actualmente `frontend/src/services/inmuebles.service.ts` lee el catálogo estático `src/mocks/mock-inmuebles.json` (generado offline desde fixtures HTML). El endpoint `GET /api/inmuebles` está pendiente de implementación.

### Diagrama de contenedores e integraciones

```mermaid
flowchart LR
    subgraph Cliente["Frontend (/frontend)"]
        SPA["SPA React + Vite + Leaflet"]
        Mock["mock-inmuebles.json (listado actual)"]
        SPA -. "catálogo temporal" .-> Mock
    end

    subgraph Core["Backend (/backend - Express :3001)"]
        API["API REST /api/*"]
    end

    subgraph Extractor["Scraper (/scraper)"]
        CLI["CLI Cheerio (offline/fixtures)"]
    end

    subgraph Compartido["Contratos y Datos Estáticos"]
        Shared["shared/ (enums, localidades, allowlist)"]
        Geo["data/geojson/ (zonas, Buen Ayre, límites)"]
        Fixtures["data/html-fixtures/"]
    end

    subgraph Infra["Docker Compose"]
        PG[("PostgreSQL 16 (:5432)")]
        Adminer["Adminer (:8080)"]
        Adminer --> PG
    end

    subgraph Externos["Servicios Externos"]
        Georef["API Georef (datos.gob.ar)"]
        WFS["GeoServer 3F WFS (geonode:Parcelario)"]
        WMS["GeoServer 3F WMS (Parcelario y Tránsito)"]
        Tiles["Teselas Mapa Base (OSM / IGN Argenmap / Esri)"]
        TG["Telegram Bot API"]
        Portales["Portales Inmobiliarios (Argenprop)"]
    end

    SPA -- "GET /api/health, /scrapers/status, /catastro/parcela, /inmuebles/imagen" --> API
    SPA -- "capas WMS oficiales" --> WMS
    SPA -- "teselas" --> Tiles
    SPA -- "carga estática (?raw)" --> Geo

    API -- "Sequelize ORM" --> PG
    API -- "geocodificación fallback" --> Georef
    API -- "consulta puntual BBOX" --> WFS
    API -- "errores 500" --> TG
    API -- "Turf.js" --> Geo

    CLI -- "lee HTML" --> Fixtures
    CLI -- "POST /api/ingesta/avisos (planificado)" -.-> API
    Portales -. "captura fixtures" .-> Fixtures

    Shared --> SPA
    Shared --> API
    Shared --> CLI
```

### Arquitectura en capas del Backend

```mermaid
flowchart TD
    Req["HTTP Request (/api/*)"] --> Route["Route (/src/routes)"]
    Route --> Zod["validateSchema (Zod)"]
    Zod -- "ZodError" --> ErrHandler["errorHandler Global"]
    Zod -- "Payload válido" --> Ctrl["Controller (/src/controllers)"]
    Ctrl -- "next(error)" --> ErrHandler
    Ctrl --> Svc["Service (/src/services)"]
    Svc -- "AppError / NotFoundError / BusinessRuleError" --> ErrHandler
    Svc --> Model["Sequelize Model (/src/models)"]
    Model --> DB[("PostgreSQL 16")]
    ErrHandler -- "500 no controlado" --> TG["notificarErrorCritico (Telegram)"]
    ErrHandler --> ResErr["JSON { success: false, error }"]
    Ctrl --> ResOk["JSON { success: true, data } / image/*"]
```

### Secuencia: Ingesta de un lote (`POST /api/ingesta/avisos`)

Flujo real implementado en `ingesta.service.ts` y `persistencia-aviso.service.ts`:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Cliente / CLI
    participant MW as validateSchema (IngestaLoteSchema)
    participant Ing as ingesta.service
    participant Cor as corrida-scraper.service
    participant Geo as geo.service + localidades
    participant Cat as catastro.service (WFS/GeoJSON)
    participant Per as persistencia-aviso.service
    participant DB as PostgreSQL

    Client->>MW: POST /api/ingesta/avisos { fuente, avisos[] }
    MW-->>Client: 400 si el sobre es inválido
    MW->>Ing: procesarLoteAvisos(lote)
    Ing->>Cor: iniciarCorrida(fuente)
    Cor->>DB: INSERT corridas_scraper (estado=EN_PROCESO)

    loop Para cada aviso del lote
        Ing->>Ing: AvisoCrudoIngestaSchema.safeParse + descartar tipo "otro"
        Ing->>Ing: Verificar lat/lng presentes (si faltan -> SIN_COORDENADAS)
        Ing->>Geo: estaEnTresDeFebrero(lat, lng) + resolverLocalidadDesdeUbicacion
        alt Fuera de 3F o localidad inválida
            Ing-->>Ing: Registrar fallo FUERA_DE_PARTIDO
        else Válido contra AvisoCrudoSchema
            Ing->>Per: guardarAvisoDeduplicado(aviso, ctx)
            opt Enriquecimiento catastral activo (fuera de transacción)
                Per->>Cat: obtenerDatosCatastralesSiAplica(lat, lng)
                Cat-->>Per: DatosCatastrales (WFS o fallback GeoJSON)
            end
            Per->>DB: BEGIN TRANSACTION SERIALIZABLE (hasta 3 reintentos SSI)
            Per->>DB: SELECT pg_advisory_xact_lock(hashFnv1a(celda ~111m))
            Per->>DB: findOne Aviso por (fuente, idExterno)
            alt Aviso existente
                Per->>DB: UPDATE camposMutables + fechaVistoUltimaVez + estado=activo
            else Aviso nuevo
                Per->>DB: buscarInmuebleCoincidenteEnBD (BBox + Turf <=80m, +-5% m2)
                opt Sin inmueble coincidente
                    Per->>Geo: determinarZonaMunicipal(lat, lng)
                    Per->>DB: INSERT inmuebles (incluye campos catastrales)
                end
                Per->>DB: INSERT avisos
            end
            Per->>DB: COMMIT
        end
    end

    Ing->>Cor: finalizarCorrida(corridaId, metricas, mensajeError)
    Cor->>DB: UPDATE corridas_scraper (estado=OK o FALLO)
    Ing-->>Client: 201 (nuevos > 0) o 200 ResultadoIngesta
```

### Secuencia: Consulta catastral desde la ficha (`GET /api/catastro/parcela`)

```mermaid
sequenceDiagram
    autonumber
    participant Drawer as InmuebleDrawer
    participant Hook as useDatosCatastrales + catastro.service (front)
    participant API as GET /api/catastro/parcela
    participant Geo as geo.service (Turf)
    participant Svc as catastro.service (back)
    participant WFS as GeoServer 3F (WFS)

    Drawer->>Hook: Solicitar datos parcelarios (lat, lng)
    alt Cache en memoria del navegador (clave lat,lng 5 dec.)
        Hook-->>Drawer: DatosCatastrales en caché
    else Cache miss
        Hook->>API: GET /api/catastro/parcela?lat&lng
        API->>Svc: ConsultaParcelaQuerySchema (400 si inválida)
        Svc->>Geo: estaEnTresDeFebrero(lat, lng)
        alt Fuera del partido
            Svc-->>API: BusinessRuleError (422 UNPROCESSABLE_ENTITY)
        else Dentro de 3F
            alt CacheLRU hit en backend (TTL 24h, max 1000)
                Svc-->>API: DatosCatastrales cacheados
            else Cache miss o deduplicación in-flight
                Svc->>WFS: GetFeature BBOX +-0.0001 grados EPSG:4326 (timeout 3500ms)
                alt WFS responde feature válida
                    Svc->>Svc: Elegir polígono exacto con Turf.js (o cercano -> aproximada)
                    Svc->>Svc: Mapear a DatosCatastralesSchema + nomenclaturaLegible
                    Svc->>Svc: Guardar en CacheLRU
                else Error HTTP, timeout o vacío
                    Svc->>Geo: determinarZonaMunicipal(lat, lng)
                    Svc-->>Svc: Construir fallback_geojson (precision=aproximada)
                end
                Svc-->>API: 200 { success: true, data: DatosCatastrales }
            end
        end
        API-->>Hook: Respuesta JSON validada con Zod
        Hook-->>Drawer: Renderiza DatosCatastralesBox + aviso orientativo
    end
```

Referencias complementarias:
- [Integración y blindaje ante cambios del Geoportal](./INTEGRACION_GEOPORTAL.md)
- [Modelo Entidad-Relación (MER)](./MER.md)
- [Documentación y contrato OpenAPI de APIs](./api/README.md)

---

## 1. Backend (`/backend`) - Arquitectura en Capas Estricta
El flujo de una petición DEBE respetar este orden unidireccional:
`Request` -> `Route` -> `Zod Validation Middleware` -> `Controller` -> `Service` -> `Sequelize Model` -> `Database`

### Reglas por capa:
- **Routes (`/src/routes`):** Solo definen el verbo HTTP, el path y encadenan middlewares con el método del controlador. Cero lógica.
- **Middlewares (`/src/middlewares`):** Incluyen el validador genérico de Zod (`validateSchema`) y el manejador centralizado de errores (`errorHandler`).
- **Controllers (`/src/controllers`):** Extraen datos ya validados de `req.body`, `req.query` o `req.params`, llaman al `Service` correspondiente y devuelven la respuesta HTTP estandarizada. **PROHIBIDO** importar modelos de Sequelize o hacer cálculos de negocio en un controlador.
- **Services (`/src/services`):** Contienen toda la lógica de negocio (deduplicación de inmuebles, cruce espacial con Turf.js, geocodificación con API Georef, estadísticas de consultas).
- **Models (`/src/models`):** Definición de tablas y relaciones en Sequelize.

## 2. Scraper (`/scraper`) - Reglas de Extracción Resiliente
- **Desarrollo Offline-First:** Ningún parser se desarrolla pegándole en loop al sitio real. Primero se descarga el HTML en `/data/html-fixtures/` y se programa el extractor contra el archivo estático.
- **Prioridad de Hidratación:** Antes de parsear nodos DOM con selectores CSS frágiles, verificar siempre si el portal inyecta un JSON de estado (ej. `<script id="__NEXT_DATA__">` o `<script type="application/ld+json">`).
- **Salida Estandarizada:** Todo scraper DEBE devolver un array validado por el esquema Zod `AvisoCrudoSchema` antes de enviarlo al servicio de ingesta.
- **Trazabilidad:** Cada ejecución debe registrar un log en la tabla `CorridasScraper` (fecha, fuente, avisos leídos, nuevos, actualizados, estado y error si falló).

## 3. Frontend (`/frontend`) - Reglas de UI y Estado
- **Sincronización con URL:** Todos los filtros del mapa (tipo, operación, m2, precio, localidad, rubro) DEBEN reflejarse en los `searchParams` de la URL para permitir compartir búsquedas por link.
- **Separación UI / Datos:** Los componentes visuales no hacen `fetch` directo. Las llamadas a la API viven en `/src/services` o custom hooks tipados.
- **Rendimiento en Mapa (Leaflet):** Las capas GeoJSON de zonificación se cargan una sola vez y se memorizan.
- **Guías de Diseño y UX:** Consultar [FRONTEND_GUIDELINES.md](./FRONTEND_GUIDELINES.md) para estándares de modales, skeletons, alertas y accesibilidad, y [IDENTIDAD_VISUAL.md](./IDENTIDAD_VISUAL.md) para tokens de color y tipografía.