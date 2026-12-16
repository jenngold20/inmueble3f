# API REST - Plataforma Inmobiliaria 3F

Especificación formal OpenAPI 3.1: [`openapi.yaml`](./openapi.yaml)  
URL base en desarrollo: `http://localhost:3001/api`

---

## 1. Endpoints implementados

| Método | Path | Propósito | Consumidor principal |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Verifica disponibilidad de la API y conexión a PostgreSQL (`sequelize.authenticate()`) | Frontend (`health.service.ts`), monitoreo |
| `GET` | `/api/scrapers/status` | Devuelve semáforo global y de última corrida por fuente (`VERDE` / `AMARILLO` / `ROJO`) | Frontend (`scrapers.service.ts` / Navbar) |
| `POST` | `/api/ingesta/avisos` | Recibe lotes de avisos crudos, los normaliza/filtra y persiste deduplicados | Scraper / pipeline de ingesta |
| `GET` | `/api/catastro/parcela` | Consulta datos parcelarios orientativos por `(lat, lng)` vía WFS 3F con fallback GeoJSON | Frontend (`catastro.service.ts` / Ficha) |
| `GET` | `/api/inmuebles/imagen` | Proxy seguro con allowlist de dominios y caché LRU para fotos de portales (anti-CORB/ORB) | Frontend (`InmuebleCard`, `GaleriaFotos`) |

> **Pendiente:** `GET /api/inmuebles` aún no está implementado en backend; hoy `frontend/src/services/inmuebles.service.ts` consume el catálogo estático `src/mocks/mock-inmuebles.json`.

---

## 2. Convención de respuestas y códigos HTTP

- **Sobre estándar de éxito:** `{ "success": true, "data": T, "meta"?: Record<string, any> }`
- **Sobre estándar de error:** `{ "success": false, "error": { "code": string, "message": string, "details"?: any } }`
- **Códigos HTTP utilizados:**
  - `200 OK`: lecturas (`GET`) y lotes de ingesta sin altas nuevas (`nuevos === 0`).
  - `201 Created`: ingesta exitosa con al menos un aviso nuevo (`nuevos > 0`).
  - `400 Bad Request`: error de validación Zod (`VALIDATION_ERROR`).
  - `404 Not Found`: recurso inexistente (`NOT_FOUND`).
  - `422 Unprocessable Entity`: regla de negocio incumplida, ej. coordenadas fuera de Tres de Febrero (`UNPROCESSABLE_ENTITY`).
  - `500 Internal Error`: excepción no controlada capturada por `errorHandler.ts` (`INTERNAL_SERVER_ERROR`).
  - `502 / 504` (proxy imágenes) y `503` (falla de conexión a BD durante una corrida de ingesta).

> **Desvío conocido (`GET /api/health`):** además de `success` y `data`, retorna `status`, `db` y `timestamp` en el nivel raíz para mantener compatibilidad con `frontend/src/services/health.service.ts`.

---

## 3. Cómo visualizar y validar `openapi.yaml`

- **Validar lint OpenAPI (sin instalar dependencias):**
  ```powershell
  npx --yes @redocly/cli@latest lint docs/api/openapi.yaml
  ```
- **Vista previa interactiva en navegador:**
  ```powershell
  npx --yes @redocly/cli@latest preview-docs docs/api/openapi.yaml
  ```
- **Alternativas rápidas:** pegar [`openapi.yaml`](./openapi.yaml) en [Swagger Editor](https://editor.swagger.io) o abrirlo en VS Code con la extensión **OpenAPI (Swagger) Editor**.

---

## 4. Evolución planificada (Backlog)

Hoy `openapi.yaml` se mantiene manualmente junto a cada PR (ver [CONTRIBUTING.md](../CONTRIBUTING.md)). A futuro se evaluará generar la especificación automáticamente desde los esquemas Zod mediante `@asteasolutions/zod-to-openapi` (requiere incorporar una dependencia nueva justificada según `AGENTS.md`).
