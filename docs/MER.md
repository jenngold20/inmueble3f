# Modelo Entidad-Relación (MER) y Esquema Físico

**Motor:** PostgreSQL 16 (sin PostGIS ni extensiones espaciales)  
**ORM:** Sequelize 6  
**Fuente de verdad en código:** [`backend/src/models/`](../backend/src/models/index.ts) (`Inmueble.model.ts`, `Aviso.model.ts`, `Foto.model.ts`, `CorridaScraper.model.ts`).  
**Reglas de dominio complementarias:** [DOMINIOS_Y_DATOS.md](./DOMINIOS_Y_DATOS.md)

---

## 1. Diagrama Entidad-Relación

```mermaid
erDiagram
    inmuebles ||--o{ avisos : "tiene"
    avisos ||--o{ fotos : "tiene"
    corridas_scraper }o..o{ avisos : "misma fuente (logica, sin FK)"

    inmuebles {
        uuid id PK "UUID v4"
        varchar direccion "255, NOT NULL"
        varchar direccionNormalizada "255, nullable"
        varchar localidad "100, NOT NULL"
        double lat "NOT NULL"
        double lng "NOT NULL"
        double superficieTotalM2 "nullable"
        double superficieCubiertaM2 "nullable"
        enum tipo "local|galpon|oficina|terreno, NOT NULL"
        enum zonaCodigo "C1..RC3, nullable"
        enum macrozona "DESARROLLO_PRIORITARIO|PROMOCION_HABITAT|PROTECCION_PATRIMONIAL, nullable"
        varchar partidaArba "32, nullable (CARD-GEO-09)"
        varchar nomenclaturaCatastral "64, nullable (CCA 42 chars)"
        varchar subzona "120, nullable"
        varchar usosSuelo "60, nullable"
        boolean corredorC2 "nullable"
        double fos "nullable"
        double fot "nullable"
        double alturaMax "nullable"
        double superficieParcelaM2 "nullable"
        timestamptz createdAt "NOT NULL"
        timestamptz updatedAt "NOT NULL"
    }

    avisos {
        uuid id PK "UUID v4"
        uuid inmuebleId FK "NOT NULL, CASCADE delete/update"
        varchar idExterno "255, UK junto a fuente, NOT NULL"
        enum fuente "argenprop|zonaprop|properati|manual_municipal|planilla_externa|baja_comercial, NOT NULL"
        text url "NOT NULL"
        varchar titulo "500, NOT NULL"
        text descripcion "nullable"
        double precio "nullable"
        enum moneda "USD|ARS, default USD, NOT NULL"
        enum operacion "venta|alquiler, NOT NULL"
        varchar anunciante "255, nullable"
        varchar comercializadora "255, nullable"
        varchar contactoTelefono "100, nullable"
        timestamptz fechaVistoPrimeraVez "default NOW, NOT NULL"
        timestamptz fechaVistoUltimaVez "default NOW, NOT NULL"
        enum estado "activo|baja|pausado, default activo, NOT NULL"
        timestamptz createdAt "NOT NULL"
        timestamptz updatedAt "NOT NULL"
    }

    fotos {
        uuid id PK "UUID v4"
        uuid avisoId FK "NOT NULL, CASCADE delete/update"
        text url "NOT NULL"
        int orden "default 0, NOT NULL"
        timestamptz createdAt "NOT NULL"
        timestamptz updatedAt "NOT NULL"
    }

    corridas_scraper {
        uuid id PK "UUID v4"
        enum fuente "argenprop|zonaprop|properati|manual_municipal|planilla_externa|baja_comercial, NOT NULL"
        timestamptz fechaInicio "default NOW, NOT NULL"
        timestamptz fechaFin "nullable"
        enum estado "OK|FALLO|EN_PROCESO, default EN_PROCESO, NOT NULL"
        int totalLeidos "default 0, NOT NULL"
        int nuevos "default 0, NOT NULL"
        int actualizados "default 0, NOT NULL"
        int fallidos "default 0, NOT NULL"
        text mensajeError "JSON serializado MensajeErrorIngestaSchema, nullable"
        timestamptz createdAt "NOT NULL"
        timestamptz updatedAt "NOT NULL"
    }
```

---

## 2. Índices definidos en Sequelize

| Tabla | Nombre del índice | Columnas | Tipo |
| :--- | :--- | :--- | :--- |
| `inmuebles` | `idx_inmuebles_coordenadas` | `(lat, lng)` | B-Tree |
| `inmuebles` | `idx_inmuebles_tipo` | `(tipo)` | B-Tree |
| `inmuebles` | `idx_inmuebles_localidad` | `(localidad)` | B-Tree |
| `inmuebles` | `idx_inmuebles_zona_codigo` | `(zonaCodigo)` | B-Tree |
| `inmuebles` | `idx_inmuebles_partida_arba` | `(partidaArba)` | B-Tree |
| `avisos` | `idx_avisos_inmueble_id` | `(inmuebleId)` | B-Tree |
| `avisos` | `idx_avisos_fuente_id_externo_unique` | `(fuente, idExterno)` | **UNIQUE** |
| `avisos` | `idx_avisos_estado` | `(estado)` | B-Tree |
| `avisos` | `idx_avisos_operacion` | `(operacion)` | B-Tree |
| `avisos` | `idx_avisos_fecha_visto` | `(fechaVistoUltimaVez)` | B-Tree |
| `fotos` | `idx_fotos_aviso_id` | `(avisoId)` | B-Tree |
| `fotos` | `idx_fotos_aviso_orden` | `(avisoId, orden)` | B-Tree |
| `corridas_scraper` | `idx_corridas_fuente_fecha` | `(fuente, fechaInicio)` | B-Tree |
| `corridas_scraper` | `idx_corridas_estado` | `(estado)` | B-Tree |

---

## 3. Enums del modelo físico (`shared/` + Sequelize)

| Enum | Valores |
| :--- | :--- |
| `TipoInmueble` | `local`, `galpon`, `oficina`, `terreno` |
| `ZonaCodigo` | `C1`, `C2`, `C3`, `R1a`, `R1b`, `R2a`, `R2b`, `RMI1`, `RMI2`, `RMI3`, `RC1`, `RC2`, `RC3` |
| `Macrozona` | `DESARROLLO_PRIORITARIO`, `PROMOCION_HABITAT`, `PROTECCION_PATRIMONIAL` |
| `FuenteDatos` | `argenprop`, `zonaprop`, `properati`, `manual_municipal`, `planilla_externa`, `baja_comercial` |
| `Moneda` | `USD`, `ARS` |
| `TipoOperacion` | `venta`, `alquiler` |
| `EstadoAviso` | `activo`, `baja`, `pausado` |
| `EstadoCorrida` | `OK`, `FALLO`, `EN_PROCESO` |

---

## 4. Notas e invariantes de diseño

- **Integridad referencial:** tanto `avisos.inmuebleId -> inmuebles.id` como `fotos.avisoId -> avisos.id` usan `ON DELETE CASCADE` y `ON UPDATE CASCADE`.
- **Unicidad de avisos:** `idx_avisos_fuente_id_externo_unique` garantiza idempotencia por publicación; al reingestar el mismo `(fuente, idExterno)`, `persistencia-aviso.service.ts` actualiza sus datos y lo reactiva (`estado = 'activo'`).
- **Relación lógica con `corridas_scraper`:** no existe FK hacia `avisos` ni `inmuebles`; la auditoría y el semáforo de salud (`GET /api/scrapers/status`) vinculan las corridas por el campo `fuente`.
- **Campos derivados (sin denormalización):** `inmuebles` no persiste `ultimoVisto` ni `estado`; ambos se derivan del historial de sus `avisos` (`MAX(avisos.fechaVistoUltimaVez)` y vigencia de avisos asociados).
- **Columnas catastrales opcionales (`CARD-GEO-09`):** `partidaArba`, `nomenclaturaCatastral`, `subzona`, `usosSuelo`, `corredorC2`, `fos`, `fot`, `alturaMax` y `superficieParcelaM2` son `allowNull: true` para no bloquear altas cuando el Geoportal externo no responde o el enriquecimiento está desactivado.
- **Contenido de `corridas_scraper.mensajeError`:** almacena un JSON serializado con estructura `MensajeErrorIngestaSchema` (`{ fallidos: FalloIngesta[], error?: string, truncado?: boolean }`), recortado por software a 8.000 caracteres cuando el lote acumula demasiados fallos.
