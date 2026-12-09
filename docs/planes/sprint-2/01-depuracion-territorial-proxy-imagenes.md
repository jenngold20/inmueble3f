### 1. Qué pide la card
- **BUG-03 (Discrepancia Territorial):** En [argenprop-test-2.html](file:///c:/Users/Tecno3F/apps/inmuebles-3f/data/html-fixtures/argenprop-test-2.html#L1426-L1720) hay 3 avisos de **Ramos Mejía** (`Formosa 2600` y dos en `Yerbal 300`). Al no reconocer la localidad, el pipeline les asignó `"Caseros"` y terminaron en [mock-inmuebles.json](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/mocks/mock-inmuebles.json#L1386-L1520).
  - *Propuesta de la card:* Descartar en [argenprop.parser.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/scraper/src/parsers/argenprop.parser.ts) / [pipeline-fixtures.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/scraper/src/scripts/pipeline-fixtures.ts) si título/dirección mencionan partidos vecinos (`"Ramos Mejía"`, `"San Martín"`, `"Hurlingham"`, `"Morón"`) o si las coordenadas caen fuera de `limite-partido-3f.geojson`.
- **BUG-02 (Bloqueo de Imágenes ORB):** Fotos externas de `https://www.argenprop.com/static-content/...` fallan en navegador con `net::ERR_BLOCKED_BY_ORB`.
  - *Propuesta de la card:* Crear `GET /api/inmuebles/imagen?url=...` en backend para hacer fetch server-side y responder con `Access-Control-Allow-Origin: *` y `Cache-Control`.

---

### 2. Discusión técnica: ¿Es lo mejor o iría por otra forma?

#### A. Filtro Territorial (BUG-03) — **La idea general es correcta, pero la implementación propuesta en la card es frágil e incompleta**

1. **El bug raíz no es falta de blacklist, es un fallback silencioso a `"Caseros"`:**
   - En [localidades.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/constants/localidades.ts#L74-L91), `resolverLocalidadOficial()` devuelve `{ nombreOficial: 'Caseros', clave: 'caseros' }` por defecto cuando ningún nombre de las 15 localidades de 3F aparece en el texto.
   - Usar una **lista negra** (`"Ramos Mejía"`, `"San Martín"`, etc.) falla en dos direcciones:
     - **Falsos negativos:** se escapan localidades vecinas no listadas (ej. `Haedo`, `Villa Lynch`, `Billinghurst`, `Lomas del Mirador`, `Villa Sarmiento`, `Devoto`, `El Palomar`, etc.). De hecho, en el mismo HTML de Ramos Mejía aparece `"cerca de lomas del mirador"`.
     - **Falsos positivos peligrosos:** si buscás `"San Martín"` sobre dirección o título, vas a descartar propiedades reales de 3F sobre **Av. San Martín** (ej. [argenprop-real.html](file:///c:/Users/Tecno3F/apps/inmuebles-3f/data/html-fixtures/argenprop-real.html#L2375): `AV. SAN MARTIN 1200, Piso 2, Caseros`) o en la localidad oficial **Remedios de Escalada de San Martín**. Y si buscás sobre el título/descripción, podés descartar galpones en Ciudadela o Caseros que digan `"a 4 cuadras de Ramos Mejía"`.
2. **Bug oculto en `resolverCoordenadas()` y en la capa de Ingesta del Backend:**
   - En [pipeline-fixtures.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/scraper/src/scripts/pipeline-fixtures.ts#L96-L138), si un aviso trae `lat`/`lng` reales pero están **fuera** de `estaEnTresDeFebrero()`, no lo descarta: cae al centroide de Caseros y lo "mete a la fuerza" dentro de 3F.
   - En [ingesta.service.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/services/ingesta.service.ts#L62-L131) y [persistencia-aviso.service.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/services/persistencia-aviso.service.ts#L142-L160), hoy se llama a `determinarZonaMunicipal(lat, lng)`, pero si `dentroPartido === false`, **igual persiste el `Inmueble`** con `zonaCodigo: null` en PostgreSQL. Si mañana entra un lote de Zonaprop o una planilla manual fuera de 3F, el bug volvería a ocurrir en BD.

**Cómo lo haría mejor (Whitelist + Defensa en Profundidad):**
- **En `localidades.ts`:** Exponer una función estricta `detectarLocalidadOficial(texto)` que devuelva `null` si no matchea una de las 15 localidades oficiales (agregando alias faltantes respecto al front como `'11 de septiembre'` y `'remedios de escalada'`, y respetando límites de palabra/sufijo para no confundir `"El Palomar"` con `"Ciudad Jardín Lomas del Palomar"`).
- **En el parser/normalizador:** Evaluar primero el campo estructurado de ubicación (el sufijo tras la última coma de `.card__address`, o `location.city` / `addressLocality`). Si viene una localidad explícita y `detectarLocalidadOficial()` da `null` (ej. `Formosa 2600, Ramos Mejía` → `"Ramos Mejía"`), descartar directamente sin tocar falsos positivos de calles (`Av. San Martín`) ni menciones comerciales en el título.
- **En `pipeline-fixtures.ts` y en `ingesta.service.ts`:**
  1. Si el aviso trae coordenadas explicitas fuera de `estaEnTresDeFebrero(lat, lng)` → descartar (en backend registrar fallo `FUERA_DE_PARTIDO` en `MotivoFalloIngestaEnum`).
  2. Si no trae coordenadas y la dirección no permite identificar una de las 15 localidades oficiales (ni Georef con `departamento='Tres de Febrero'` lo resuelve dentro del polígono) → descartar, **nunca** caer por defecto a `Caseros`.

---

#### B. Proxy de Imágenes contra ORB/CORB (BUG-02) — **Funciona solo bajo una condición que hay que verificar primero, y el endpoint naive tiene riesgos de seguridad y carga**

1. **Matiz técnico sobre ORB y cabeceras:**
   - Para `<img>` sin `crossOrigin="anonymous"`, `Access-Control-Allow-Origin: *` no es lo que destraba ORB. El navegador dispara `ERR_BLOCKED_BY_ORB` cuando el CDN responde con `Cross-Origin-Resource-Policy: same-origin` o devuelve un `Content-Type` no-imagen (por ejemplo un `403`/`text/html` anti-hotlinking o challenge de Cloudflare).
   - **Punto crítico a validar antes de implementar:** si `www.argenprop.com/static-content/...` solo bloquea por `Referer` o `CORP: same-origin`, un proxy en Node.js enviando `Referer: https://www.argenprop.com/` obtiene `200 image/jpeg` y el problema queda resuelto. Pero **si Argenprop devuelve `403`/challenge Cloudflare también al `fetch()` de Node.js**, el proxy del backend va a fallar exactamente igual que el navegador.
2. **Riesgos de un endpoint `GET /api/inmuebles/imagen?url=...` abierto:**
   - **SSRF / Open Proxy:** aceptar cualquier `?url=` permite pedir IPs internas (`127.0.0.1`, metadata cloud) o usar el servidor municipal como proxy de terceros.
   - **Sin caché = latencia y riesgo de ban:** cada render del listado dispara decenas de requests concurrentes contra Argenprop.
   - **Dependencia del backend en modo mock:** hoy [inmuebles.service.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/services/inmuebles.service.ts#L11-L21) lee `mock-inmuebles.json` directo. Si el frontend corre solo (`vite` sin backend en `:3001`), las URLs `/api/inmuebles/imagen?...` van a dar error de proxy hasta que el backend esté arriba (aunque [vite.config.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/vite.config.ts#L8-L13) ya redirige `/api` a `localhost:3001`).

**Alternativas comparadas:**
- **Opción 1 (Proxy en backend endurecido + caché — evolución directa de la card, ideal para 2 SP si Argenprop responde `200` a Node):**
  - Validar query con **Zod** + **allowlist estricta de hostnames** (solo HTTPS y dominios de portales permitidos, ej. `www.argenprop.com` / `static1.sosiva451.com` / `imgar.zonapropcdn.com`, bloqueando redirecciones a IPs privadas).
  - Verificar que la respuesta remota sea `200` y `Content-Type` `image/*` (con tope de tamaño, ej. 5 MB, y timeout ~5 s).
  - Responder con `Cross-Origin-Resource-Policy: cross-origin`, `Content-Type` real de la imagen y `Cache-Control: public, max-age=86400`, respaldado por una **caché LRU en memoria o disco** en el backend para no pegarle repetidamente al portal.
  - En frontend, encapsular un helper (ej. `resolverUrlImagen(url)`) usado por [InmuebleCard.tsx](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/components/InmuebleCard.tsx) y [GaleriaFotos.tsx](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/components/GaleriaFotos.tsx) que solo envuelva URLs remotas de dominios que requieran proxy (dejando `/mock/...` intacto) y mantenga el fallback actual si el backend no responde.
- **Opción 2 (`referrerPolicy="no-referrer"` solo en frontend):**
  - Más simple (cero backend), pero **solo** sirve si el bloqueo es estrictamente por `Referer` no autorizado y no por `CORP: same-origin` o exigencia de `Referer: https://www.argenprop.com/`. Vale probarla en 2 minutos como diagnóstico, pero difícilmente alcance sola frente a `ERR_BLOCKED_BY_ORB`.
- **Opción 3 (Descarga de thumbnails en el Scraper / Storage local o S3):**
  - La mejor solución a largo plazo (resuelve incluso Cloudflare porque el scraper con Playwright tiene sesión de navegador, elimina SSRF y evita que se rompan fotos cuando el portal da de baja el aviso).
  - *Contra:* hoy [ingesta.service.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/services/ingesta.service.ts#L113-L114) ni siquiera persiste fotos en BD todavía (`fotos: []`), y requiere volumen persistente/limpieza. Para este sprint de **2 SP**, conviene dejarla como evolución (cuando se implemente la persistencia de `Fotos` y el scraper live con Playwright) y resolver hoy con la **Opción 1** si el diagnóstico de red confirma que `fetch()` server-side recibe la imagen.

---

### 3. Plan de Implementación Propuesto (sin tocar `docs/`)

1. **Diagnóstico previo (5 min):**
   - Probar con un request desde Node/PowerShell contra una URL real de `https://www.argenprop.com/static-content/...` (con y sin `Referer: https://www.argenprop.com/`) para confirmar si devuelve `200 image/*` o challenge `403`/`text/html`. (Esto define si Opción 1 funciona directo o si requiere cacheo desde Playwright/assets).
2. **Paso 1 — Corrección de Localidades Compartidas ([localidades.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/constants/localidades.ts)):**
   - Crear `detectarLocalidadOficial(texto): { nombreOficial: Localidad3F; clave: string } | null` sin fallback silencioso a `'Caseros'`.
   - Agregar alias faltantes (`'11 de septiembre'`, `'remedios de escalada'`) y mantener `resolverLocalidadOficial()` como wrapper explícito solo donde realmente se quiera fallback (o migrar todos los callers al comportamiento estricto).
3. **Paso 2 — Filtro Territorial en Scraper y Pipeline ([argenprop.parser.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/scraper/src/parsers/argenprop.parser.ts) y [pipeline-fixtures.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/scraper/src/scripts/pipeline-fixtures.ts)):**
   - Extraer la localidad desde la parte estructurada de `.card__address` (o `location.city` / `addressLocality` en JSON embebido) antes de mirar texto libre.
   - Descartar cualquier aviso cuya localidad explícita no esté en las 15 de 3F o cuyas coordenadas (`lat`, `lng`) caigan fuera de `estaEnTresDeFebrero()`.
   - Regenerar `mock-inmuebles.json` con `npm run pipeline:fixtures` y verificar que los 3 avisos de Ramos Mejía desaparecen y todo el catálogo pertenece a las 15 localidades.
4. **Paso 3 — Guardia Territorial en Backend Ingesta ([ingesta.schema.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/schemas/ingesta.schema.ts), [ingesta.types.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/types/ingesta.types.ts), [ingesta.service.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/services/ingesta.service.ts)):**
   - Incorporar `FUERA_DE_PARTIDO` en `MotivoFalloIngestaEnum` y validar `estaEnTresDeFebrero(lat, lng)` dentro de `normalizarAvisoCrudo()` antes de llegar a `guardarAvisoDeduplicado()`.
5. **Paso 4 — Endpoint Proxy de Imágenes Endurecido + Caché (si el diagnóstico del paso 1 confirma `200 image/*`):**
   - Crear capa MVC completa según `ARCHITECTURE.md`:
     - Schema Zod en `backend/src/schemas/inmuebles.schema.ts` (validando `url` HTTPS + allowlist de dominios).
     - Servicio en `backend/src/services/imagen-proxy.service.ts` (caché LRU acotada en memoria/disco, timeout con `AbortController`, validación de `Content-Type: image/*` y tamaño máximo, envío de `Referer` del portal origen).
     - Controlador en `backend/src/controllers/inmuebles.controller.ts` respondiendo bytes con `Content-Type`, `Cache-Control: public, max-age=86400` y `Cross-Origin-Resource-Policy: cross-origin` (errores delegados a `next(error)`).
     - Ruta `GET /api/inmuebles/imagen` en `backend/src/routes/inmuebles.routes.ts`, montada en [routes/index.ts](file:///c:/Users/Tecno3F/apps/inmuebles-3f/backend/src/routes/index.ts).
6. **Paso 5 — Integración en Frontend ([ImageWithFallback.tsx](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/components/ImageWithFallback.tsx), [InmuebleCard.tsx](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/components/InmuebleCard.tsx), [GaleriaFotos.tsx](file:///c:/Users/Tecno3F/apps/inmuebles-3f/frontend/src/components/GaleriaFotos.tsx)):**
   - Crear helper `resolverUrlImagen(url)` que envuelva URLs de portales externos (`/api/inmuebles/imagen?url=...`) y deje intactas las rutas `/mock/...`.
   - Mantener degradación limpia al ícono del inmueble si el proxy devuelve error o el backend está apagado.
7. **Paso 6 — Verificación:**
   - Correr `npm test` y `npm run build` en `backend/`, `frontend/` y `scraper/` (`scrape:test`), más tests específicos de filtro territorial (incluyendo falsos positivos como `"Av. San Martín, Caseros"` y `"Remedios de Escalada de San Martín"` vs `"Ramos Mejía"`) y del endpoint de imágenes (dominios permitidos, dominio bloqueado SSRF → `400`, respuesta no-imagen).