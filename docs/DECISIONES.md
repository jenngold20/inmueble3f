# Registro de Decisiones de Arquitectura (ADR)
## Plataforma Inmobiliaria Tres de Febrero

Este documento recopila las decisiones técnicas y arquitectónicas clave adoptadas para el proyecto. Cada decisión tiene formato conciso: **Contexto**, **Decisión** y **Consecuencias/Justificación**, garantizando que el equipo comprenda el *por qué* detrás del código sin necesidad de documentación burocrática.

---

### [ADR-001] Validación de Dominio Unificada con Zod y Tipado Estricto TypeScript
- **Fecha:** 2026-11-16
- **Estado:** Aceptado e Implementado
- **Contexto:** La plataforma ingesta datos heterogéneos desde portales inmobiliarios (scrapers con datos sucios, campos incompletos, precios en distintas monedas) y expone una API REST consumida por el frontend SPA.
- **Decisión:** 
  - Centralizar todos los contratos de dominio, enums y esquemas de validación en `backend/src/schemas/dominio.schema.ts` utilizando **Zod**.
  - Derivar todos los tipos TypeScript mediante `z.infer<typeof Schema>` en `backend/src/types/dominio.types.ts`.
  - Prohibir estrictamente el uso de `any` y tipos duplicados en interfaces manuales.
- **Consecuencias:**
  - **Positivas:** Una sola fuente de verdad para runtime y tiempo de compilación. Si una regla de negocio cambia (e.g. un nuevo tipo de inmueble), el compilador detecta inconsistencias en todo el proyecto.
  - **Trade-off:** Requiere que todo input HTTP (`body`, `params`, `query`) pase obligatoriamente por middlewares de Zod antes de alcanzar la capa de controladores.

---

### [ADR-002] Persistencia con PostgreSQL 16 y Sequelize ORM (Stack Cerrado)
- **Fecha:** 2026-11-16
- **Estado:** Aceptado e Implementado
- **Contexto:** Se requiere una base de datos relacional estándar y robusta para transacciones ACID, relacionando inmuebles, avisos históricos de portales, fotos y auditoría de corridas de scrapers.
- **Decisión:**
  - Utilizar **PostgreSQL 16** desplegado vía Docker Compose.
  - Gestionar modelos, migraciones y asociaciones exclusivamente mediante **Sequelize ORM** en modo TypeScript (`src/models/`).
  - Restricción dura: Prohibido migrar o introducir Prisma, TypeORM, Mongo u otros ORMs.
- **Consecuencias:**
  - **Positivas:** Simplicidad operativa, estabilidad probada en entornos Node.js y control explícito sobre las transacciones y claves foráneas.
  - **Trade-off:** Sequelize requiere declarar tipos de atributos y tipos de creación (`Optional`) de forma explícita en TypeScript para evitar advertencias de tipado.

---

### [ADR-003] Cruce Espacial en Capa de Aplicación con Turf.js (Sin PostGIS)
- **Fecha:** 2026-11-16
- **Estado:** Aceptado e Implementado
- **Contexto:** Cada inmueble debe asociarse a su zonificación municipal (Ordenanza 2020) y determinarse si califica en el polo logístico del Plan Buen Ayre (U.F. 12).
- **Decisión:**
  - Resolver el cruce espacial completamente en la capa de backend en memoria utilizando **Turf.js** (`@turf/boolean-point-in-polygon`).
  - No instalar ni depender de la extensión espacial **PostGIS** en la base de datos PostgreSQL.
- **Consecuencias:**
  - **Positivas:** 
    - Portabilidad total de la base de datos (cualquier instancia estándar de Postgres sirve sin extensiones binarias).
    - Latencia ultrabaja verificada: **0.11 ms por coordenada** en benchmark nativo de Node.js, liberando a la base de datos de cómputo geométrico.
  - **Trade-off:** Las capas GeoJSON deben cargarse en memoria del proceso Node.js al iniciar la aplicación.

---

### [ADR-004] Estandarización de Capas GeoJSON (RFC 7946 / EPSG:4326)
- **Fecha:** 2026-11-16
- **Estado:** Aceptado e Implementado
- **Contexto:** Las fuentes cartográficas municipales (PDFs y planos de ordenanza) deben ser consumibles de forma unificada tanto por el backend (Turf.js) como por el frontend (Leaflet).
- **Decisión:**
  - Almacenar las capas en `/data/geojson/` bajo el estándar **RFC 7946 GeoJSON**:
    - `limite-partido-3f.geojson`: Polígono perimetral cerrado del partido.
    - `zonificacion-2020.geojson`: `FeatureCollection` con zonas comerciales (`C1`, `C2`, `C3`), industriales (`RMI1`, `RMI2`, `RMI3`) y residenciales (`R1a`, `R2a`).
    - `buen-ayre-uf12.geojson`: Sectores `RC1`, `RC2` y `RC3` del Plan U.F. 12.
  - Coordenadas estrictamente en formato WGS84 `[longitud, latitud]` con primer y último vértice idénticos (anillos cerrados).
- **Consecuencias:**
  - **Positivas:** Cero conversiones de proyección entre backend y frontend. Compatible directo con React-Leaflet y herramientas de inspección como geojson.io.
  - **Trade-off:** La precisión depende de la digitalización vectorial inicial contra la cartografía oficial de la provincia/municipio.

---

### [ADR-005] Geocodificación con API Georef Argentina como Fallback
- **Fecha:** 2026-11-16
- **Estado:** Aceptado
- **Contexto:** Muchos avisos inmobiliarios solo contienen dirección en texto (calle y altura) sin coordenadas geográficas (`lat`, `lng`).
- **Decisión:**
  - Consumir la API pública oficial de Georef del Estado Nacional (`https://apis.datos.gob.ar/georef/api/direcciones`) filtrando siempre por `provincia: "Buenos Aires"` y `departamento: "Tres de Febrero"`.
  - Si Georef no devuelve resultado con confianza suficiente, marcar el aviso como pendiente de geocodificación manual y no asignarle coordenadas erróneas fuera del municipio.
- **Consecuencias:**
  - **Positivas:** Servicio gratuito sin necesidad de API keys pagas (Google Maps Geocoding) y enfocado específicamente en la nomenclatura argentina.
  - **Trade-off:** Sujeto a disponibilidad de red; se debe implementar timeout defensivo y almacenamiento en caché de coordenadas resueltas.

---

### [ADR-006] Extracción de Scrapers Offline mediante Fixtures HTML
- **Fecha:** 2026-11-16
- **Estado:** Aceptado
- **Contexto:** Los scrapers pueden sufrir bloqueos de IP (Cloudflare/DataDome) o fallar durante pruebas en desarrollo si dependen constantemente de peticiones en vivo a los portales (Argenprop, Zonaprop).
- **Decisión:**
  - Separar el desarrollo del parser de la conexión en vivo.
  - Desarrollar y testear los extractores Cheerio contra archivos HTML estáticos almacenados en `/data/html-fixtures/`.
  - Diseñar el parser con estrategia primaria de detección de JSON embebido (`__NEXT_DATA__` / Schema.org) y selectores CSS como fallback secundario.
- **Consecuencias:**
  - **Positivas:** Pruebas 100% reproducibles, rápidas, ejecutables offline en CI/CD y sin riesgo de penalización de IPs de desarrollo.
  - **Trade-off:** Se requiere renovar periódicamente los fixtures si el portal inmobiliario rediseña su marcado HTML.

---

### [ADR-007] Heurística de Deduplicación Espacial en Memoria con Turf.js (Inmueble vs Aviso)
- **Fecha:** 2026-11-18
- **Estado:** Aceptado e Implementado (`[CARD-ING-03A]`)
- **Contexto:** 
  En los portales inmobiliarios y planillas municipales, una misma parcela física (galpón, nave industrial o local comercial) suele ser publicada simultáneamente por múltiples inmobiliarias o comercializadoras. Cada aviso presenta precios distintos, fotos diferentes, ligeras discrepancias en el pin geográfico (hasta decenas de metros de error por aproximación del portal) y variaciones menores en la superficie informada. Si cada aviso generara un pin independiente en el mapa, la visualización territorial se saturaría de duplicados engañosos.
- **Decisión:**
  1. **Separación Estricta de Entidades:**
     - `Inmueble`: Representa la parcela o unidad física real en Tres de Febrero.
     - `Aviso`: Representa cada publicación comercial asociada. Un `Inmueble` concentra múltiples `Avisos` históricos y concurrentes.
  2. **Heurística de 4 Reglas Simultáneas:**
     Un aviso entrante se vincula a un `Inmueble` existente si y solo si cumple **TODAS** las siguientes condiciones evaluadas en memoria (`backend/src/services/deduplicacion.service.ts`):
     - **Regla 1 (Tipología Idéntica):** `aviso.tipo === candidato.tipo` (`'galpon' | 'local' | 'oficina' | 'terreno'`). Se rechaza cualquier cruce entre tipologías incompatibles aunque compartan coordenadas.
     - **Regla 2 (Localidad Normalizada):** Coincidencia insensible a mayúsculas, espacios y tildes (`Caseros`, `Ciudadela`, `Villa Bosch`, etc.).
     - **Regla 3 (Tolerancia de Superficie $\le \pm 5\%$):** 
       $$\Delta_{\text{sup}} = \frac{|\text{sup}_{\text{aviso}} - \text{sup}_{\text{candidato}}|}{\text{sup}_{\text{candidato}}} \le 0.05$$
       Evalúa prioritariamente la superficie cubierta; en su defecto la superficie total o el valor disponible. Variaciones mayores al 5% se consideran unidades funcionales independientes.
     - **Regla 4 (Distancia Geodésica $\le 80\text{ metros}$):** 
       Calculada sobre el gran círculo terrestre mediante `@turf/distance` pasando coordenadas GeoJSON en orden estricto `[longitud, latitud]`. Distancias superiores a 80 metros descartan la coincidencia.
  3. **Criterio de Desempate Multi-Candidato:**
     Si dos o más inmuebles candidatos satisfacen las 4 reglas (e.g. naves contiguas en un mismo parque industrial), el sistema selecciona automáticamente el candidato con la **menor distancia geodésica** al punto del aviso entrante.
  4. **Arquitectura Desacoplada (Función Pura):**
     La lógica de evaluación geométrica y matemática es una función pura sin estado, permitiendo evaluar 1.000 comparaciones en menos de 2 milisegundos sin sobrecargar el pool de conexiones de PostgreSQL.
- **Consecuencias:**
  - **Positivas:**
    - Visualización limpia: una sola chincheta en el mapa por propiedad física.
    - Preserva el historial comercial completo (todos los precios y comercializadoras que ofrecieron el galpón a lo largo del tiempo).
    - Rendimiento extremo: ~0.0015 ms por evaluación en memoria.
  - **Trade-off:** 
    - En caso de avisos atípicos que no informen superficie en m², la coincidencia queda supeditada a la proximidad espacial estricta bajo registro de auditoría.

---

### [ADR-008] Definiciones de Producto y Priorización Post-Demo (Reunión 01/12/2026)
- **Fecha:** 2026-12-01
- **Estado:** Aceptado (Sprint 2)
- **Contexto:** Tras la demostración del Sprint 1 ante la Dirección de Inversiones, se relevaron definiciones de alcance operativo y prioridades funcionales concretas.
- **Decisión:**
  1. **Operación de Uso Interno:** Por el momento la plataforma operará exclusivamente para uso interno de la Dirección de Inversiones (postergando la apertura pública general).
  2. **Desglose Individual de Capas y Filtros (`CARD-GEO-10`, `CARD-MAP-14`):** Dividir el control de capas del mapa y filtros por subzona individual (`RMI1`, `RMI2`, `RMI3`, `C1`, `C2`, `C3`, `RC1`, `RC2`, `RC3` y subzonas residenciales), sumando búsqueda por calle/dirección.
  3. **Exportación PDF de 1 Página por Ficha (`CARD-PDF-01`):** Priorizar la exportación individual directamente desde la ficha del inmueble (`InmuebleDrawer`) sobre una plantilla fija de 1 página provista por la Dirección (elementos fijos + variables dinámicas de la propiedad).
  4. **Parcelario Oficial (`CARD-GEO-09`):** Se solicitó el archivo parcelario a Sistemas 3F; su integración y pulido queda en Sprint 2 sujeta a la entrega del insumo.
  5. **Sistema de Favoritos (`CARD-FAV-01`):** Incorporado a Sprint 2 para preseleccionar propiedades durante la atención.
  6. **Relegado a Post-Sprint 2 / Largo Plazo:**
     - **Baja prioridad:** Carga manual mediante formulario (`CARD-ING-07`) e importación masiva por CSV (`CARD-ING-08`).
     - **Largo plazo (futuro uso público):** Nomenclador de actividades (`CARD-RUB-01`) y asistente guiado tipo cuestionario (`CARD-UX-FUT-01`) para usuarios que no conocen códigos de zonificación (`C1`, `RMI1`), mostrando cantidad de inmuebles disponibles compatibles.
- **Consecuencias:**
  - **Positivas:** Foco total del Sprint 2 en usabilidad interna diaria del equipo de Inversiones y entregas verificables sin bloquearse por definiciones de nomenclador público.
  - **Trade-off:** El parcelario y el diseño definitivo de la plantilla PDF dependen de entregas externas (Sistemas 3F y Dirección de Inversiones).

---

### [ADR-009] Documentación como Código: Mermaid + OpenAPI 3.1
- **Fecha:** 2026-12-16
- **Estado:** Aceptado e Implementado (`[CARD-DOC-01]`)
- **Contexto:** Al avanzar el Sprint 2 con nuevas integraciones (ingesta deduplicada, semáforo de scrapers, adaptador WFS catastral y proxy de imágenes), hacía falta formalizar la arquitectura técnica, el Modelo Entidad-Relación (MER) físico y el contrato de la API REST de manera que cualquier miembro del equipo pueda mantenerlos actualizados junto con los cambios de código sin fricción ni herramientas propietarias.
- **Decisión:**
  1. **Docs-as-code en el repositorio:** Toda la documentación técnica reside en archivos de texto versionados en `docs/`.
  2. **Arquitectura y MER en Mermaid (`docs/ARCHITECTURE.md`, `docs/MER.md`):** Diagramas de contenedores, capas, secuencias reales (`flowchart` / `sequenceDiagram`) y `erDiagram` sincronizado con los modelos Sequelize. GitHub los renderiza de forma nativa y sus cambios son legibles en los diffs de PR.
  3. **Contrato REST en OpenAPI 3.1 (`docs/api/openapi.yaml`):** Especificación escrita manualmente alineada a los esquemas Zod y controllers existentes, validable sin dependencias permanentes mediante `@redocly/cli` y previsualizable en Swagger/Redoc.
  4. **Regla de mantenimiento en PR:** `docs/CONTRIBUTING.md` y `AGENTS.md` exigen actualizar `openapi.yaml`, `MER.md` y/o `ARCHITECTURE.md` dentro del mismo PR cuando cambien rutas, schemas o modelos.
- **Alternativas Descartadas:**
  - *draw.io / Excalidraw / Lucidchart:* archivos binarios o JSON extensos poco legibles en Code Review, propensos a quedar obsoletos fuera del flujo de git.
  - *DBML (`dbdiagram.io`) / PlantUML:* introducen herramientas externas y sintaxis extra que GitHub no renderiza sin plugins.
  - *Generación automática desde Zod (`@asteasolutions/zod-to-openapi`):* requiere agregar una nueva dependencia al `package.json` (`AGENTS.md` §5.2); queda diferida a una card de backlog si crece la cantidad de endpoints.
- **Consecuencias:**
  - **Positivas:** Cero dependencias agregadas a los proyectos, diffs auditables en GitHub, renderizado nativo de diagramas y validación estática del contrato OpenAPI.
  - **Trade-off:** Hasta automatizar con Zod o CI, la consistencia entre el YAML/MER y el código depende de cumplir el checklist de PR.
