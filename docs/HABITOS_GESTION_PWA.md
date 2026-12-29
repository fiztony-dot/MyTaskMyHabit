# Gestión de hábitos desde la PWA: análisis (H7)

Estado: **solo análisis**. No se ha cambiado código, SQL, Worker, Android ni PWA.

Fuera de alcance: marcar y desmarcar hábitos, registrar cantidades y crear o editar las tareas de un hábito.

**Decidido por el usuario (26 dic 2026):** se aceptan los cambios «pendientes» (cola de órdenes) y desde la PWA los hábitos **solo se archivan, no se borran**. Las secciones 1 a 8 conservan el análisis completo; las fases (9) ya reflejan estas decisiones.

**Fase 0 (H8) implementada en Android.** Las secciones 1 y 2 describen la app de antes de H8; el estado de cada defecto está en la sección 11.

Rutas abreviadas:

| Abreviatura | Ruta |
|---|---|
| `A/` | `app/src/main/java/com/example/mistareasapp/` |
| `HVM` | `A/viewmodel/Habits/HabitosViewModel.kt` |
| `DAO` | `A/data/habits/HabitoDao.kt` |
| `UI/` | `A/ui/screens/habits/` |
| `SINCRO/` | `A/data/habits/sincro/` |
| `MIG/` | `A/data/habits/migracion/` |

## Resumen y recomendación

Tres hechos del código condicionan todo el diseño:

1. **La reconciliación diaria deshace lo que otro escriba en la nube.** `reconciliar` (`SINCRO/EstadoSincro.kt`) compara la nube con Room. Lo que está en la nube y no en Room lo encola como borrado, y lo que difiere lo sube desde Room con la hora actual (`detectar`, mismo fichero). Si la PWA escribiera en las tablas, un hábito creado en ella se borraría y una edición se perdería, con la app que hoy está instalada.
2. **Guardar un hábito con un id que ya existe borra su histórico.** `insertarHabito` usa `OnConflictStrategy.REPLACE` (`DAO`) y `habitos_historial` tiene `ForeignKey.CASCADE` (`A/data/habits/HabitoHistorial.kt`). En SQLite, `REPLACE` borra la fila en conflicto y dispara la cascada.
3. **Las reglas de versiones viven en el móvil** (`HVM guardarVersionSiCambio`, `obtenerDesgloseHistorico`), y editar puede reinterpretar el pasado (sección 2).

**Recomendación:** la PWA no modifica las 7 tablas. Envía **órdenes** («crear hábito», «cambiar objetivo desde tal fecha», «pausar»…) a una cola nueva en el servidor. El móvil las aplica en Room con las mismas reglas que sus pantallas, y H3b sube el resultado como siempre. Room sigue siendo la única fuente de verdad.

| | A. Escribir filas en la nube y bajarlas | B. Cola de órdenes (recomendada) |
|---|---|---|
| Quién escribe las 7 tablas | Móvil y PWA | Solo el móvil |
| Reconciliación diaria | Hay que rehacerla | No cambia |
| Bucle de reenvío | Hay que evitarlo | No existe |
| Relojes distintos | Importan | No importan |
| Reglas de versiones | Duplicadas en JavaScript | Solo en Android |
| App antigua sin actualizar | Destruye cambios de la PWA | Las órdenes esperan |
| La PWA ve su cambio | Al instante | Cuando el móvil lo aplica |

El coste de B es la última fila: hasta que el móvil se conecta, la PWA solo puede mostrar el cambio como «pendiente». Las secciones 4 y 5 analizan las dos opciones.

---

## 1. Qué significa «gestionar» hoy en Android

No hay capa de repositorio: las pantallas llaman a `HabitosViewModel` y este al `DAO`.

### 1.1 Operaciones

| Operación | Dónde | Validaciones | Qué escribe | Efecto en histórico y cálculos |
|---|---|---|---|---|
| Crear hábito | `UI/PantallaCrearHabito.kt CrearHabitoScreen` → `HVM insertarHabito` → `DAO insertarHabitoConTareas` | Ver 1.3 | `habitos`; `habitos_tareas_especificas` si es por tareas. **Ninguna versión** | Se puede poner una fecha de inicio pasada: los periodos sin registros cuentan como incumplidos |
| Editar | `UI/PantallaEditarHabito.kt EditarHabitoScreen` → `HVM actualizarHabito` | Ver 1.3 | `habitos` (fila entera). Si es por tareas, borra todas las tareas y las inserta de nuevo con ids nuevos | Nombre, categoría, icono, dificultad y orden no tocan versiones. `dificultad` cambia el peso en el % general (`HVM datosCalculos`) |
| Cambiar objetivo | Misma pantalla; pide «fecha de vigencia» si `tieneDefinicionDistintaA` | Igual | `habitos` + una fila en `habitos_versiones` (`HVM guardarVersionSiCambio`) | Sección 2 |
| Pausar | `UI/PantallaHabitosListado.kt` (diálogo con fecha) → `HVM pausarHabito` | **Ninguna** sobre la fecha | `habitos` (`pausado=true`, `fechaInicioPausa`, `fechaFinPausa=null`) + fila en `habitos_pausas` | Los días del intervalo `[inicio, fin)` no cuentan (`HVM esFechaPausada`). `pausado` se activa ya, aunque la fecha sea futura |
| Reanudar | Listado y `UI/PantallaPausados.kt` → `HVM despausarHabito` | **Ninguna**: la fecha puede ser anterior al inicio de la pausa | `habitos` (`pausado=false`, `fechaFinPausa`) + `DAO cerrarPausaActiva` | Cierra el intervalo |
| Borrar un periodo de pausa | Listado, con confirmación → `HVM eliminarPausa` | — | Borra la fila de `habitos_pausas`; **no** toca `habitos.pausado` | Esos días vuelven a contar. Borrar la pausa abierta deja `pausado=true` sin intervalo |
| Archivar / desarchivar | `UI/PantallaPausados.kt`, `UI/PantallaHabitosArchivados.kt` → `HVM archivarHabito`, `desarchivarHabito` | Solo se ofrece a pausados; con confirmación | `habitos.archivado` | Sale de las vistas y del % general; conserva los datos. Al desarchivar queda pausado |
| Borrar hábito | `UI/PantallaMantenimientoHabitos.kt`, con confirmación → `HVM eliminarHabito` | — | Borra historial, historial de tareas, versiones, pausas y el hábito; las tareas caen por cascada | **Irreversible** en Room. No va en una transacción: un corte a medias deja un estado parcial |
| Ordenar hábitos | Mantenimiento → `HVM moverHabitoArriba/Abajo` | Dentro de la categoría | `habitos.orden` de toda la categoría (renumera 0..n) | Ninguno |
| Crear categoría | `UI/PantallaGestionCategoriasHabitos.kt` → `HVM insertarCategoriaHabito` | Nombre no vacío. No se comprueban duplicados | `habitos_categorias` (`icono="⭐"`, color gris y `orden=0` por defecto) | Ninguno |
| Renombrar / cambiar emoji | Misma pantalla → `HVM actualizarCategoriaHabito` | Nombre no vacío | `habitos_categorias` | Los hábitos ya creados **conservan** su icono y color copiados |
| Ordenar categorías | `HVM moverCategoriaArriba/Abajo` | — | Intercambia `orden` | Con dos `orden` iguales (todas las nuevas tienen 0) el intercambio no hace nada |
| Borrar categoría | Icono de papelera, **sin confirmación** → `HVM eliminarCategoriaHabito` → `DAO eliminarCategoria` | — | Borra solo la categoría | Los hábitos quedan con un `categoriaId` huérfano y se ven «Sin categoría» (`UI/PantallaMantenimientoHabitos.kt`) |

### 1.2 Campos de un hábito

Entidad `Habito` (`A/data/habits/Habito.kt`); formularios `UI/PantallaCrearHabito.kt` y `UI/PantallaEditarHabito.kt`.

| Campo | En el formulario | Valor inicial | Reglas |
|---|---|---|---|
| `nombre` | Sí | vacío | Obligatorio |
| `descripcion` | Sí | — | Opcional |
| `categoriaId` | Selector con «Sin categoría» | 0 | Sin clave foránea |
| `fechaInicio` | Selector de fecha, también al editar | hoy | Puede ser pasada |
| `frecuencia` | DIARIA / SEMANAL / MENSUAL | DIARIA | |
| `tipoObjetivo` | FRECUENCIA / CUANTITATIVO / LIMITE_MAXIMO | FRECUENCIA | Forzado a FRECUENCIA si es por tareas (el selector se desactiva) |
| `vecesPorDia` | «Repeticiones» (veces por periodo, pese al nombre) | 1 | Si es por tareas, vale el mínimo de tareas |
| `objetivoValor` | «Cantidad» (entero) | 1 | Solo CUANTITATIVO; si no, null |
| `unidad` | Texto | «unidades» | CUANTITATIVO y LIMITE_MAXIMO |
| `limiteMaximo` | Decimal | — | Solo LIMITE_MAXIMO, > 0 |
| `tramosLimite` | Filas desde / hasta / % (`SeccionLimiteMaximo`) | `tramosDefault` al escribir el límite | Solo LIMITE_MAXIMO. No se validan solapes ni orden |
| `ubeActivo` | Interruptor | no | Solo LIMITE_MAXIMO |
| `objetivoPorcentajeDias` | Interruptor y % | 60 | Solo SEMANAL o MENSUAL, FRECUENCIA, sin tareas; 1..100 |
| `diasSemana` | Selector de días | todos | Solo DIARIA con 1..6 días; texto ordenado «1,3,5» |
| `tipoMedicion` | BINARIO / PROPORCIONAL_CON_TOPE / SIN_TOPE | CON_TOPE | |
| `esCompuestoPorTareas` | Interruptor y lista | no | Al menos una tarea |
| `criterioCumplimientoTareas`, `minimoTareasCumplimiento` | TODAS / PARCIAL y mínimo | TODAS | Mínimo solo si PARCIAL |
| `dificultad` | Selector 1..5 | 3 | Peso en el % general |
| `alerta_activada`, `hora_alerta` | Interruptor y hora | no, 18:00 | Hora null si está apagada |
| `recordatoriosActivos`, `horaRecordatorio` | Interruptor y hora | no, 09:00 | No he encontrado código que los use para notificar (duda) |
| `objetivoRachaSemanas` | Sí | 4 | |
| `icono`, `colorHex` | **No se eligen** | de la categoría | Crear: icono de la categoría o «star». Editar: el de la categoría o el anterior |
| `orden` | No | 0 | Lo cambian las flechas |
| `activo` | No | true | Las alertas filtran por `activo=1` (`DAO obtenerHabitosConAlertaActiva`) |
| `pausado`, `fechaInicioPausa`, `fechaFinPausa` | No (diálogo de pausa) | — | |
| `archivado` | No | false | Solo desde pausados |
| `fechaModificacion` | No | null | Al guardar una edición se pone hoy |
| `puedeSuperar100` | No | false | Heredado |

### 1.3 Diferencias entre crear y editar

| Validación | Crear | Editar |
|---|---|---|
| Nombre, repeticiones > 0, cantidad > 0, límite > 0 | Sí | Sí |
| Unidad no vacía en CUANTITATIVO | Sí | **No** |
| Mínimo PARCIAL entre 1 y el número de tareas | Sí | **No** (se ajusta solo) |

La edición guarda hábito, versión y tareas en corrutinas separadas, sin transacción (`UI/PantallaEditarHabito.kt`; `HVM actualizarHabito`, `guardarVersionSiCambio`).

---

## 2. Reglas de las versiones de objetivo

### 2.1 Cuándo se crea una versión

`tieneDefinicionDistintaA` (`A/data/habits/HabitoVersion.kt`) compara: `frecuencia`, `tipoObjetivo`, `vecesPorDia`, `objetivoValor`, `esCompuestoPorTareas`, `minimoTareasCumplimiento`, `objetivoPorcentajeDias`, `tipoMedicion`, `diasSemana`, `limiteMaximo` y `tramosLimite`. **No** compara `unidad` ni `fechaInicio`.

Si algo difiere, la pantalla pregunta la fecha de vigencia (hoy por defecto) y `HVM guardarVersionSiCambio` inserta **una sola** fila con la definición **nueva** (`toVersion(fecha)`).

Orígenes de las versiones:

- La migración 15→16 (`A/data/AppDatabase.kt MIGRATION_15_16`) creó una versión en `fechaInicio` para cada hábito que existía entonces.
- El importador crea otra (`A/data/habits/HabitosImportacion.kt`).
- **Crear un hábito desde la app no crea ninguna** (`DAO insertarHabitoConTareas`), aunque el comentario de `HabitoVersion.kt` dice lo contrario.

### 2.2 Cómo se usan

`HVM obtenerDesgloseHistorico`:

- Cada periodo usa la última versión con `fechaInicio` ≤ su inicio (`versionPara`). El periodo semanal se busca por su **lunes**, aunque el hábito empiece a mitad de semana. El mensual, por su primer día dentro del hábito.
- Si ninguna es anterior, se usa **la más antigua**.
- Sin versiones, se usa el hábito actual.
- De la versión salen la cantidad, las veces, el límite y los tramos. `frecuencia`, `tipoObjetivo`, `tipoMedicion` y `diasSemana` se toman **del hábito actual**: cambiarlos reinterpreta todo el pasado aunque haya versiones.
- Un cambio con fecha a mitad de semana o de mes se aplica a partir del periodo siguiente.
- Los registros no se modifican nunca al editar. Cambia cómo se evalúan.

La PWA replica la selección en `web/src/lib/habitos/calculo.js versionPara`.

### 2.3 «Sin versión inicial»

Un hábito creado desde la app y **nunca editado** no tiene versiones. En su **primera** edición se guarda solo la definición nueva, con la fecha elegida. Como los periodos anteriores usan la versión más antigua, **el pasado pasa a medirse con el objetivo nuevo** y el anterior se pierde. La fecha de vigencia no protege el pasado en ese caso.

Esto es un defecto que la PWA no debe copiar. Propuesta: antes de la primera versión nueva, insertar una con la definición **anterior** en `fechaInicio` (pregunta 3).

### 2.4 Casos en los datos reales

Leídos del panel de la PWA el 26 dic 2026. Los nombres se han sustituido por letras.

| Hábito | Versiones guardadas | Qué muestra |
|---|---|---|
| A · cantidad semanal, inicio 1 dic 2025 | 15, 17 y 24 ene 2026: 150 min; 13 abr: 100; 4 may: 120; 20 jul: 150; 10 ago: 180 | **Sin versión inicial**: del 1 dic al 14 ene se aplica la de 150 |
| B · semanal, inicio 15 dic 2025 | 15 dic: 4 veces; 26 ene 2026: 100 min | Cambio de tipo. Como `tipoObjetivo` sale del hábito actual, las semanas anteriores se evalúan como cantidad, con objetivo `objetivoValor ?: vecesPorDia` (= 4) |
| C · mensual, inicio 1 ene 2025 | 1 ene 2025: 16 veces; 1 dic 2025 y 24 ene 2026: 60 % de los días | Cambio a porcentaje respetando el pasado |
| D · diario, inicio 1 dic 2025 | 1 dic: 4 veces; 8 dic: 1 vez | Cambio con versión inicial |
| E · dos diarios, uno activo y otro pausado | ninguna | Se usa el objetivo actual; la primera edición cambiaría el pasado |
| F · distancia semanal, inicio 2 feb 2026 | 2 feb: 4 km; 23 feb: 5; 9 mar: 6 | Progresión limpia |
| G · pasos semanales | 19 ene: 49.000; 24 ene: 49.000; 20 jul: 60.000; 14 dic: 49.000 | Dos versiones con el mismo valor visible: cambió otro campo comparado (cuál, no se deduce del panel) |

### 2.5 Varias versiones el mismo día

Cada edición inserta otra fila (id autogenerado), aunque la fecha coincida. El servidor tiene una sola por `(habito_id, fecha_inicio)` y gana el `id_local` mayor (`server/migrations/013_habitos.sql habitos_aplicar_cambios`; `MIG/MapeoHabitos.kt preparar`). En Room, `obtenerVersiones` ordena solo por fecha (`DAO`): ante un empate, cuál se aplica **no está garantizado** (duda).

### 2.6 Hábitos por tareas

`vecesPorDia` recibe el mínimo de tareas y `tipoObjetivo` es FRECUENCIA (`UI/PantallaCrearHabito.kt`, `UI/PantallaEditarHabito.kt`). La versión guarda `esCompuestoPorTareas` y `minimoTareasCumplimiento`, pero **no la lista de tareas**. Cada edición borra y recrea las tareas con ids nuevos, y el historial antiguo apunta a ids que ya no existen (`HVM eliminarTareaHabito`, `insertarTareaHabito`).

Consecuencia para la PWA: no puede crear hábitos por tareas (exige crear tareas, fuera de alcance) y, al editar uno, no debe tocar sus tareas ni su criterio. No he comprobado si hoy hay alguno en los datos.

---

## 3. Identificadores

### 3.1 Hoy

Las 7 entidades usan `INTEGER PRIMARY KEY AUTOINCREMENT` (`A/data/AppDatabase.kt`, `AppDatabase_Impl` generado): enteros `Long` crecientes desde 1 que no se reutilizan. El servidor los copia, con clave `(usuario_id, id)` (`013_habitos.sql`). El Worker exige entero seguro ≥ 0 (`task-worker/src/habitos.js`, `id`).

Si la PWA creara un hábito con «el siguiente número», chocaría con el que el móvil cree sin red. En la nube ganaría uno sobre otro, y al bajarlo con `REPLACE` se perdería el histórico del otro (hecho 2 del resumen).

Límite práctico: las alertas usan `habito.id.toInt()` como id de notificación (`A/core/notifications/habits/HabitoAlertaWorker.kt mostrarNotificacion`), así que los ids deben caber en 32 bits.

### 3.2 Opciones

| Opción | Cómo | A favor | En contra |
|---|---|---|---|
| 1a. Rango alto reservado (p. ej. ≥ 1.000.000.000) | La PWA elige en ese rango | Sin migración | **No sirve**: al insertar ese id, `AUTOINCREMENT` sube su contador y los siguientes hábitos del móvil caen dentro del rango de la PWA |
| 1b. Rango **negativo** para la PWA | Aleatorio en `[-2.147.483.647, -2]` | Sin migración de Room; un id negativo no mueve el contador; reintentar es inocuo | El Worker rechaza negativos; `A/MainActivity.kt recibirAlertaHabito` descarta `id < 0` (pasar a `!= -1`). Probar el comportamiento del contador antes de fiarse |
| 2. El móvil asigna el id | La PWA manda un id temporal; el móvil devuelve el real | Ids homogéneos | Hay que recordar qué órdenes se aplicaron para no crear dos veces: columna o tabla nueva y migración de Room (33→34). Traducir ids en órdenes encadenadas |
| 3. UUID | Columna `uuid` en las 7 tablas | Sin colisiones para siempre | Migración de Room y SQL sobre unas 6.300 filas, claves y mapeo nuevos, copias antiguas incompatibles. El mayor riesgo para el histórico |

**Recomendación: 1b**, con la cola de órdenes. La orden lleva el id negativo; el móvil mira si ya existe y, si no, inserta con `ABORT`, **nunca con `REPLACE`**. Riesgos: colisión entre dos ids aleatorios (despreciable, y con `ABORT` falla sin daño) y algún sitio que suponga ids positivos (buscar antes de la fase 2).

---

## 4. Cómo se entera el móvil («bajada»)

### 4.1 Qué hay hoy

Nada baja a Room. `GET /api/habitos/definiciones` y `/registros` devuelven lo no borrado, sin filtro por fecha de modificación (`task-worker/src/habitos.js consulta`). Android solo los lee para verificar y reconciliar (`MIG/ApiHabitos.kt leerTodo`).

### 4.2 Opción B (recomendada): órdenes

Tabla nueva `habitos_ordenes`, sin tocar las 7 existentes:

| Columna | Uso |
|---|---|
| `usuario_id`, `id` (UUID que genera la PWA) | Clave; repetir un envío no duplica |
| `seq` (autonumérico) | Orden de aplicación |
| `tipo`, `habito_id`, `datos` (JSON) | Qué hacer; solo los campos cambiados |
| `antes` (JSON) | Valores que veía la PWA, para detectar conflictos |
| `estado`, `motivo` | pendiente, aplicada, rechazada, cancelada |
| `creada_en`, `resuelta_en` | Del servidor |

Endpoints nuevos: crear orden, listar, cancelar una pendiente y anotar el resultado (lo usa el móvil).

**Cuándo mira el móvil:** al abrir la app, cada 15 minutos con red (WorkManager, el mínimo periódico) y desde un botón en «Copia y nube». Una notificación push lo aceleraría, pero no hace falta al principio.

**Cómo aplica:** un único componente, por orden de `seq`, cada orden en **una transacción de Room**:

1. Lee el estado actual y compara con `antes` (sección 5).
2. Ejecuta las mismas reglas que las pantallas. Conviene sacar esa lógica de `HVM` y de los formularios a funciones comunes.
3. Llama a `detectarCambios` y `programarEnvio` (`SINCRO/SincroHabitos.kt`).
4. Cuando la subida se confirma, marca la orden como aplicada. Así la PWA no ve «aplicada» con datos viejos.

**No hay bucle:** que H3b suba el resultado es lo que se quiere, y la orden no vuelve a generarse.

**Repetición tras un fallo:** crear comprueba el id; pausar, reanudar y borrar no hacen nada si ya está hecho; cambiar objetivo busca antes una versión igual en la misma fecha.

**La PWA mientras tanto:** muestra las órdenes pendientes junto al hábito («Pendiente de aplicar en el móvil»), permite cancelarlas y avisa si el móvil lleva tiempo sin conectar.

### 4.3 Opción A: escribir filas y bajarlas

Necesitaría, además de la escritura:

- **Servidor:** leer cambios desde una marca (`actualizado_en` ya tiene índice en `013_habitos.sql`), **incluidas las filas borradas** (`eliminado_en`), con cursor que no pierda filas de transacciones simultáneas.
- **Móvil:** aplicar con `UPDATE`/`INSERT` (nunca `REPLACE`) y, en la misma operación, actualizar las huellas de `habitos_sincro.json` (`SINCRO/AlmacenSincro.kt`) para que `detectar` no reenvíe lo bajado. El `FileObserver` no distingue quién escribió (`SINCRO/SincroHabitos.kt iniciar`), y la escritura de Room y la de las huellas no son atómicas entre sí.
- **Reconciliación:** cambiar `reconciliar` para que baje antes de comparar y no borre lo que aún no conoce.
- **Versiones:** reimplementar la sección 2 en JavaScript.
- **Apps antiguas:** ninguna puede quedarse sin actualizar.

---

## 5. Conflictos

### 5.1 Regla propuesta (opción B)

> **Se aplica por campo sobre el estado actual del móvil. Si un campo que la orden quiere cambiar ya no vale lo que la PWA veía, la orden se rechaza y se explica.**

No compara relojes. Cambios en campos distintos se combinan solos.

| Caso | Resultado |
|---|---|
| Móvil cambia el nombre y PWA el objetivo | Se aplican los dos |
| Los dos cambian el objetivo | Gana el móvil; la orden queda rechazada y se puede repetir |
| Móvil sin red | Las órdenes esperan; al volver, se aplican en orden |
| Orden sobre un hábito borrado en el móvil | Rechazada. Nunca se recrea |
| Archivar un hábito que en el móvil ya no está pausado | Rechazada: solo se archivan hábitos pausados, como en Android |
| Pausar un hábito ya pausado, o reanudar uno activo | Sin efecto; se marca aplicada |
| Reanudar con fecha anterior al inicio de la pausa | Rechazada (hoy Android lo permite) |
| Borrar categoría con hábitos | Los hábitos pasan a «Sin categoría» (0) |
| Crear una categoría y un hábito en ella, sin red en el móvil | Orden por `seq`; si falla la categoría, el hábito va a «Sin categoría» |

**Pantalla de edición abierta en el móvil:** carga el hábito al entrar y guarda la fila entera (`UI/PantallaEditarHabito.kt`), así que puede deshacer una orden aplicada entretanto. Hay que aplicar órdenes solo sin edición abierta, o que la pantalla guarde únicamente lo cambiado.

### 5.2 «Gana la última modificación por fila» (opción A)

Es lo que hace hoy el servidor con `cliente_en` (`habitos_aplicar_cambios`). Límites con dos escritores:

- **Relojes:** `cliente_en` es la hora de cada aparato. Un móvil adelantado gana siempre.
- **Momento equivocado:** la reconciliación sella con la hora en que reconcilia, no con la del cambio (`SINCRO/SincroWorkers.kt ReconciliacionHabitosWorker`), y pisaría ediciones de la PWA más recientes.
- **Fila entera:** se pierde el campo que cambió el otro.
- **Borrado contra edición:** un `upsert` posterior pone `eliminado_en` a null y **resucita** la fila.
- **Borrado en la PWA con registros nuevos en el móvil:** el hábito queda borrado en la nube con registros vivos colgando; si el móvil aplica el borrado, `eliminarHabito` se los lleva.

---

## 6. Alertas y resto de la app

| Elemento | ¿Se actualiza solo? | Acción |
|---|---|---|
| Alertas | Sí: `HabitoAlertaWorker.doWork` consulta Room cada 15 minutos | Ninguna reprogramación (`HabitoAlertaScheduler.registrar` es un único trabajo periódico) |
| Hábito pausado | Sí: `HabitoAlertaEvaluador.evaluar` lo excluye | — |
| Hábito archivado | Sí: la consulta filtra `archivado=0` (`DAO`) | — |
| Cambio de hora de alerta | Sí; si la nueva hora cae en los últimos 15 minutos, avisa enseguida (`momentoPendiente`) | Aceptable |
| Notificación ya mostrada de un hábito borrado o pausado | No | Cancelarla al aplicar (`id.toInt()`). Al tocarla se abriría `editar_habito/{id}` de algo inexistente (`A/MiApp.kt`) |
| Listas de hábitos | Sí para cambios en `habitos` y en historial (`HVM habitosConProgreso`, `habitosConHistorialSemanal`) | Las versiones y pausas se leen dentro del `map`: una orden debe tocar también `habitos`, o no se redibujará (p. ej. borrar un periodo de pausa) |
| Widgets | No hay widgets de hábitos | — |
| Sincronización | La app cerrada puede morir antes de que actúe el vigilante | El proceso que aplica llama a `detectarCambios` y `programarEnvio` |
| Copia automática | `A/core/backup/BackupAutoWorker.kt` cierra la base a las 3:00 | No aplicar órdenes a la vez; reintentar si la base está cerrada |

---

## 7. Seguridad y validación en el servidor

### 7.1 Situación actual

- El usuario sale del JWT (`task-worker/src/habitos.js handleHabitos`) y `usuario_id` lo impone la función SQL.
- Las tablas tienen RLS sin políticas y sin permisos para `anon` ni `authenticated`; solo entra `service_role` desde el Worker (`013_habitos.sql`).
- Android y la PWA usan el mismo tipo de token (365 días, `task-worker/src/index.js`): **el Worker no puede distinguirlos**. Hoy la PWA ya *podría* llamar a `POST /api/habitos/cambios`; solo la interfaz lo impide.

### 7.2 Qué debe comprobar el Worker en cada orden

| Comprobación | Detalle |
|---|---|
| Tipo de orden | Lista cerrada. No hay ninguna para marcar, registrar ni tareas |
| Campos | Lista cerrada por tipo; rechazar los desconocidos (como `validarOp`) |
| Texto | Nombre no vacío y ≤ 200; descripción ≤ 5.000; unidad ≤ 50 |
| Números | Veces ≥ 1; cantidad ≥ 1; límite > 0; dificultad 1..5; porcentaje 1..100; enteros de 32 bits |
| Fechas y horas | Formato real (`fecha`, `hora` ya existen); fin de pausa ≥ inicio |
| Coherencia | Las reglas de 1.2 entre tipo, frecuencia, cantidad, límite, días y porcentaje |
| Tramos | ≤ 50, `desde < hasta`, sin solapes, % 0..100 |
| Id de creación | Negativo y dentro de 32 bits |
| Pertenencia | El hábito o la categoría existe para ese usuario y no está borrado (o lo crea una orden anterior pendiente) |
| Tamaño y ritmo | Cuerpo pequeño y tope de órdenes pendientes |

El móvil **vuelve a validar** al aplicar: el servidor puede ir por detrás de Room.

### 7.3 Cambios que exige

- **Supabase:** una tabla nueva (`habitos_ordenes`) con el mismo patrón: RLS, `REVOKE` y solo `service_role`. Las 7 tablas no cambian.
- **Worker:** rutas nuevas en `RUTAS`, validadores por tipo. CORS ya admite los métodos (`corsHeaders`).
- **Opcional:** rechazar `/cambios` desde los orígenes de la PWA. Evita errores de programación, no a alguien con el token.

No he podido comprobar la configuración real de Supabase en producción: lo anterior se basa en el fichero de la migración.

---

## 8. Protección del histórico

### 8.1 Borrado

**Descartado para la PWA:** no habrá orden de borrar hábitos. El Worker no debe aceptarla. Lo que sigue queda como referencia por si se reconsidera; el borrado en transacción conviene arreglarlo igualmente en Android.

| Medida | Cómo |
|---|---|
| Ofrecer «Archivar» primero | Ya existe y no pierde datos |
| Confirmación fuerte | Escribir el nombre; mostrar cuántos registros se perderán |
| Periodo de gracia | La orden de borrado espera (p. ej. 24 h) y se puede cancelar |
| Foto antes de borrar | El móvil guarda un JSON con las filas de ese hábito antes de `eliminarHabito` |
| Borrado en una transacción | Arreglar `HVM eliminarHabito` |
| Red de seguridad en la nube | El borrado es lógico (`eliminado_en`): las filas siguen. No he encontrado ninguna purga. Recuperarlas hoy exige SQL a mano |
| Freno de borrados masivos | `detectar` retiene si desaparecen todos los hábitos o más de la mitad de las filas y más de 50. Un solo hábito grande **no** lo activa |

Para cambiar objetivos: mostrar antes en la PWA qué periodos se reevaluarán y avisar si cambia la frecuencia o el tipo, que afectan a todo el pasado.

### 8.2 Copia obligatoria antes de activar que el móvil aplique órdenes

1. «Copia y nube» → exportar la copia JSON de las 7 tablas (`MIG/CopiaHabitos.kt construirCopia`).
2. Copia completa de la base a un fichero fuera del móvil (`A/data/DatabaseBackup.kt exportDatabase`).
3. «Verificar» con **cero diferencias** (`MIG/VerificacionHabitos.kt`).
4. Exportar las tablas `habitos*` desde Supabase. Qué copias automáticas incluye el plan es una duda.
5. **Probar una restauración** en un emulador (`A/data/habits/HabitosBackup.kt importar`, que borra y reinserta las 7 tablas).

La copia diaria automática se guarda en la carpeta de la app (7 ficheros) y se pierde al desinstalar. Tras restaurar, hay que cancelar las órdenes pendientes.

---

## 9. Fases

| Fase | Qué se hace | Toca | Cómo se prueba | Riesgo | Cómo se deshace |
|---|---|---|---|---|---|
| 0. Preparación | Copias de 8.2. Corregir: versión inicial, borrado en transacción, `REPLACE` en hábitos, reglas comunes fuera de las pantallas | Android | Tests unitarios; % idénticos antes y después en los 17 hábitos | Medio | Volver a la versión anterior de la app. Las versiones iniciales insertadas quedan (no cambian cifras) |
| 1. Cola en el servidor | Tabla y rutas, sin nadie que las use | SQL, Worker | Tests de Node (como `task-worker/test/habitos.test.mjs`); usuario de prueba | Bajo | Retirar rutas y `DROP TABLE` |
| 2. El móvil aplica órdenes | Bajada, aplicación y resultado. La PWA aún no escribe; las órdenes de prueba se crean a mano | Android | Emulador con copia de los datos: cada tipo, repetido, sin red, con conflicto | **Alto**: primera escritura remota en Room | Interruptor que la apaga. **Lo ya aplicado no se revierte solo** |
| 3. Formularios no destructivos | Categorías, crear hábito, nombre y datos sin efecto en cálculos | PWA | Contra usuario de prueba y luego real | Bajo-medio | Ocultar los formularios; corregir a mano en el móvil |
| 4. Pausar, reanudar, archivar y desarchivar | Archivar solo hábitos pausados | PWA | Comparar % antes y después | Medio | Desarchivar; borrar el periodo de pausa en el móvil |
| 5. Cambiar el objetivo | Con vista previa de periodos afectados | PWA | Casos de 2.4 sobre una copia | **Alto** | Parcial: otra versión encima; para quitar una, restaurar copia |

**No se puede deshacer con un botón:** una primera edición de un hábito sin versión inicial (si no se hace la fase 0) y las versiones ya añadidas (no hay pantalla para quitarlas). Restaurar una copia completa pierde lo marcado después de hacerla.

---

## 10. Preguntas abiertas

La 1 y la 2 están decididas; quedan de la 3 a la 8.

| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Cambios «pendientes» hasta que el móvil los aplique? | **Decidido: sí** (cola de órdenes) |
| 2 | ¿«Borrar» desde la PWA debe borrar de verdad? | **Decidido: solo archivar.** No hay borrado de hábitos desde la PWA |
| 3 | ¿Guardamos el objetivo anterior al editar un hábito sin versión inicial? Cambia el comportamiento actual de Android | Sí, en la fase 0 |
| 4 | ¿Se puede cambiar la frecuencia o el tipo de un hábito con histórico? | No desde la PWA; ofrecer archivar y crear otro |
| 5 | ¿Fechas de vigencia y de pausa en el pasado? | Vigencia sí, con vista previa; pausa sí; reanudación nunca anterior al inicio |
| 6 | ¿La PWA podrá crear hábitos de límite máximo, con tramos y UBE? | Crear con los tramos por defecto; editar tramos, más adelante |
| 7 | ¿Entran ordenar hábitos y categorías, archivar y borrar periodos de pausa? | Ordenar y archivar sí; borrar periodos de pausa no |
| 8 | ¿Se corrigen ya los defectos de Android vistos (borrar categoría sin confirmar, `orden=0` en categorías nuevas, reanudar antes de pausar)? | Sí, junto con la fase 0 |

---

## 11. Fase 0 (H8): estado de los defectos

Solo Android, sin cambios de esquema (Room 33) ni de datos existentes: se corrige hacia adelante.

| Defecto | Dónde | Efecto antes de H8 | Arreglo | Toca datos / esquema | Riesgo | Estado |
|---|---|---|---|---|---|---|
| Sin versión inicial (caso E) | `HVM`, edición | La primera edición reescribía el pasado | Se guarda la definición anterior desde el alta y después la nueva (`ReglasHabitos.versionesAGuardar`) | No / no | Bajo | **Corregido** |
| `REPLACE` al insertar un hábito | `DAO insertarHabito` | Un id repetido borraba el histórico en cascada | `ABORT` | No / no | Bajo | **Corregido** |
| Borrado sin transacción | `HVM eliminarHabito` | Un corte dejaba un estado a medias | `eliminarHabitoCompleto` en transacción, con copia previa | No / no | Bajo | **Corregido** |
| Edición en escrituras sueltas | Pantalla de editar | Hábito, versión y tareas podían quedar a medias | `guardarEdicion` en transacción, con copia previa | No / no | Bajo | **Corregido** |
| Borrar categoría sin confirmar | Categorías | Borrado de un toque | Diálogo de confirmación | No / no | Bajo | **Corregido** |
| Categorías nuevas con `orden=0` | Categorías | Las flechas no las movían | Las nuevas van al final | No / no | Bajo | **Corregido** para las nuevas |
| Categorías ya empatadas en `orden` | Datos | Las flechas no las mueven | Renumerarlas | **Sí** (datos) | Bajo | Pendiente de decisión |
| Reanudar antes del inicio de la pausa | Listado y Pausados | Intervalo invertido | Se rechaza la fecha | No / no | Bajo | **Corregido** |
| Borrar la pausa en curso | Listado | Quedaba pausado sin periodo | Se impide: primero reanudar | No / no | Bajo | **Corregido** |
| Pausa con fecha futura | `HVM pausarHabito` | El hábito figura pausado ya | Cambia el modelo de pausa | No, pero cambia el comportamiento | Medio | Hecho (A-H2, 29 dic 2026) |
| Editar no validaba unidad ni mínimo de tareas | Pantalla de editar | Se aceptaban valores que el alta rechaza | Las mismas validaciones que al crear | No / no | Bajo | **Corregido** |
| Dos versiones en la misma fecha | `DAO obtenerVersiones` | Orden no garantizado | Desempate por `id` | No / no | Bajo | **Corregido** |
| Los hábitos sin categoría no salían en «Gestión de hábitos» (visto en H8) | `UI/PantallaMantenimientoHabitos.kt` | No se podían editar, ordenar ni borrar desde ahí | El grupo «Sin categoría» incluye `categoriaId` 0 y huérfanos | No / no | Bajo | **Corregido** |
| Hábitos antiguos con versiones pero sin la inicial (casos A y similares) | Datos | El tramo anterior a la primera versión usa esa | Rellenar versiones | **Sí** (datos) | Medio | Pendiente de decisión |
| Frecuencia, tipo, medición y días salen del hábito actual | Cálculos | Cambiarlos reinterpreta el pasado | Leerlos de la versión | Cambia cifras ya calculadas | Alto | Pendiente de decisión |

Corrección al análisis: la sección 2.6 dice que cada edición borra y recrea todas las tareas. No es así: solo se borran las que se quitan y se insertan las nuevas. El historial de una tarea quitada sigue apuntando a su id.

### 11.1 Copias automáticas

- **Cuándo:** antes de cambiar el objetivo o la fecha de alta, quitar tareas, pausar o reanudar con fecha pasada, borrar un periodo de pausa o un hábito, importar y restaurar. Si la copia falla no se hace el cambio; la excepción es restaurar la base entera, que es también la salida si la base está dañada.
- **Qué:** las 7 tablas, en el mismo formato JSON que la copia de H3a. Se guardan las 30 últimas en la carpeta privada de la app (**se pierden al desinstalar**).
- **Recuperar:** Gestión de hábitos → «Copia y nube» → «Copias automáticas» → «Restaurar» o «Guardar fuera».
- Restaurar devuelve las 7 tablas a ese momento, también en la nube al sincronizar.
- **«Importar desde archivo» (base entera):** pide confirmación y antes guarda una copia `.db` de toda la base (`backup_fecha_hora_antes-de-importar.db`). Si esa copia falla no se importa nada. Se restaura desde «Copia y nube» → «Copias completas antes de importar» o desde «Copias de Seguridad». Se conservan las 10 últimas, aparte de las 7 diarias. Antes de hacer nada, al importar y al restaurar una copia `.db`, el fichero se abre en solo lectura y debe ser SQLite, pasar `integrity_check`, ser de la versión actual de la base (33) y tener las 11 tablas del esquema. Si la base **actual** está dañada, «Restaurar todo» cambia el fichero entero por la copia (guardando antes la dañada) y las restauraciones parciales se niegan.
- **Base dañada en uso:** Android y Room borran el fichero; la app no (`AperturaSinBorrado`, reutilizable con `.openHelperFactory`). El original se queda en su sitio, se copia a `files/bases_danadas/` sin sobrescribir y, desde el siguiente arranque, sale un aviso antes de abrir la app, con acceso a «Copias de Seguridad». Mientras esté pendiente no hay copia diaria. Se quita al restaurar o importar. La primera vez que se detecta, la app puede cerrarse una vez. Además, la copia diaria pasa antes `integrity_check`: si falla no copia ni purga, guarda la copia aparte y deja el aviso. Fuera de eso, el daño solo se detecta cuando se lee la parte dañada.

### 11.2 Comprobación en el móvil

**Hecha: la prueba con `ZZPRUEBA2` salió bien** (confirmado por el usuario el 29 dic 2026). Los pasos quedan como referencia.

1. Gestión de hábitos → «Copia y nube» → «Verificar sin subir»: debe decir «Verificación correcta».
2. Crear `ZZPRUEBA2`, diario, 4 veces al día, con inicio hace una semana.
3. Editarlo, cambiar a 1 vez y elegir como vigencia una fecha posterior al inicio (por ejemplo, hace tres días).
4. En «Copia y nube» debe aparecer «Antes de editar un hábito».
5. En la PWA, «Por hábito»: versiones de 4 (desde el inicio) y de 1 (desde la fecha elegida).
6. En el SQL Editor de Supabase (solo lectura):

```sql
SELECT v.fecha_inicio, v.veces_por_dia, v.id_local, v.eliminado_en, v.actualizado_en
FROM habitos h
JOIN habitos_versiones v ON v.usuario_id = h.usuario_id AND v.habito_id = h.id
WHERE h.nombre = 'ZZPRUEBA2'
ORDER BY v.fecha_inicio;
```

Deben salir dos filas (4 y 1) con `eliminado_en` vacío.

7. Borrar `ZZPRUEBA2`. Al repetir la consulta, las dos filas tienen `eliminado_en` con fecha.

## Anexo: dudas sin resolver

- Qué usa `recordatoriosActivos` y `horaRecordatorio` (1.2).
- ~~Qué versión gana con dos en la misma fecha en Room (2.5).~~ Resuelto en H8: la de `id` mayor.
- Si hay hábitos por tareas en los datos actuales (2.6).
- Qué campo cambió en las versiones con valor idéntico (2.4).
- Configuración real y copias de Supabase en producción (7.3, 8.2).
- Comportamiento del contador `AUTOINCREMENT` con ids negativos: es el documentado por SQLite, pero no se ha probado aquí (3.2).
- Un móvil nuevo crea categorías y hábitos de ejemplo con ids 1, 2, 3… (`A/data/AppDatabase.kt DatabaseCallback.onCreate`). Restaurar un móvil desde la nube queda fuera de este análisis y habría que tratarlo antes de ofrecerlo.
