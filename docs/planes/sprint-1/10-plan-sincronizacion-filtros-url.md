# Plan de Implementación: Sincronización de Filtros y Selección en la URL (Deep Linking)
## Tarjeta: [CARD-MAP-13] | Estimación: 2 SP | Rama: feat/sync-filtros-url
### Responsable: Jennifer Goldfeld (@jennifergoldfeld)

---

### 1. Contexto y Justificación
La historia de **Ficha Detallada** (`CARD-MAP-12`) dejó fuera de alcance la sincronización del inmueble seleccionado con la URL, y el contrato de filtros (`CARD-MAP-10`) está preparado para una sincronización bidireccional con `URLSearchParams`.

Hoy, si un asesor filtra por "Galpón / Depósito, RMI, Venta, entre 1.000 y 2.000 m²" y abre una ficha, esa búsqueda vive solo en memoria: al recargar o al copiar la dirección del navegador, se pierde. Eso impide cumplir la historia de compartir búsquedas por WhatsApp o email.

Esta tarjeta hace que el estado del panel de filtros y el inmueble abierto se reflejen en `searchParams`, de modo que un enlace reproduzca exactamente la misma vista.

**Regla del proyecto:** `docs/ARCHITECTURE.md` (frontend) exige que todos los filtros del mapa se reflejen en los `searchParams` de la URL.

**Fuera de alcance:**
- Historial de navegación por cada cambio de filtro (se usa `replaceState`, ver sección 3).
- Guardar búsquedas por usuario o en base de datos.
- Cambios visuales del panel de filtros (`CARD-UI-09` cubre el selector de localidades).
- Acortar o firmar enlaces.

---

### 2. Archivos a Crear y Modificar

```
frontend/src/
├── utils/
│   └── filtros-url.ts          # NUEVO: serializar/parsear FiltrosInmuebles e id seleccionado con Zod
├── hooks/
│   └── useFiltrosUrl.ts        # NUEVO: lee la URL al montar y escribe con replaceState ante cambios
├── App.tsx                     # MODIFICAR: inicializa filtros y selección desde la URL y usa el hook
└── scripts/
    └── test-filtros.ts         # MODIFICAR: casos de serialización, parseo y URL inválida
```

Ninguna dependencia nueva: se usa `zod` (ya instalado) y `URLSearchParams` del navegador.

---

### 3. Diseño

**3.A Formato de la URL.** Claves cortas en español, sin espacios ni tildes:

| Clave | Campo de `FiltrosInmuebles` | Ejemplo |
| :--- | :--- | :--- |
| `tipo` | `tipos` (lista separada por coma) | `tipo=galpon,local` |
| `operacion` | `operacion` | `operacion=venta` |
| `localidad` | `localidad` | `localidad=Caseros` |
| `m2min` / `m2max` | `minM2` / `maxM2` | `m2min=1000&m2max=2000` |
| `precioMin` / `precioMax` | `minPrecio` / `maxPrecio` | `precioMin=50000` |
| `moneda` | `moneda` | `moneda=USD` |
| `zona` | `zonaGrupos` (lista separada por coma) | `zona=RMI` |
| `inmueble` | id del inmueble seleccionado | `inmueble=<uuid>` |

Un valor vacío o `null` no se escribe en la URL. Sin filtros ni selección, la URL queda limpia: `/`.

**3.B Lectura y validación (Zod).** Al cargar, se leen los parámetros y se validan con un esquema Zod (`FiltrosUrlSchema`) que transforma los strings a los tipos del dominio:
- Enums (`tipo`, `operacion`, `moneda`, `zona`) se validan contra los enums existentes (`TipoInmuebleEnum`, `TipoOperacionEnum`, `MonedaEnum`, `ZonaGrupoEnum`).
- Números: se aceptan solo valores finitos y no negativos. Se reutiliza `parsearNumeroFiltro` para no duplicar reglas de formato.
- Un parámetro inválido se descarta y se deja el valor por defecto. Nunca se rompe la carga de la página.
- `inmueble` se valida como texto no vacío; si no existe en el listado cargado, se descarta.

**3.C Escritura.** Cuando cambian los filtros o la selección, se reescribe la URL con `history.replaceState`. Se usa `replaceState` y no `pushState` para que el botón "atrás" no recorra cada tecla del panel de filtros.

**3.D Interacción con el estado actual.**
- `App.tsx` pasa de `useState(FILTROS_INICIALES)` a un estado inicializado con el resultado del parseo.
- La limpieza de la selección cuando un filtro oculta el inmueble abierto (`App.tsx`, `useEffect` existente) se mantiene. Como consecuencia, la URL también pierde `inmueble` en ese caso.
- `Limpiar filtros` borra solo las claves de filtros y conserva `inmueble` si sigue visible.

**3.E Casos borde.**
- `m2min > m2max` o `precioMin > precioMax`: se escribe igual en la URL. El panel ya muestra el error y el listado queda vacío, como hoy.
- Localidad que no existe en los datos: se acepta. El listado queda vacío con el mensaje existente.
- Tipo o zona desconocidos (por ejemplo `tipo=casa`): se descartan.
- URL con claves repetidas (`tipo=local&tipo=galpon`): se usa la última.
- Recargar la página con `inmueble` válido: la ficha se abre en el inmueble indicado. El foco no se mueve al abrirla desde la URL (no hay acción del usuario).

---

### 4. Pasos de Implementación
1. Crear `utils/filtros-url.ts` con el esquema Zod, las funciones `filtrosDesdeURL(search)`, `filtrosAURL(filtros, inmuebleId)` y tipos de salida.
2. Escribir los casos de prueba en `scripts/test-filtros.ts` antes de integrar: roundtrip (serializar y volver a parsear da el mismo estado), claves desconocidas, valores fuera de enum y números negativos.
3. Crear `hooks/useFiltrosUrl.ts` que expone el estado inicial leído de la URL y un efecto que escribe con `replaceState`.
4. Integrar en `App.tsx`: inicialización de `filtros` y `seleccionadoId`, y uso del hook.
5. Verificar en el navegador: copiar la URL con filtros y selección, abrirla en una pestaña nueva y comparar listado, panel y ficha.
6. Ejecutar `npm run build` y `npm test` en `frontend/`.

---

### 5. Pruebas
- **Automatizadas** (`npm test`): roundtrip de filtros y selección, parseo de URL inválida, y preservación de `inmueble` cuando el filtro lo oculta.
- **Manuales** (navegador, móvil 375 px y escritorio): aplicar filtros, copiar la URL, abrirla en incógnito y verificar que el resultado coincide. Probar con un `inmueble` que no existe en la URL.

---

### 6. Criterios de Aceptación (DoD)
- Cualquier combinación de filtros aplicada se refleja en la URL sin recargar la página.
- Abrir la URL en otra pestaña o navegador reproduce el mismo listado, el mismo panel y la misma ficha abierta.
- Una URL con parámetros inválidos no rompe la página y ignora solo esos parámetros.
- El botón "atrás" del navegador no recorre cada cambio del panel.
- `npm run build` y `npm test` pasan sin errores.
- No se agregaron dependencias ni se usa `any` (regla de `AGENTS.md`).
