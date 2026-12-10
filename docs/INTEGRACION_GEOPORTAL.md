# Integración y Blindaje ante Cambios del Geoportal 3F

> **Objetivo:** Documentar cómo consumimos actualmente el Geoportal/GeoServer de la Municipalidad de Tres de Febrero y las reglas arquitectónicas obligatorias para que un futuro cambio de plataforma GIS (ya anticipado por Sistemas) no rompa el backend, la base de datos ni el frontend.

---

## 1. Contexto y Riesgo Identificado
En reunión con Sistemas del municipio se confirmó que:
1. El Geoportal actual (`https://geoportal.tresdefebrero.gob.ar/geoserver/ows`) **va a cambiar a futuro**.
2. Algunas capas publicadas (por ejemplo, **red de cloacas**) están desactualizadas y **no deben utilizarse**.
3. El sistema **nunca debe garantizar** habilitación ni aptitud definitiva de uso para un inmueble: toda información urbanística mostrada es **orientativa** y queda sujeta a verificación ante Planeamiento Urbano / Habilitaciones Comerciales.

---

## 2. Arquitectura de Blindaje (Cómo desacoplarnos del Geoportal)

### Principio 1: Adaptador único en `backend/` (prohibido acoplar el resto de la app)
Ningún componente del frontend, scraper ni controlador HTTP puede depender del formato crudo de GeoNode/GeoServer (`PDA`, `CCA`, `ARA1`, `zona_cpu`, `c2`, etc.).

```text
GeoServer / API Externa (cambiable)
        │  JSON / WFS / WMS
        ▼
backend/src/services/catastro.service.ts   ◄── ÚNICO punto que conoce al proveedor
        │  Valida y traduce con Zod a contrato propio
        ▼
DatosCatastralesSchema (contrato interno estable)
        │
        ├──► PostgreSQL (InmuebleModel: columnas opcionales cacheadas)
        └──► API REST / Frontend (consumo agnóstico del proveedor)
```

### Principio 2: Configuración externalizada en `.env`
Todas las URLs y nombres de capas del proveedor deben vivir en variables de entorno validadas con Zod en `backend/src/config/env.ts`, nunca hardcodeadas en servicios o componentes:
- `GEOPORTAL_WFS_URL`
- `GEOPORTAL_WMS_URL`
- `GEOPORTAL_LAYER_PARCELARIO`
- `GEOPORTAL_LAYER_TRANSITO_PESADO`
- `GEOPORTAL_TIMEOUT_MS`

### Principio 3: Contrato interno propio con Zod
El adaptador debe traducir la respuesta externa a un esquema interno estable (ej. `DatosCatastralesSchema`), desacoplando los nombres de campos del proveedor:
- `partidaArba` (desde `PDA`)
- `nomenclaturaCatastral` (desde `CCA`)
- `zonaVigente` (desde `zona` — ordenanza COU 2020)
- `zonaAnteriorCpu` (desde `zona_cpu`, solo informativo)
- `subzona` (desde `subzona`, ej. `RC1` / `RC2` en `UF 12`)
- `macrozona` (desde `macrozona`)
- `usosSuelo` (desde `usos`)
- `enCorredorC2` (desde `c2 === 1`)
- `fos`, `fot`, `alturaMax` (desde `fos`, `fot`, `h_max`)
- `superficieParcelaM2` (desde `ARA1`)

Si mañana cambia el geoportal o pasa a una API REST propia de Habilitaciones Comerciales, **solo se reescribe el mapper dentro de `catastro.service.ts`**.

### Principio 4: Consulta puntual (nunca descargar el padrón entero) + Caché/Fallback
- `geonode:Parcelario` tiene **77.714 parcelas** (~EPSG:3857 si se baja completo). **No descargar ni cargar el GeoJSON completo en memoria.**
- Consultar únicamente de forma **puntual por BBOX en `EPSG:4326`** al momento de dar de alta o enriquecer un `Inmueble` (latencia observada ~60 ms), guardando los atributos en PostgreSQL.
- **Fallback resiliente:** mantener `data/geojson/limite-partido-3f.geojson`, `localidades.geojson` y `buen-ayre-uf12.geojson` para que la validación territorial (`Turf.js`, < 0.1 ms) y el mapa sigan funcionando incluso si el Geoportal está caído o en migración.

### Principio 5: Proxy/abstracción también para capas visuales WMS (si aplica)
- Si el frontend consume capas visuales (`<WMSTileLayer>`), centralizar la URL base y nombres de capas en configuración (`VITE_GEOPORTAL_WMS_URL` o config centralizada), con manejo elegante de errores para que una caída del WMS no bloquee el mapa base ni los pines.

---

## 3. Referencia Técnica del GeoServer Actual (Estado Relevado)

### Endpoints verificados
- **Capabilities WMS:** `https://geoportal.tresdefebrero.gob.ar/geoserver/ows?service=WMS&version=1.3.0&request=GetCapabilities`
- **Capabilities WFS:** `https://geoportal.tresdefebrero.gob.ar/geoserver/ows?service=WFS&version=1.1.0&request=GetCapabilities`
- **Consulta WFS puntual por coordenada (`EPSG:4326`):**
  ```text
  https://geoportal.tresdefebrero.gob.ar/geoserver/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=geonode:Parcelario&outputFormat=application/json&srsName=EPSG:4326&bbox=<minLng>,<minLat>,<maxLng>,<maxLat>,EPSG:4326&maxFeatures=3
  ```
  > **Nota:** El endpoint `/geoserver/ows` requiere explícitamente los parámetros `service=WFS` (o `WMS`) y `request=...`; llamarlo sin `service` devuelve `No service: ( ows )`.

### Curaduría de capas
- **✅ Capas útiles para Inmuebles 3F:**
  - `geonode:Parcelario` (estilos disponibles: `zonificacion_cpu___...`, `usos___...`, `Parcelario`)
  - `geonode:RED_DE_TRANSITO_PESADO`
  - `geonode:Macrozonas`
  - `geonode:limites3f` / `geonode:localidades` (respaldo de referencia contra nuestros GeoJSON locales)
- **❌ Capas descartadas:**
  - Red de cloacas / agua (desactualizadas según Sistemas).
  - Capas ajenas al caso de uso inmobiliario/productivo (siniestros, escuelas, comisarías, cámaras, SUBE, ciclovías, centros de salud, NBI, etc.).

---

## 4. Checklist de Migración cuando cambie el Geoportal
1. Actualizar `GEOPORTAL_WFS_URL` / `GEOPORTAL_WMS_URL` y nombres de capas en `.env`.
2. Inspeccionar el nuevo JSON/WFS con una muestra de 2–3 parcelas y actualizar únicamente el mapper en `backend/src/services/catastro.service.ts`.
3. Verificar que `DatosCatastralesSchema` siga pasando sus tests unitarios y que `InmuebleModel` no requiera migración.
4. Re-enriquecer parcelas existentes si el nuevo geoportal actualiza zonificación o nomenclaturas.
