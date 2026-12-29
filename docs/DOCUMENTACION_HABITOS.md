# Documentación funcional: módulo de Hábitos

## Objetivo
Este documento describe **cómo funciona hoy** la parte de hábitos, qué archivos participan en cada paso y qué partes están operativas.

## Qué está operativo ahora
- Navegación principal de hábitos con 3 pestañas: **Flash**, **Hábitos (listado)** y **Estadísticas**.
- Carga de hábitos desde Room y combinación con progreso diario.
- Marcado de progreso diario (toggle y suma).
- Selector de fecha compartido en Flash/Listado.
- Creación de hábito desde formulario (`CrearHabitoScreen`).
- Gestión de categorías de hábitos (alta, edición nombre/icono, borrado).

## Mapa rápido (proceso -> archivo)

### Entrada y navegación
- Orquestación general de app: `app/src/main/java/com/example/mistareasapp/MiApp.kt`
- Pantalla contenedora de hábitos (tabs): `app/src/main/java/com/example/mistareasapp/ui/screens/habits/PantallaHabitos.kt`

### Estado y lógica
- ViewModel principal: `app/src/main/java/com/example/mistareasapp/viewmodel/Habits/HabitosViewModel.kt`
  - Mantiene `vistaActual` (FLASH/LISTADO/ESTADISTICAS)
  - Mantiene `fechaSeleccionada`
  - Expone `habitosConProgreso`

### Persistencia (Room)
- DAO de hábitos: `app/src/main/java/com/example/mistareasapp/data/habits/HabitoDao.kt`
- Base de datos y migraciones: `app/src/main/java/com/example/mistareasapp/data/AppDatabase.kt`

### Pantallas de trabajo
- Flash: `app/src/main/java/com/example/mistareasapp/ui/screens/habits/PantallaHabitosFlash.kt`
- Listado: `app/src/main/java/com/example/mistareasapp/ui/screens/habits/PantallaHabitosListado.kt`
- Estadísticas: `app/src/main/java/com/example/mistareasapp/ui/screens/habits/PantallaHabitosEstadisticas.kt`
- Crear hábito: `app/src/main/java/com/example/mistareasapp/ui/screens/habits/PantallaCrearHabito.kt`
- Categorías: `app/src/main/java/com/example/mistareasapp/ui/screens/habits/PantallaGestionCategoriasHabitos.kt`

## Flujo funcional (paso a paso)

### 1) Abrir pestaña Hábitos
1. `MiApp.kt` navega a `Rutas.PantallaHabitos.ruta`.
2. `PantallaHabitos.kt` pinta tabs y decide qué subpantalla mostrar según `viewModel.vistaActual`.
3. `HabitosViewModel` ya tiene `habitosConProgreso` activo y la fecha actual seleccionada.

### 2) Ver hábitos del día (Flash)
1. `PantallaHabitosFlash.kt` observa `fechaSeleccionada` y `habitosConProgreso`.
2. Muestra `SelectorFechaConProgreso` (flechas día anterior/siguiente).
3. Para cada hábito, pinta estado y progreso del día.
4. Al pulsar acción:
   - Hábito simple: `toggleHabitoCompleto(...)`
   - Hábito cuantitativo: `incrementarProgreso(...)`
5. El ViewModel hace `upsertProgreso` en Room.
6. La UI se recompone automáticamente con el nuevo estado.

### 3) Ver listado semanal (pestaña Hábitos)
1. `PantallaHabitosListado.kt` usa el mismo flujo `habitosConProgreso`.
2. Muestra selector de fecha superior.
3. Pinta tarjetas por hábito con una vista semanal visual.
4. Sirve como vista de consulta más amplia (no solo flash diario).

### 4) Ver pestaña Estadísticas
1. `PantallaHabitosEstadisticas.kt` muestra una pantalla de métricas visuales.
2. Actualmente combina datos reales con valores de demostración para algunos bloques.
3. Se considera funcional para navegación/UX, pero no está cerrada al 100% como analítica final.

### 5) Crear un hábito
1. Desde UI se abre `CrearHabitoScreen` (`PantallaCrearHabito.kt`).
2. Usuario rellena nombre, descripción, frecuencia, objetivos, recordatorio, icono y color.
3. Al guardar:
   - Se crea objeto `Habito`
   - Se inserta con `viewModel.insertarHabito(...)`
4. Se vuelve a la pantalla anterior y el hábito aparece en los listados.

### 6) Gestionar categorías de hábitos
1. Abrir `PantallaGestionCategoriasHabitos.kt`.
2. Funciones disponibles:
   - Alta de categoría
   - Renombrado
   - Cambio de icono
   - Borrado
3. Todo persiste por `HabitosViewModel` -> `HabitoDao`.

## Qué hace cada capa (sin detalle técnico excesivo)
- **UI** (`ui/screens/habits/*`): pinta pantallas e invoca acciones.
- **ViewModel** (`HabitosViewModel.kt`): decide estado y reglas de negocio de progreso.
- **Room/DAO** (`HabitoDao.kt`): guarda y recupera hábitos/progreso/categorías.
- **DB/Migraciones** (`AppDatabase.kt`): asegura estructura y datos base.

## Estado real (resumen)

### Operativo
- Navegación entre tabs.
- Carga y render de hábitos desde BD.
- Progreso diario en Flash.
- Cambio de fecha y recálculo.
- Creación de hábitos.
- Gestión de categorías.

### Parcial / en evolución
- Estadísticas avanzadas (algunas secciones aún son orientativas).
- Vista semanal del listado: visualmente funcional, con margen para mejorar exactitud analítica.

## Datos iniciales y migración
- La BD de hábitos está integrada en versión `9`.
- `AppDatabase.kt` incluye migraciones de hábitos y carga de datos iniciales en escenarios de primera ejecución.

## Estado «en pausa» y pausas programadas (A-H2)
- Un hábito está en pausa hoy solo si hoy cae dentro de un periodo de pausa: desde la fecha de inicio incluida hasta la de fin (excluida), o sin fin si sigue abierta.
- Con inicio futuro el hábito sigue activo: se cuenta, se puntúa, sale en la Vista Hoy y avisa. En la lista y en «Cómo se calcula» figura «Pausa programada desde el [fecha]». Desde esa fecha pasa solo a «En pausa».
- El peso reducido (hasta 0 a los 180 días) se cuenta desde la fecha de inicio de la pausa, no desde que se creó.
- `habitos.pausado` es una copia del estado de los periodos; se pone al día al abrir la app, al cambiar de día y antes de revisar las alertas (`HabitoDao.ponerAlDiaPausas`, reglas en `ReglasHabitos.kt`). Sin cambios de esquema, SQL ni Worker.
- Reanudar con una fecha de fin futura mantiene la pausa hasta esa fecha.
- La PWA aplica la misma regla al recibir los datos (`conEstadoDePausa` en `web/src/lib/habitos/calculo.js`).

## Panel web (PWA, solo lectura, solo escritorio)
- Pestañas **Resumen**, **Hábitos** y **Por hábito**; «Hoy» y «Estadísticas» desaparecen y sus direcciones antiguas llevan a Resumen (`/habitos/:id` sigue llevando a Por hábito).
- Rango común: 30 días, 90 días, 12 meses (por defecto) y Todo (4, 13, 52 y todas las semanas completas).
- El % de cada hábito es el de siempre (periodos cerrados del rango); el «Cumplimiento global» es el ponderado de siempre y el de categoría, igual.
- Variación en puntos: media del tramo actual menos la del anterior (30 frente a 30 días, 90 frente a 90, 6 meses frente a 6, o mitad del histórico frente a la anterior). Sin un tramo, «—»; los pausados no entran.
- La variación de una categoría es la media simple de sus hábitos activos con los dos tramos. La franja y la variación global del Resumen son el % ponderado de siempre, calculado sobre cada tramo: con 30 y 90 días la franja coincide con el KPI; con 12 meses y Todo muestra además la cifra del rango. Suben / Bajan: ±5 puntos o más.
- Barras de las tarjetas: 30 días = 28 días (con actividad / sin / pausa); 90 días = 13 semanas; 12 meses = 12 meses; Todo = una por semana. Semana y mes en escala 50–100 %; sin datos o en pausa, rayado.
- Objetivos mensuales en 90 días y Todo: la barra es la proporción de días con actividad de la semana.
- Por hábito: periodos cumplidos, mejor, peor, días con actividad, pausas, gráfica, comparativa, mapa de calor (cada día toma el resultado de su semana o mes; sin actividad, gris) y objetivos y pausas.
- Mapa de calor de «Por hábito»: selector «Por día | Por semana» (o «Por mes»), «Por día» por defecto y recordado mientras dure la sesión. «Por semana» es el mapa de siempre. «Por día» (`celdaDia` en `lib/habitos/panel.js`): hecho, en parte (solo diarios), no hecho, sin actividad o no tocaba, y en pausa. La regla es la de `estadoDia`: en «X veces a la semana» y «X días al mes» un día sin hacer no es un fallo, sino «sin actividad»; en «Máximo X» por semana o mes se marca «con consumo» o «sin consumo», y «por encima del límite» si ese día solo ya lo supera. El recuento «N de M días hechos» solo sale en hábitos diarios, con los días cerrados que usa el %. Cada celda muestra fecha, estado y cantidad al pasar el ratón o con teclado (flechas).
- Detalle del cálculo («Cómo se calcula», panel modal; `Calculo.jsx` y `lib/habitos/detalleCalculo.js`). Global: tarjeta «Cumplimiento global» del Resumen (`porcentajeGeneral`, pesos con `pesoEnGeneral`). Categoría: tarjetas de categoría del Resumen y título de categoría en «Hábitos» (la misma función sobre los hábitos de la categoría). Hábito: cifra grande de «Por hábito» y botón «i» de las tarjetas de «Hábitos» (`porcentaje` y `mediaDePeriodos`). Respeta el rango común. Android usa siempre todo el historial: coincide con la PWA en «Todo».
- Sin periodos cerrados en el rango, el hábito no cuenta en promedios (global y categoría, ni numerador ni peso) y muestra «—»; si nadie tiene cifra, el promedio es «—». Implementado en `web/src/lib/habitos/calculo.js` (`cifraDelRango`, `porcentajeGeneral`). Android no tiene rangos: solo excluye al que aún no ha cerrado ningún periodo por fecha, y da 0 % (contando) al que tiene todos sus periodos en pausa; la PWA hace lo mismo con ese caso.
- «Detalle» en Por hábito (si el hábito tiene el dato): cumplimiento por tarea (varias tareas), valores diarios con el objetivo punteado y cantidades sumadas por semana (30 y 90 días) o por mes, con el total del rango. Mismos cálculos que antes (`porHabito.js`).
- «Máximo X al mes»: en las tarjetas, una barra por mes (2 a 30 días y todos en «Todo»; a 90 días y 12 meses, desde el mes en que empieza el rango, normalmente 4 y 13) con lo consumido frente al límite y rojo al superarlo, incluido el mes en curso; en Por hábito, «Mes a mes» y KPI de meses cerrados (dentro del límite, mejor y peor). El % no cambia.
- Cálculos en `web/src/lib/habitos/panel.js`.

## Riesgos/observaciones actuales
- Hay comentarios y logs de depuración en varios archivos que convendría limpiar al cerrar la versión.
- Conviene validar en dispositivo real la coherencia entre:
  - progreso diario,
  - vista semanal,
  - y estadísticas.

## Checklist funcional rápido
- [ ] Se abre pestaña Hábitos y cambian tabs sin error.
- [ ] En Flash, marcar/desmarcar actualiza el estado al instante.
- [ ] Cambiar fecha con flechas actualiza datos mostrados.
- [ ] Crear hábito nuevo lo añade al listado.
- [ ] CRUD de categorías funciona (alta/editar icono/borrar).

## Última actualización
2026-12-29
