# Plan de Implementación: Documentación Técnica (Arquitectura, MER y APIs)

**Tarjeta:** CARD-DOC-01 | **Estimación:** 1 SP | **Rama:** `docs-mer-arquitectura-apis`  
**Responsable:** Leonardo Murano | **Etiquetas:** Documentación · Arquitectura

---

## 1. Contexto y Objetivos

Consolidar la documentación técnica viva del sistema bajo un enfoque **docs-as-code**, cubriendo tres entregables directamente alineados al código actual de `backend/`, `frontend/`, `scraper/` y `shared/`:
1. **Arquitectura técnica** (`docs/ARCHITECTURE.md`): vista de contenedores, capas del backend y diagramas de secuencia reales de ingesta y consulta catastral.
2. **Modelo Entidad-Relación (MER)** (`docs/MER.md`): esquema físico de Sequelize (`inmuebles`, `avisos`, `fotos`, `corridas_scraper`), índices, enums e invariantes de diseño.
3. **Contrato de APIs** (`docs/api/openapi.yaml` + `docs/api/README.md`): especificación OpenAPI 3.1 de las rutas implementadas en Express y guía de visualización/validación.

---

## 2. Decisiones de Arquitectura

- **D1 — Diagramas en Mermaid (`ARCHITECTURE.md`):** uso de `flowchart` y `sequenceDiagram` nativos en Markdown para renderizado directo en GitHub y revisión legible en diffs de PR.
- **D2 — MER físico con `erDiagram` (`MER.md`):** tipos simples sin paréntesis (`uuid`, `varchar`, `text`, `double`, `int`, `boolean`, `enum`, `timestamptz`) con longitudes y valores documentados en comentarios, reflejando exactamente los modelos de `backend/src/models/`.
- **D3 — OpenAPI 3.1 YAML manual (`docs/api/openapi.yaml`):** estándar abierto sin agregar dependencias nuevas al `package.json` (`AGENTS.md` §5.2). Documenta explícitamente el desvío de `/api/health` y la deuda pendiente de `GET /api/inmuebles`. La generación automática desde Zod queda diferida al backlog.
- **D4 — Regla de mantenimiento continuo:** actualización explícita en `docs/CONTRIBUTING.md`, `AGENTS.md` y registro de `[ADR-009]` en `docs/DECISIONES.md`.

---

## 3. Archivos Creados y Modificados

- `docs/ARCHITECTURE.md` — Sección 0 nueva con diagramas Mermaid (contenedores, capas y dos secuencias).
- `docs/MER.md` — MER completo en Mermaid + tablas de índices, enums y notas físicas.
- `docs/DOMINIOS_Y_DATOS.md` — Enlace al modelo físico en `MER.md`.
- `docs/api/openapi.yaml` — Especificación OpenAPI 3.1.0 de los 5 endpoints del backend.
- `docs/api/README.md` — Tabla resumen, convenciones, desvío de `/health` y comandos de lint/preview.
- `docs/CONTRIBUTING.md` — Ítem 5 en checklist de PR y sección de documentación viva.
- `AGENTS.md` — Corrección de rutas reales de docs y recordatorio de actualización de `openapi.yaml` / `MER.md`.
- `docs/DECISIONES.md` — Registro `[ADR-009]`.
- `docs/planes/sprint-2/04-documentacion-as-code.md` — Plan formal de la tarjeta.

---

## 4. Verificación

1. Lint OpenAPI 3.1 con `npx --yes @redocly/cli@latest lint docs/api/openapi.yaml` (`0` errores).
2. Cruce completo de rutas definidas en `backend/src/routes/*.ts` contra `paths:` en `docs/api/openapi.yaml`.
3. Validación de sintaxis Mermaid en `docs/ARCHITECTURE.md` y `docs/MER.md` mediante `mermaid-cli` (o inspección manual si falta Chromium en el entorno).
4. `git status` limpio respecto a código fuente y `package.json` (solo cambios en `docs/` y `AGENTS.md`).

---

## 5. Definición de Terminado (DoD)

- [x] Arquitectura con diagramas de contenedores, capas y flujos reales de ingesta y catastro.
- [x] MER alineado 1:1 con los modelos, índices y enums de Sequelize.
- [x] Especificación `openapi.yaml` validada sin errores para las 5 rutas actuales y respuestas de error estándar.
- [x] Reglas de mantenimiento registradas en `CONTRIBUTING.md`, `AGENTS.md` y `ADR-009`.
