# Plan de Implementación: Catálogo Oficial de Localidades 3F y Optimización de Sincronización en URL
## Tarjetas: [CARD-UI-09] (Localidades 3F) & [CARD-MAP-13] (Fixes Deep Linking) | Sprint 1
### Responsable: Leonardo Murano (@leonardomurano)

---

### 1. Contexto y Justificación

Durante la revisión del PR #20 (`feat/sync-filtros-url`) y el avance del Sprint 1 se identificaron dos necesidades prioritarias para el Frontend:

1. **Catálogo Oficial de Localidades (`CARD-UI-09`):**
   Hasta ahora, el selector de localidades en `FiltersPanel.tsx` dependía únicamente de las localidades presentes en el dataset cargado (en el mock inicial solo había 3: Caseros, Ciudadela y Loma Hermosa). Esto impedía a los asesores o funcionarios filtrar por localidades oficiales que aún no tuvieran ofertas activas registradas, y acoplaba la UI al estado del mock.
   Se requería centralizar las **15 localidades oficiales del Partido de Tres de Febrero** en una constante reutilizable, sin valores "hardcodeados", identificando a Caseros como cabecera y permitiendo búsqueda instantánea en el selector.

2. **Debounce y Resiliencia en Sincronización de URL (`CARD-MAP-13`):**
   - **Throttling en History API:** En el PR #20, cada pulsación de tecla en inputs numéricos de precio o superficie ejecutaba `window.history.replaceState` de forma síncrona. Escribir un número como `150000` ejecutaba 6 llamadas seguidas en milisegundos, disparando límites de tasa en navegadores WebKit/Safari (`SecurityError`) y saturando el hilo de ejecución. Se requería aplicar un **debounce** que espere a que el usuario termine de tipear.
   - **Pérdida destructiva de ID ante caídas de red:** Si un enlace compartido con `?inmueble=<UUID>` experimentaba un fallo temporal de conexión al montar, el efecto de `App.tsx` limpiaba el ID del estado y de la URL, perdiendo la referencia si el usuario luego intentaba reintentar la carga.
   - **Navegación histórica (`popstate`):** Se requería sincronizar el estado reactivo ante los botones "Atrás" y "Adelante" del navegador.

---

### 2. Catálogo Oficial de Localidades de Tres de Febrero

Definido en `frontend/src/constants/localidades.ts`:

| # | Localidad | Etiqueta UI | Cabecera |
| :-: | :--- | :--- | :-: |
| 1 | **Caseros** | Caseros (cabecera) | ✅ Sí |
| 2 | **Churruca** | Churruca | No |
| 3 | **Ciudad Jardín Lomas del Palomar** | Ciudad Jardín Lomas del Palomar | No |
| 4 | **Ciudadela** | Ciudadela | No |
| 5 | **El Libertador** | El Libertador | No |
| 6 | **José Ingenieros** | José Ingenieros | No |
| 7 | **Loma Hermosa** | Loma Hermosa | No |
| 8 | **Martín Coronado** | Martín Coronado | No |
| 9 | **Once de Septiembre** | Once de Septiembre | No |
| 10 | **Pablo Podestá** | Pablo Podestá | No |
| 11 | **Remedios de Escalada de San Martín** | Remedios de Escalada de San Martín | No |
| 12 | **Sáenz Peña** | Sáenz Peña | No |
| 13 | **Santos Lugares** | Santos Lugares | No |
| 14 | **Villa Bosch** | Villa Bosch | No |
| 15 | **Villa Raffo** | Villa Raffo | No |

---

### 3. Archivos Creados y Modificados

```
frontend/src/
├── constants/
│   └── localidades.ts          # NUEVO: Catálogo oficial LOCALIDADES_3F, helpers de normalización y etiquetas
├── hooks/
│   ├── useFiltrosUrl.ts        # MODIFICAR: Debounce de 300ms al tipear y actualización inmediata en cambio de inmueble
│   └── useInmueblesFiltrados.ts# MODIFICAR: Unión determinista de localidades oficiales + datos del catálogo
├── components/
│   └── FiltersPanel.tsx        # MODIFICAR: Integración con Select accesible, buscador interno y etiquetas con cabecera
├── App.tsx                     # MODIFICAR: Listener de popstate y guarda anti-pérdida de selección ante error de red
└── scripts/
    └── test-filtros.ts         # MODIFICAR: Casos 20 al 24 validando catálogo, búsqueda O(1), roundtrip y robustez
```

---

### 4. Detalles de Implementación Técnica

#### 4.1 Debounce inteligente en `FiltersPanel.tsx` y `useFiltrosUrl.ts`
- **En `FiltersPanel.tsx`:** Los inputs numéricos de superficie y precio actualizan el borrador local (`setBorradores`) de forma instantánea sin lag visual, pero cancelan y retrasan la propagación de `onActualizarFiltros` con un debounce de 450 ms. De este modo, mientras el usuario tipea (ej. `150000`), no se disparan re-filtrados intermedios ni se satura la History API en cada dígito. Si el usuario borra el campo a vacío, se limpia inmediatamente sin espera.
- **En `useFiltrosUrl.ts`:** Se sincroniza la URL con `replaceState`. Cambios discretos (abrir o cerrar una ficha de inmueble vía clic) se reflejan inmediatamente en la URL, mientras que los cambios continuos respetan el debounce.

#### 4.2 Soporte de formatos de URL (comas y claves repetidas)
En `leerEstadoURL`, se combinan tanto las claves separadas por comas (`?tipo=galpon,local`) como las claves repetidas en formato query array tradicional (`?tipo=galpon&tipo=local`). Para campos de lista múltiple (`tipo`, `zona`), se agrupan todos los valores sin pérdida; para campos escalares (`operacion`, `moneda`), gana el último valor.

#### 4.2 Sincronización con `popstate` en `App.tsx`
Se suscribe un evento `popstate` al montar `App.tsx` para que si el usuario navega con los botones de historial del navegador, el estado interno de React lea `leerEstadoURL(window.location.search)` y actualice la vista sin recargar la página.

#### 4.3 Protección de Selección en `App.tsx`
Se añadió la condición `!errorInmuebles` en el hook de deselección automática, de modo que si el listado falla por corte de red, el ID del inmueble no se elimine de la URL ni del estado mientras el usuario tiene disponible el botón de reintento.

#### 4.4 Integración en `FiltersPanel.tsx` y `Select.tsx`
El selector de localidades consume `LOCALIDADES_3F` ordenadas alfabéticamente en español (`es-AR`), activando `searchable={true}` en el componente `Select.tsx` para filtrado en tiempo real con teclado y mouse.

---

### 5. Suite de Pruebas Automatizadas

Se agregaron los tests 20 al 24 en `frontend/src/scripts/test-filtros.ts`:
- **TEST 20:** Validación estricta de las 15 localidades de Tres de Febrero y flag de cabecera en Caseros.
- **TEST 21:** Búsqueda O(1) tolerante a mayúsculas y diacríticos (`saenz pena` -> `Sáenz Peña`).
- **TEST 22:** Generación de etiquetas descriptivas (`Caseros (cabecera)`).
- **TEST 23:** Filtrado por localidad oficial sin inmuebles activos (retorna array vacío sin romper el pipeline).
- **TEST 24:** Roundtrip completo de URL con localidades compuestas y acentuadas (`Ciudad Jardín Lomas del Palomar`).

**Resultado:** 24/24 tests pasando exitosamente y build de producción en verde (`✓ built in 2.18s`).

---

### 6. Criterios de Aceptación (DoD) Verificados

- [x] Las 15 localidades de Tres de Febrero están en una constante reutilizable y tipada.
- [x] No hay valores hardcodeados en los componentes.
- [x] Caseros figura como cabecera municipal en la etiqueta del selector.
- [x] El tipeo en filtros de precio/m² no satura `history.replaceState` (debounce de 300ms aplicado).
- [x] La navegación con flechas de historial (Atrás/Adelante) actualiza la aplicación vía `popstate`.
- [x] Errores transitorios de red no limpian la URL de un inmueble compartido.
- [x] `npm test` (24/24) y `npm run build` en verde sin errores ni advertencias.
