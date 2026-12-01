# Plan de Implementación: Persistencia Relacional Inmueble–Aviso (1 a N)

**Tarjeta:** CARD-ING-03B | **Estimación:** 2 SP | **Rama:** `feat/ing-03b-persistencia-relacional`
**Responsable:** Luis M (@luism100) | **Etiqueta:** Backend · **Historia:** HU-ING-03
**URL:** https://trello.com/c/ye1iV6qs

---

## 0. Verificación de Dependencias (pre-flight)

| Dependencia | Artefacto verificado | Estado |
| --- | --- | --- |
| CARD-BD-01 | `backend/src/models/{Inmueble,Aviso}.model.ts` + `models/index.ts` con `hasMany`/`belongsTo` | ✅ Presente |
| CARD-ING-03A | `backend/src/services/deduplicacion.service.ts` (`buscarInmuebleCoincidenteEnBD`) | ✅ Presente (se reutiliza) |
| CARD-ING-01B | `backend/src/services/ingesta.service.ts` (transacción por aviso) | ✅ Presente (se extrae a servicio propio) |
| CARD-PERF-01 | Bounding box + `buscarInmuebleCoincidenteEnBD` | ✅ Presente |

> Nota de rama: se creó desde `dev`, que es la rama de integración actual del equipo. `CONTRIBUTING.md` indica `main`; la discrepancia se verifica con el equipo al abrir el PR.

---

## 1. Contexto y Justificación

La relación 1 a N (`Inmueble.hasMany(Aviso)`) y la transacción por aviso ya existían en `ingesta.service.ts`. Faltaba cerrar la card de verdad:

1. Exponer `guardarAvisoDeduplicado(avisoData, contexto)` como método transaccional nombrado y testeable.
2. Demostrar el caso **cross-source** (Argenprop + Zonaprop sobre la misma parcela).
3. Probar el **rollback** cuando falla la creación del `Aviso` después de crear el `Inmueble`.
4. Cerrar la **carrera concurrente** que CARD-ING-01B delegó explícitamente a esta tarjeta.
5. Cubrir la **reactivación** de un aviso previamente en `baja`.

Sin dependencias nuevas ni cambios de esquema.

---

## 2. Decisiones de Arquitectura

### D1 — `fechaVistoUltimaVez` y `estado` viven en `Aviso`

La card dice “actualiza `fechaVistoUltimaVez` y `estado`” al coincidir. Esos campos están en `Aviso`, no en `Inmueble` (consistente con `DOMINIOS_Y_DATOS.md` y el modelo). Por eso:

- Al crear: `fechaVistoPrimeraVez = fechaVistoUltimaVez = fechaCorrida`, `estado = 'activo'`.
- Al reingestar el mismo `(fuente, idExterno)`: se refresca `fechaVistoUltimaVez`, se preserva `fechaVistoPrimeraVez` y se reactiva `estado = 'activo'`.
- El “último visto” del inmueble, si hiciera falta en UI, se deriva con `MAX(avisos.fechaVistoUltimaVez)` sin denormalizar.

### D2 — Transacción SERIALIZABLE + reintento acotado

La transacción de persistencia usa `Transaction.ISOLATION_LEVELS.SERIALIZABLE` y se reintenta hasta 3 veces ante `40001` (serialization_failure) y `40P01` (deadlock_detected). El reintento vuelve a leer el aviso y a reevaluar candidatos; nunca reutiliza una transacción abortada. `ConnectionError` no se reintenta.

### D3 — Nuevo servicio de persistencia

`persistencia-aviso.service.ts` concentra la transacción, la resolución del inmueble y el upsert. `deduplicacion.service.ts` queda como lógica espacial pura + consulta de candidatos. `ingesta.service.ts` queda como orquestador de lote, normalización y métricas.

### D4 — Reasignación de avisos fuera de alcance

Solo se implementa alta/vinculación y upsert por `(fuente, idExterno)`. Mover un aviso ya persistido a otro inmueble es una operación futura con reglas propias.

### D5 — Advisory lock de parcela (Plan B)

El test de concurrencia demostró que SERIALIZABLE + reintento con backoff corto no absorbe todas las carreras de read-then-insert: bajo contención, una transacción agotaba los 3 reintentos y quedaba `fallido` (el plan lo anticipaba en “Riesgos”).

Se añadió un **advisory lock transaccional** (`pg_advisory_xact_lock`) por celda geográfica de ~111 m (`tipo + localidad normalizada + celda`), adquirido **antes de cualquier lectura** dentro de la transacción. Esto serializa la resolución del Inmueble entre avisos de la misma parcela y garantiza que la snapshot SERIALIZABLE se establezca recién después del commit del titular anterior. El reintento sigue activo como red de seguridad ante el caso límite de celdas adyacentes.

**Clave técnica:** el candado debe tomarse *antes* del primer `findOne`. Si se tomara después, la snapshot quedaría vieja y `buscarInmuebleCoincidenteEnBD` no vería el Inmueble recién creado, reproduciendo la carrera.

---

## 3. Archivos Creados y Modificados

```
backend/src/
├── services/persistencia-aviso.service.ts  # NUEVO: guardarAvisoDeduplicado + tx + candado
├── utils/ingesta-errors.ts                 # NUEVO: helpers de error compartidos
├── services/ingesta.service.ts             # MODIFICADO: delega persistencia al nuevo servicio
├── types/ingesta.types.ts                  # MODIFICADO: exporta AvisoValidado
└── scripts/test-ingesta.ts                 # MODIFICADO: +4 escenarios (20/20)
docs/planes/sprint-1/14-plan-persistencia-relacional-inmueble-aviso.md  # NUEVO
```

Sin cambios: `Inmueble.model.ts`, `Aviso.model.ts`, `models/index.ts`, `package.json`, `controllers/ingesta.controller.ts`, `deduplicacion.service.ts`.

Sin dependencias nuevas: todo se resuelve con Sequelize, Zod y Node.

---

## 4. Contrato del Método

```ts
// backend/src/services/persistencia-aviso.service.ts

export interface ContextoGuardadoAviso {
  indice: number;
  fechaCorrida: Date;
}

export async function guardarAvisoDeduplicado(
  avisoData: AvisoValidado,
  contexto: ContextoGuardadoAviso
): Promise<ResultadoAviso>;
```

`AvisoValidado` se movió a `types/ingesta.types.ts` para que el servicio y la suite lo compartan:

```ts
export type AvisoValidado = AvisoCrudo & { lat: number; lng: number };
```

`ResultadoAviso` conserva la forma actual (`nuevo` | `actualizado` | `fallido`) para no tocar métricas, controller ni contratos Zod.

### Helpers de error (`utils/ingesta-errors.ts`)

- `describirError(error): string`
- `crearFallo(indice, idExterno, motivo, detalle): ResultadoAvisoFallido`
- `clasificarError(error): MotivoFalloIngesta`
- `codigoPostgres(error): string | null` (narrowing seguro sobre `DatabaseError.original`, sin `any`)
- `esErrorSerializacion(error): boolean` (`40001` / `40P01`)

### Mapa de errores

| Situación | Resultado | Efecto |
| --- | --- | --- |
| Aviso ya existe | `actualizado` | Refresh de `fechaVistoUltimaVez`, `estado: 'activo'` |
| No existe y hay match | `nuevo` | Aviso vinculado al `Inmueble` existente |
| No existe y no hay match | `nuevo` | `Inmueble` + `Aviso` creados en la misma transacción |
| Carrera de unicidad | `actualizado` | Relectura en transacción nueva |
| `40001` / `40P01` | Reintento | Hasta 3 intentos; luego `ERROR_BD` |
| Otro `DatabaseError` | `fallido` | Rollback + `ERROR_BD` |
| `ConnectionError` | Propaga | Corrida `FALLO`, HTTP 503 |
| Error desconocido | `fallido` | Rollback + `ERROR_DESCONOCIDO` |

---

## 5. Testing y Verificación

`backend/src/scripts/test-ingesta.ts` corre contra PostgreSQL real con `sequelize.sync()` y limpieza por prefijo `test-ingesta-`.

Escenarios nuevos (CARD-ING-03B):

| # | Escenario | Resultado |
| --- | --- | --- |
| 14 | Cross-source Argenprop + Zonaprop | ✅ 1 Inmueble + 2 Avisos, ambos `activo` |
| 15 | Reactivación de aviso en `baja` | ✅ `actualizado`, `estado='activo'`, fechas correctas |
| 16 | Rollback al fallar `AvisoModel.create` | ✅ `fallido` (`ERROR_DESCONOCIDO`), sin Inmueble ni Aviso |
| 17 | Concurrencia de 5 avisos sobre la misma parcela | ✅ 5 `nuevo`, 1 único Inmueble |

**Resultado de la última ejecución: 20/20 escenarios OK** (16 previos + 4 nuevos). La invariante `totalLeidos === nuevos + actualizados + fallidos` y “cero avisos huérfanos” siguen verdes.

### Comandos

```bash
docker compose up -d
cd backend && npm run db:sync
cd backend && npm run ingesta:test   # 20/20
cd backend && npm run dedup:test     # 15/15, sin regresiones
cd backend && npm run build          # sin errores ni warnings de TS
```

---

## 6. Riesgos y Deuda Técnica

| Riesgo | Mitigación |
| --- | --- |
| SERIALIZABLE + backoff corto insuficiente bajo contención | Advisory lock por parcela (D5); reintento como red |
| Colisión de hash FNV-1a en el candado | Solo sobre-serializa (nunca es incorrecto) |
| Celdas adyacentes en el candado | El reintento re-lee candidatos y cierra el caso límite |
| Monkey-patch de `AvisoModel.create` queda activo | Restauración obligatoria en `finally` |

Deuda futura:

- Reasignación automática de avisos existentes a otro `Inmueble`.
- Campo denormalizado de “último visto” en `Inmueble`.
- Ingesta en batches de 25 avisos con una sola transacción (CARD-ING-06).
- Autenticación del endpoint de ingesta.
- Persistencia de fotos.

---

## 7. Definición de Terminado (DoD)

- [x] `guardarAvisoDeduplicado(avisoData, contexto)` transaccional, nombrado y testeable.
- [x] Relación 1 a N validada con el test cross-source (1 Inmueble + 2 Avisos).
- [x] Rollback verificado al fallar la creación del `Aviso`.
- [x] Concurrencia cerrada: 5 avisos → 1 Inmueble, sin `40001` residual.
- [x] Reactivación de aviso en `baja` cubierta.
- [x] `npm run ingesta:test` con 20/20 escenarios.
- [x] `npm run dedup:test` sin regresiones.
- [x] `npm run build` limpio.
- [x] Cero `any`, cero `@ts-ignore`, cero `console.log` de depuración.
- [x] Sin dependencias nuevas ni cambios de esquema.
- [x] AGENTS.md, ARCHITECTURE.md y DOMINIOS_Y_DATOS.md respetados.
