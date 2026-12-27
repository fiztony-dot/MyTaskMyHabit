# Hábitos: migración a Supabase y panel de análisis en la PWA (H1, análisis y diseño)

Documento de diseño. En esta fase no se ha cambiado código, SQL ni datos.
Las rutas que empiezan por `…/` son relativas a `app/src/main/java/com/example/mistareasapp/`.

**Decisiones de partida:** los hábitos pasan a Supabase con el Worker como API; la PWA solo lee; las alertas siguen solo en Android; Shopping queda en Room; usuario único (`usuario_id = 1`); zona Europe/Madrid.

**Avisos sobre el enunciado:**
- No he encontrado iteraciones numeradas 9 a 21 en `PROYECTO_PWA.md`: su historial tiene 1–8 y después series P, E, A, S. La tabla «Estado de la migración por módulo» marca Hábitos como pendiente.
- Ya existe una fila «H1» en ese historial (corrección de Límite Máximo). Esta se añade como «H1 (análisis)».
- No existen campos de **hábito crítico** ni de **notas** en las entidades de hábitos.

---

## 1. Inventario del modelo actual en Room

Base `tareas_db`, versión 33, `exportSchema = false` (`…/data/AppDatabase.kt`, `AppDatabase`).
Conversores (`…/data/Converters.kt`, `Converters`): `LocalDate` → entero `epochDay`; `LocalTime` → texto ISO; enumerados → su nombre.

### 1.1 Entidades

| Tabla (clase, fichero en `…/data/habits/`) | Columnas | Relaciones |
|---|---|---|
| `habitos` (`Habito`) | `id`, `nombre`, `descripcion?`, `categoriaId`, `fechaInicio`, `frecuencia`, `tipoObjetivo`, `vecesPorDia`, `objetivoValor?`, `unidad?`, `esCompuestoPorTareas`, `criterioCumplimientoTareas`, `minimoTareasCumplimiento?`, `objetivoRachaSemanas`, `recordatoriosActivos`, `horaRecordatorio?`, `alerta_activada`, `hora_alerta?`, `icono`, `colorHex`, `activo`, `fechaModificacion?`, `pausado`, `fechaInicioPausa?`, `fechaFinPausa?`, `objetivoPorcentajeDias?`, `diasSemana?`, `puedeSuperar100` (heredado), `tipoMedicion`, `dificultad` (1–5), `limiteMaximo?`, `tramosLimite?` (JSON), `ubeActivo`, `orden`, `archivado` | `categoriaId` sin clave foránea |
| `habitos_historial` (`HabitoHistorial`) | `id`, `habitoId`, `fecha`, `valorProgreso`, `completado`, `valorProgresoDecimal` | FK a `habitos` con borrado en cascada. **Sin índice ni unicidad** por `(habitoId, fecha)` |
| `habitos_categorias` (`CategoriaHabito`) | `id`, `nombre`, `icono`, `color`, `orden` | — |
| `habitos_tareas_especificas` (`TareaHabito`) | `id`, `habitoId`, `nombre`, `descripcion?`, `completada` | FK a `habitos` con cascada |
| `tareas_habito_historial` (`TareaHabitoHistorial`) | `id`, `tareaId`, `habitoId`, `fecha`, `completada` | Sin FK; índices `(tareaId, fecha)` y `(habitoId, fecha)` |
| `habitos_versiones` (`HabitoVersion`) | `id`, `habitoId`, `fechaInicio`, `frecuencia`, `tipoObjetivo`, `vecesPorDia`, `objetivoValor?`, `unidad?`, `esCompuestoPorTareas`, `minimoTareasCumplimiento?`, `objetivoPorcentajeDias?`, `puedeSuperar100`, `diasSemana?`, `tipoMedicion`, `limiteMaximo?`, `tramosLimite?` | Sin FK; índice `(habitoId, fechaInicio)` |
| `habitos_pausas` (`HabitoPausa`) | `id`, `habitoId`, `fechaInicio`, `fechaFin?` | Sin FK; índice `habitoId`. Intervalo `[inicio, fin)` |

`HabitoMetricas` (`HabitoMetricas.kt`) declara `habitos_metricas`, pero no está en la lista de entidades de `AppDatabase` ni se usa: **no se migra**.

### 1.2 Migraciones de Room que afectan a hábitos (`…/data/AppDatabase.kt`)

| Migración | Cambio |
|---|---|
| 7→8 | Crea categorías, hábitos, historial y tareas específicas |
| 8→9 | Datos iniciales si no hay hábitos |
| 9→10 | `tipoObjetivo`, campos de cumplimiento por tareas |
| 10→11, 11→12, 12→13 | `fechaModificacion`; pausa; `objetivoPorcentajeDias` |
| 13→14 | `diasSemana`; `tareas_habito_historial` |
| 14→15, 15→16 | `puedeSuperar100`; `habitos_versiones` (rellenada con los hábitos de entonces) |
| 16→17 | `tipoMedicion` |
| 17→18 | `habitos_pausas` (solo la pausa que guardaba cada hábito) |
| 18→19, 19→20, 20→21 | `dificultad`; iconos y orden de categorías |
| 22→23, 23→24, 25→26 | Límite máximo y `valorProgresoDecimal`; `orden`; `archivado` |
| 32→33 | `alerta_activada`, `hora_alerta` |

### 1.3 Tipos y clasificación

- **Objetivo** (`TipoObjetivoHabito`, `ConfiguracionHabito.kt`): `FRECUENCIA` (sí/no, o N veces), `CUANTITATIVO` (cantidad con unidad), `LIMITE_MAXIMO` (no superar un valor; porcentaje por tramos, `calcularPorcentajeLimite` en `LimiteMaximoHelper.kt`).
- **Frecuencia** (`FrecuenciaHabito`): `DIARIA`, `SEMANAL`, `MENSUAL`.
- **Medición** (`TipoMedicion`): `BINARIO`, `PROPORCIONAL_CON_TOPE`, `PROPORCIONAL_SIN_TOPE`.
- **Por tareas:** `esCompuestoPorTareas` + `criterioCumplimientoTareas` (`TODAS` / `PARCIAL`).
- **Conteo con objetivo** (del tipo «17/18»): `vecesPorDia` u `objetivoValor`; en mensuales, `objetivoPorcentajeDias`, con objetivo `ceil(días activos × % / 100)`.
- **Pausado:** `pausado` + filas en `habitos_pausas`. **Archivado:** `archivado = 1`, fuera de todas las vistas (`HabitoDao.obtenerTodosLosHabitos`).
- **Orden:** `orden` en hábito y categoría.

### 1.4 Registro del progreso (`…/viewmodel/Habits/HabitosViewModel.kt`, `HabitosViewModel`)

Una fila por hábito y día en la práctica, pero nada lo garantiza en el esquema; varios cálculos toman la de `id` más alto.

| Operación | Función | Efecto (ejemplo genérico) |
|---|---|---|
| Marcar / desmarcar hoy | `toggleHabitoCompleto` | `completado` alterna; `valorProgreso` = `vecesPorDia` o 0 |
| Sumar una repetición | `incrementarProgreso` | `+1`; completo al llegar a `vecesPorDia` |
| Cantidad | `registrarCumplimientoCuantitativo` | **Fija** el valor (p. ej. 30 min); completo si ≥ objetivo |
| Límite máximo | `registrarLimiteMaximo` / `establecerTotalLimiteMaximo` | **Suma** / **fija** el total del día; completo si ≤ límite |
| Por tareas | `registrarCumplimientoTareas` | Reescribe las tareas del día y el agregado |
| Corregir un día anterior | `toggleHabitoCompletoEnFecha`, y las funciones con parámetro `fecha` | Igual, sobre esa fecha |
| Borrar el día | `eliminarRegistroDia` | Elimina la fila |

Desmarcar no borra la fila: la deja a 0 y sin completar.

### 1.5 Alertas (`…/core/notifications/habits/`)

- `HabitoAlertaScheduler.registrar` (llamado en `MainActivity`): trabajo periódico de 15 minutos sin restricción de red.
- `HabitoAlertaWorker.doWork`: hábitos con `activo = 1 AND archivado = 0 AND alerta_activada = 1`; solo si `hora_alerta` cae en los últimos 15 minutos. Lee Room.
- `HabitoAlertaEvaluador.evaluar`: nunca avisa de `LIMITE_MAXIMO`. Diaria: avisa si hoy no está completado. Semanal y mensual: avisa si `días cumplidos + días restantes (incluido hoy) ≤ objetivo`. Ese es el «último día posible».

**Errores detectados** (1, 2 y 3 corregidos en A1; 4 y 5 siguen):
1. No excluye hábitos **pausados** (la consulta no mira `pausado` y `pausarHabito` no desactiva la alerta).
2. En diarios no mira `diasSemana`: avisa en días en que no aplica.
3. En cuantitativos semanales o mensuales compara **días** cumplidos con una **cantidad** (`objetivoValor`), así que avisa casi siempre.
4. Si hoy ya está marcado, hoy cuenta a la vez como cumplido y como restante, y puede avisar igualmente.
5. Depende de WorkManager: con ahorro de batería un ciclo puede retrasarse y saltarse la ventana.

### 1.6 Reglas de cálculo

- **Día:** `LocalDate.now()`, es decir, la zona **del dispositivo**, no Europe/Madrid de forma explícita.
- **Semana:** lunes a domingo. **Mes:** natural.
- **Histórico** (`obtenerDesgloseHistorico`): solo periodos **cerrados** (hasta ayer, la semana pasada o el mes pasado; `periodoHistoricoFin`). Excluye días pausados, y en diarios los no aplicables. Los periodos semanales y mensuales con algún día activo cuentan.
- **Porcentaje:** `BINARIO` = periodos al 100 % / periodos; proporcional = media de los porcentajes. El histórico se topa en 100.
- **Límite máximo:** un día sin registro vale 0 y por tanto **cuenta como cumplido**. En el primer mes parcial el límite se prorratea.
- **Rachas** (`calcularRachaDesdeLista`): periodos consecutivos cerrados al 100 %.
- **% general** (`datosCalculos`): media ponderada con peso `min(días de vida, 180) × dificultad`; en pausados el peso decae hasta 0 en 180 días. Incluye pausados; los archivados no (la consulta los excluye).
- **Versiones:** cada periodo usa la última versión con `fechaInicio` ≤ su inicio; si no hay ninguna anterior, la primera. `frecuencia` y `tipoMedicion` se toman del hábito **actual**, no de la versión.

**Hueco en el versionado:** `insertarHabito` no crea versión inicial (`PantallaCrearHabito` solo llama a esa función; la única llamada a `insertarVersion` está en `guardarVersionSiCambio`). Un hábito creado después de la migración 15→16 y editado una vez solo tiene la versión nueva, que se aplica también al pasado.

Otra incoherencia: `toggleHabitoCompleto` guarda `vecesPorDia` y `toggleHabitoCompletoEnFecha` guarda `objetivoValor ?: vecesPorDia`; en un cuantitativo dan valores distintos.

### 1.7 Otros lectores y escritores

| Componente | Uso |
|---|---|
| `…/data/habits/HabitosBackup.kt` (`HabitosBackup`) | Exporta e importa JSON de las 7 tablas; importar **borra y sustituye** |
| `…/data/habits/HabitosImportacion.kt` (`HabitosImportacion`) | Borra todo e importa desde dos JSON, con **ids nuevos**; agrega por hábito y día |
| `…/data/DatabaseBackup.kt` (`DatabaseBackup`) | Copia o restaura el fichero `.db` completo |
| `…/data/habits/HabitoPdfExporter.kt` | Informe PDF (lectura) |
| `…/ui/screens/habits/*` | Siempre a través del ViewModel |
| Widgets y voz | No hay widgets de hábitos (`ui/widgets/Habits` está vacío). `VozTaskParser` solo menciona hábitos para no confundirlos en frases de tareas |

---

## 2. Esquema propuesto en Supabase

Fichero nuevo `server/migrations/013_habitos.sql`, idempotente y aplicado a mano en el SQL Editor. No depende de la 007, que sigue pendiente. (Hay dos ficheros `009_*`; conviene no reutilizar números.)

### 2.1 Identificadores

- Hábitos, categorías, tareas y pausas **conservan el `id` de Room**: clave primaria `(usuario_id, id)`, asignada por el cliente. Solo Android escribe, así que no hay colisiones, y la app no necesita traducir ids.
- Registros, registros de tarea y versiones usan **clave natural** (sin `id`): repetir un envío no puede duplicar.
- Condición: tras la migración, `HabitosImportacion` (que regenera ids) debe quedar desactivada o adaptada, y una instalación nueva debe **descargar antes de permitir crear**.

### 2.2 Tablas

Columnas comunes de sincronización en todas: `cliente_en TIMESTAMPTZ NOT NULL` (cuándo cambió en el móvil), `actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()`, `eliminado_en TIMESTAMPTZ` (borrado lógico), `usuario_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE`.

| Tabla | Clave primaria | Columnas propias |
|---|---|---|
| `habitos_categorias` | `(usuario_id, id)` | `id BIGINT`, `nombre TEXT`, `icono TEXT`, `color TEXT`, `orden INT` |
| `habitos` | `(usuario_id, id)` | Los campos de `Habito` en snake_case: textos `TEXT`; fechas `DATE`; `hora_alerta` y `hora_recordatorio` `TIME`; banderas `BOOLEAN`; `limite_maximo DOUBLE PRECISION`; `tramos_limite JSONB`; `categoria_id BIGINT` **sin FK** (en Room puede valer 0 o apuntar a una categoría borrada) |
| `habitos_tareas` | `(usuario_id, id)` | `habito_id`, `nombre`, `descripcion`, `completada` |
| `habitos_registros` | `(usuario_id, habito_id, fecha)` | `valor_progreso INT`, `completado BOOLEAN`, `valor_decimal DOUBLE PRECISION` |
| `habitos_tareas_registros` | `(usuario_id, tarea_id, fecha)` | `habito_id`, `completada` (sin FK a la tarea: el histórico sobrevive a su borrado) |
| `habitos_versiones` | `(usuario_id, habito_id, fecha_inicio)` | Los campos de `HabitoVersion` |
| `habitos_pausas` | `(usuario_id, id)` | `habito_id`, `fecha_inicio DATE`, `fecha_fin DATE NULL` |

- **`id_local BIGINT`** en `habitos_registros`, `habitos_tareas_registros` y `habitos_versiones`: id de la fila en Room, para decidir entre dos del mismo día.
- **FK:** `(usuario_id, habito_id)` → `habitos` en tareas, registros, versiones y pausas.
- **CHECK:** valores válidos de `frecuencia`, `tipo_objetivo`, `tipo_medicion`, `criterio`; `dificultad BETWEEN 1 AND 5`. No hay CHECK de orden en las pausas: se migra lo que haya.
- **Índices:** `habitos_registros (usuario_id, fecha)`; `(usuario_id, actualizado_en)` en cada tabla.
- **Trigger:** `actualizado_en = now()`. Las actualizaciones antiguas las descarta la función `habitos_aplicar_cambios`, solo ejecutable por `service_role`.
- **RLS:** `ENABLE ROW LEVEL SECURITY` y `REVOKE ALL … FROM anon, authenticated` en todas, como la 006. Sin políticas: solo entra la service role del Worker. No se usa Realtime.

---

## 3. API propuesta en el Worker

Mismo estilo que el resto de `task-worker/src/index.js`: `requireAuth`, `resolveUser`, `supabaseRequest`, respuestas `{ data }` / `{ error }`.

| Método y ruta | Quién | Uso |
|---|---|---|
| `GET /api/habitos/definiciones` | Android (restaurar) y PWA | Categorías, hábitos, tareas, versiones y pausas, completos |
| `GET /api/habitos/registros?desde=&hasta=&tipo=&pagina=` | Android y PWA | Registros (`tipo=registros`) o de tareas (`tipo=tareas`), 500 por página, con `hayMas` |
| `POST /api/habitos/cambios` | Android | Lote de altas, cambios y bajas; máximo 500 operaciones y 512 KB |

```http
POST /api/habitos/cambios
{ "ops": [
  { "tabla": "habitos_registros", "accion": "upsert", "cliente_en": "2027-01-10T20:15:00Z",
    "datos": { "habito_id": 7, "fecha": "2027-01-10", "valor_progreso": 1, "completado": true, "valor_decimal": 0, "id_local": 42 } },
  { "tabla": "habitos_registros", "accion": "delete", "cliente_en": "2027-01-10T20:16:00Z",
    "datos": { "habito_id": 7, "fecha": "2027-01-09" } }
] }

200 → { "data": { "aplicadas": 2, "rechazadas": [ ] } }   // rechazadas: [{ "indice", "motivo" }]
```

**Sin duplicados:**
- Cada operación envía el **estado resultante**, nunca un incremento. Repetirla da el mismo resultado.
- El Worker valida cada operación y llama una sola vez a la función SQL `habitos_aplicar_cambios`, que hace el upsert por clave e ignora los cambios más antiguos que lo guardado (`cliente_en`; a igualdad, gana el `id_local` más alto en registros y versiones). Es una sola petición a Supabase, por debajo del límite de 50 por invocación de Workers Free.
- El borrado es lógico. Borrar algo que nunca llegó al servidor no crea ninguna fila.

**Paginación obligatoria:** Supabase limita por defecto cada respuesta REST a 1000 filas y `supabaseRequest` no pagina. El histórico superará esa cifra con facilidad.

**La PWA es de solo lectura por diseño de su interfaz:** comparte el JWT con Android, así que el servidor no distingue clientes. Para un solo usuario es suficiente.

### Análisis: servidor o cliente

| | Calcular en el Worker o en SQL | Calcular en la PWA |
|---|---|---|
| Transferencia | Menor | Todo el histórico (pequeño para un usuario) |
| Reglas | Hay que rehacerlas en SQL | Se portan a un módulo JS puro y probable |
| Cambios de gráficos | Requieren desplegar el Worker | Solo la PWA |
| CPU | Límite ajustado en Workers Free | Sin problema |

**Recomendación: calcular en la PWA**, con un único módulo (`web/src/lib/habitosCalculo.js`) que reproduzca las reglas de 1.6, validado con **casos de prueba compartidos** (entrada → porcentaje y racha esperados) generados desde los cálculos de Android. No hacen falta endpoints agregados de semana, mes o año.

---

## 4. Estrategia para Android

| | A: API directa (como Tareas) | B: Room como fuente local + cola de envío |
|---|---|---|
| Sin conexión | No se puede marcar ni consultar | Todo funciona |
| Alertas | El worker necesitaría red o una caché aparte | **Sin cambios**: ya leen Room |
| Cambios en el código | Reescribir `HabitosViewModel` (~1600 líneas) y sus Flows | DAO y pantallas casi intactos |
| Riesgo principal | Regresiones y alertas perdidas | Cola mal enviada |

**Recomendación: B.** Como solo Android escribe, la sincronización es en la práctica **de subida**; la descarga completa solo sirve para restaurar o reinstalar. No hay conflictos entre dispositivos (se asume un único móvil).

Diseño:
1. Migración Room 33→34: tablas `habitos_outbox (tabla, clave, accion, cliente_en)` y `habitos_sync_estado`.
2. **Triggers SQLite** sobre las 7 tablas que anotan en la cola cada alta, cambio o baja. Capturan también las escrituras que no pasan por el ViewModel (copias, importaciones) sin tocar sus 1600 líneas. Se crean en la migración y en `onCreate`, y se suspenden mientras se aplica una descarga.
3. La cola se compacta por clave: al enviar se lee la fila actual (si no existe, es una baja; si hay varias filas del mismo día, la de `id` mayor).
4. `SincronizarHabitosWorker`: trabajo único con `NetworkType.CONNECTED` y reintento exponencial; se lanza tras cada escritura y una vez al día.
5. Indicador en la app: «pendiente de subir: N».

**Marcar sin conexión:** se escribe en Room al instante, queda en la cola y se sube al recuperar la red. Los reintentos no duplican (sección 3).

**Alertas:** `HabitoAlertaWorker` necesita en local los hábitos con alerta, los registros de la semana y el mes en curso y, si se corrige el error 1, las pausas. Con B está todo. No debe depender nunca de la red.

---

## 5. Plan de migración de datos

1. **Copia previa** (móvil, sin desinstalar): «Backup de hábitos» (`HabitosBackup.exportar`, JSON) y copia del `.db` (`DatabaseBackup.exportDatabase`). Guardar ambas fuera del teléfono y comprobar que el JSON se abre.
2. Aplicar `013_habitos.sql` y desplegar el Worker. Tablas vacías.
3. Instalar la versión con la cola (actualización normal, **nunca** `uninstallDebug`).
4. **Informe previo** en la app, sin modificar nada: recuento por tabla, días con más de una fila, huérfanos, hábitos sin versión inicial.
5. Botón «Subir histórico»: anota en la cola todas las filas. Es repetible: las claves hacen que una segunda ejecución no añada nada.
6. **Verificación** leyendo `definiciones` y todas las páginas de `registros`, y calculando en el móvil:
   - número de hábitos, categorías, tareas, pausas y versiones;
   - por hábito: nº de días registrados (ya deduplicados), nº completados, suma de `valor_progreso` y de `valor_decimal`, primera y última fecha;
   - muestra de 20 registros al azar campo a campo;
   - por hábito, porcentaje y racha iguales entre Android y el módulo de la PWA (en H4).
7. **Vuelta atrás:** Room sigue siendo la fuente de la app, así que basta con desactivar el envío. Las tablas de Supabase se pueden vaciar y volver a subir. Ante cualquier duda, restaurar el JSON.
8. **Datos locales:** no se borran. En la opción B son la base de trabajo.

---

## 6. Panel de análisis de la PWA

**Navegación:** tercera aplicación en el selector lateral (`web/src/components/layout/Rail.jsx`, hoy «Task» y «Travel»): **«Hábitos»**.
Rutas: `/habitos` (resumen), `/habitos/:id` (detalle), `/habitos/anual` (mapa del año). Sin botones de marcar.

### Métricas

| Métrica | Datos necesarios |
|---|---|
| % general ponderado | hábitos, registros, versiones, pausas |
| Cumplimiento por semana y mes, y tendencia | registros, versiones, pausas |
| Racha actual y máxima (periodos cerrados) | igual |
| Progreso del periodo en curso (p. ej. 3/4) | registros del periodo, versión vigente |
| Mapa de calor anual | registros del año, pausas, `dias_semana` |
| Mejores y peores días de la semana (solo diarios) | registros, pausas, `dias_semana` |
| En riesgo hoy (regla del «último día posible», corregida) | registros del periodo, objetivo |
| Totales de cantidades y de límites | `valor_progreso`, `valor_decimal`, unidad, tramos |
| Tareas que más fallan (hábitos por tareas) | tareas y sus registros |

Sin datos para: hora del día en que se marca (no se guarda), notas ni motivo de fallo.

### Pantallas (estilo «Vivo»: variables de `tokens.css`, tarjetas redondeadas, claro y oscuro)

- **Resumen:** cabecera redondeada con píldora de contadores; fila de cifras (% general, cumplidos esta semana, mejor racha); «En riesgo» como tarjetas con borde de aviso; lista por categoría con barra de progreso y racha; filtro de categoría y conmutador Semana/Mes.
- **Detalle:** cifras del hábito; barras de 12 semanas o meses; calendario del mes; días de la semana; periodos pausados sombreados.
- **Anual:** selector de año y rejilla de 53 semanas, general o por hábito, con leyenda de «no aplica» y «pausado».

Gráficos en SVG propio (d3 ya está en el proyecto); sin librerías nuevas. Estados vacío, carga y error. En móvil, una columna y el mapa anual con desplazamiento horizontal.

---

## 7. Fases y riesgos

| Fase | Contenido | Depende de | Aceptación |
|---|---|---|---|
| **H2** Base de datos y Worker (hecho, sin desplegar; ver 9) | `013_habitos.sql`, tres endpoints, paginación | — | La migración se puede ejecutar dos veces; `anon` sin acceso; repetir un lote no cambia recuentos; un cambio antiguo no pisa uno nuevo; más de 1000 filas se descargan completas |
| **H3** Android | Room 34, triggers, cola, worker de envío, informe y subida | H2 desplegado y 013 aplicada | Actualiza sin perder datos (probado sobre una copia); marcar sin red se sube después; alertas funcionan en modo avión; verificación del punto 5 sin diferencias |
| **H4** PWA | Ruta `/habitos`, módulo de cálculo, pantallas | H3 con histórico verificado | Porcentajes y rachas idénticos a Android en los casos compartidos y en datos reales; solo lectura; claro, oscuro y móvil |

Las correcciones de alertas (1.5) y de versionado (1.6) deberían ir en una iteración propia **antes o aparte** de la sincronización, para no mezclar un cambio de comportamiento con una migración.

| Riesgo | Mitigación |
|---|---|
| Pérdida de datos | Doble copia previa; Room no se borra; solo subida; migración Room probada sobre una copia |
| Restaurar o importar borra y vuelve a crear | Los triggers generan bajas y altas: pedir confirmación antes de subirlas; desactivar `HabitosImportacion` |
| Desincronización | Cola persistente, claves naturales, verificación por recuentos repetible |
| Duplicados de un mismo día en Room | Se envía la fila de `id` mayor y el informe previo los lista |
| Zonas horarias | Guardar `DATE` tal cual; en la PWA calcular «hoy» con Europe/Madrid; decidir qué hace Android al viajar |
| Alertas | Siguen leyendo solo Room; prueba en modo avión |
| Cálculos distintos en Android y PWA | Casos de prueba compartidos |
| Límite de 1000 filas | Paginación desde H2 |

---

## 8. Preguntas abiertas

*Resueltas en H2: «crítico» es un estado calculado y no se guarda; las versiones se migran tal cual; el día es la fecha local del móvil; Límite Máximo sin registro cuenta como cumplido; las alertas se corrigieron en A1.*

1. **«Hábitos críticos»:** no existe ese campo. ¿Significa los que tienen alerta, los de dificultad alta, o hay que crear el campo?
2. **Hábitos editados sin versión inicial:** su pasado se calcula hoy con la definición nueva. ¿Se migra tal cual (mismas cifras que ahora) o quieres corregir a mano las definiciones antiguas antes?
3. **Errores de alertas (1.5):** ¿se corrigen en una iteración antes de la migración, o se dejan como están?
4. **Límite Máximo sin registro:** hoy cuenta como cumplido. ¿Debe seguir así en el panel?
5. **Al viajar:** Android corta el día según la zona del móvil. ¿Se fija Europe/Madrid también en la app, o se mantiene la zona del dispositivo?

---

## 9. Despliegue y prueba de H2

Orden obligatorio: **SQL → Worker → prueba**.

### 9.1 Aplicar el SQL
1. En Supabase, comprobar que la URL del panel contiene `clpowitmhoibiuszetpg`.
2. SQL Editor → pegar entero `server/migrations/013_habitos.sql` → Run.
3. El resultado final deben ser 8 filas (7 tablas y la función `habitos_aplicar_cambios`) con `anon_puede = false`, `authenticated_puede = false` y `service_role_puede = true`. Si hay error, no se ha aplicado nada.

### 9.2 Desplegar el Worker (PowerShell, desde la raíz del repositorio)
```powershell
cd task-worker; npx wrangler deploy
```
```powershell
npx wrangler deployments status
```
La versión que muestra `deploy` debe aparecer al `(100%)`.

### 9.3 Probar con curl (PowerShell)
El token queda en una variable de la sesión y no se muestra.
```powershell
$API = 'https://api.myafiappdomain.com'
```
```powershell
$env:TOKEN = (Invoke-RestMethod "$API/auth/login" -Method Post -ContentType 'application/json' -Body (@{ username = (Read-Host 'Usuario'); password = (Read-Host 'Contraseña' -MaskInput) } | ConvertTo-Json)).token
```
Lectura (antes de H3, listas vacías):
```powershell
curl.exe -s "$API/api/habitos/definiciones" -H "Authorization: Bearer $env:TOKEN"
```
Lote de prueba: un hábito ficticio con id `999999999` y dos filas del mismo día.
```powershell
$h = @{ id=999999999; nombre='PRUEBA'; categoria_id=0; fecha_inicio='2027-01-01'; frecuencia='DIARIA'; tipo_objetivo='FRECUENCIA'; veces_por_dia=1; es_compuesto_por_tareas=$false; criterio_cumplimiento_tareas='TODAS'; objetivo_racha_semanas=4; recordatorios_activos=$false; alerta_activada=$false; icono='favorite'; color_hex='#FF0000'; activo=$true; pausado=$false; puede_superar_100=$false; tipo_medicion='BINARIO'; dificultad=3; ube_activo=$false; orden=0; archivado=$false }
$r = { param($v, $n) @{ tabla='habitos_registros'; accion='upsert'; cliente_en='2027-01-01T10:00:00Z'; datos=@{ habito_id=999999999; fecha='2027-01-01'; valor_progreso=$v; completado=$true; valor_decimal=0; id_local=$n } } }
@{ ops = @( @{ tabla='habitos'; accion='upsert'; cliente_en='2027-01-01T10:00:00Z'; datos=$h }, (& $r 1 1), (& $r 2 2) ) } | ConvertTo-Json -Depth 6 | Set-Content "$env:TEMP\lote.json"
```
Enviarlo **dos veces** (ambas deben responder `"aplicadas":3,"rechazadas":[]`):
```powershell
curl.exe -s -X POST "$API/api/habitos/cambios" -H "Authorization: Bearer $env:TOKEN" -H "Content-Type: application/json" --data-binary "@$env:TEMP\lote.json"
```
Comprobar que hay **un solo** registro, con `valor_progreso` 2:
```powershell
curl.exe -s "$API/api/habitos/registros?desde=2027-01-01&hasta=2027-01-01" -H "Authorization: Bearer $env:TOKEN"
```
Método no permitido (debe dar `405`):
```powershell
curl.exe -s -i -X DELETE "$API/api/habitos/registros" -H "Authorization: Bearer $env:TOKEN"
```
**Limpieza obligatoria antes de H3**, en el SQL Editor (borra solo la prueba y, en cascada, su registro):
```sql
DELETE FROM habitos WHERE usuario_id = 1 AND id = 999999999 AND nombre = 'PRUEBA';
```
```powershell
Remove-Item Env:TOKEN; Remove-Item "$env:TEMP\lote.json"
```

---

## 10. H3a: subida única desde Android

**Uso:** Hábitos → menú → «Gestión de hábitos» → «Copia y nube».

**Diferencias con el plan de la sección 5**
- La subida envía las filas directamente; la cola llega en H3b.
- Las filas de hábitos ya borrados (huérfanas) no se envían y se indican en la simulación.
- La verificación compara recuentos y, por hábito, días, completados, sumas y fechas extremas.
- La copia nueva se puede restaurar con la restauración de hábitos que ya existía.
- Los cambios posteriores a la subida los envía la sincronización (sección 11).

**Totales en Supabase** (compararlos con «Comprobar sin subir»):

```sql
SELECT usuario_id, tabla, count(*) AS filas FROM (
  SELECT usuario_id, 'categorias' AS tabla FROM habitos_categorias WHERE eliminado_en IS NULL
  UNION ALL SELECT usuario_id, 'habitos' FROM habitos WHERE eliminado_en IS NULL
  UNION ALL SELECT usuario_id, 'tareas' FROM habitos_tareas WHERE eliminado_en IS NULL
  UNION ALL SELECT usuario_id, 'versiones' FROM habitos_versiones WHERE eliminado_en IS NULL
  UNION ALL SELECT usuario_id, 'pausas' FROM habitos_pausas WHERE eliminado_en IS NULL
  UNION ALL SELECT usuario_id, 'registros' FROM habitos_registros WHERE eliminado_en IS NULL
  UNION ALL SELECT usuario_id, 'registros_tareas' FROM habitos_tareas_registros WHERE eliminado_en IS NULL
) t GROUP BY usuario_id, tabla ORDER BY usuario_id, tabla;
```

---

## 11. H3b: sincronización continua

Sustituye a la cola con triggers de la sección 4 (no se toca el esquema de Room). Solo se activa en un móvil que ya ha hecho la subida inicial.

**Detección.** Un `FileObserver` sobre `tareas_db` cubre todas las escrituras (ViewModel, importaciones, restauraciones, cascadas). Tras 2 s sin cambios se leen las 7 tablas con el mapeo de H3a y se compara la huella de cada fila con la última encolada. Lo nuevo o distinto es un guardado; lo que falta, un borrado. Una escritura que falla en Room no produce nada.

**Cola** (`files/habitos_sincro.json`). Una operación por fila: tabla, clave del servidor, id de Room, guardar o borrar y `cliente_en` (hora de detección, segundos después de la acción). La clave es la del servidor y no solo el id de Room porque registros y versiones se identifican por día, y una fila borrada ya no se puede consultar.

**Envío.** `EnvioHabitosWorker`, 5 s después del último cambio, al abrir la app y al volver la red. Envía la fila tal como está en ese momento. Cada lote confirmado sale de la cola. Las filas rechazadas se apartan con su motivo y solo se reintentan si cambian. Un 401 pausa el envío hasta que haya un token nuevo.

**Reconciliación.** `ReconciliacionHabitosWorker`: una vez al activarse y después a diario (con red y sin batería baja). Lee todo el servidor y compara fila a fila, porque los recuentos de H3a no detectan una edición.

**Borrados masivos.** Si desaparecen todos los hábitos o más de la mitad de las filas (y más de 50), no se borra nada en la nube hasta confirmarlo en «Copia y nube».

**Comprobaciones en Supabase**

```sql
-- Últimos registros recibidos (desmarcar deja completado = false; «Eliminar registro» rellena eliminado_en)
SELECT h.nombre, r.fecha, r.valor_progreso, r.completado, r.eliminado_en, r.actualizado_en
FROM habitos_registros r JOIN habitos h ON h.usuario_id = r.usuario_id AND h.id = r.habito_id
ORDER BY r.actualizado_en DESC LIMIT 10;

-- Hábito de prueba (crear, editar, borrar)
SELECT id, nombre, descripcion, eliminado_en, actualizado_en
FROM habitos WHERE nombre LIKE 'ZZPRUEBA%' ORDER BY actualizado_en DESC;
```

---

## 12. H4: panel de la PWA

Sustituye a las pantallas propuestas en la sección 6 (no hay `/habitos/anual`: el mapa de 12 meses está en el detalle). Cálculos en `web/src/lib/habitos/calculo.js`; pruebas en `web/tests/habitos.test.js`, con los casos de `HabitoAlertaEvaluadorTest`.

### Reglas replicadas

| Cifra | Origen en Android |
|---|---|
| Porcentaje y rachas | `obtenerDesgloseHistorico` y `calcularRachaDesdeLista`: periodos cerrados con algún día activo; redondeo de Kotlin (la mitad al par) |
| % global | `datosCalculos`: peso `min(días de vida, 180) × dificultad`; en pausados decae a 0 en 180 días |
| Periodo en curso | Tarjeta de la vista Hoy (definición actual) |
| Crítico | `HabitoAlertaEvaluador`, sin la hora ni exigir que haya alerta; solo semanales y mensuales |

Particularidades de Android que se mantienen:
- El histórico semanal ignora `objetivo_porcentaje_dias`; la tarjeta y «crítico» sí lo usan.
- En Límite Máximo diario el histórico no mira `dias_semana`.
- `frecuencia`, `tipo_objetivo` y `tipo_medicion` son los actuales, no los de la versión.
- Los archivados no aparecen.

### Estado de un día
Lo calcula una sola función, `estadoDia` (`web/src/lib/habitos/calculo.js`), que usan la tarjeta, la mini-semana, el calendario y el detalle.

- En semanales y mensuales, un día sin registro se pinta en gris («sin actividad»). El rojo («no cumplido») se reserva para los diarios.
- Excepción: un día que supera un límite máximo sigue en rojo, sea cual sea la frecuencia.
- El estado de hoy depende del registro de hoy; el objetivo de la semana o del mes se indica aparte.
- «Parcial hoy» es el texto de un hábito por tareas con parte de ellas hechas hoy.

#### Semanas y meses en «Por hábito» (H6f)
Solo semanales y mensuales por veces o por cantidad; los diarios y los de límite máximo no cambian. Es solo dibujo: ningún cálculo cambia.

- Cada periodo cerrado se muestra con su **valor real** (hecho / objetivo, sin limitar): fallado si no llega al 100 %, cumplido si es el 100 %, superado si pasa.
- Gráfica: ámbar por debajo del 100 % (un 0 % deja un trazo en la base), el exceso en tono más oscuro, línea en el 100 %, eje hasta el 300 % como máximo (la barra recortada lleva su cifra). Un periodo sin ningún día activo sale rayado; uno partido por una pausa se juzga como lo hace el cálculo.
- La semana o el mes en curso no se dibuja; en «Ver datos» sale como «en curso».
- Mapa de calor: un día **con actividad** es verde si su periodo se cumplió, ámbar si no y verde claro si sigue abierto. En un periodo cerrado y no cumplido, los días sin actividad llevan un tinte ámbar muy suave, así que un periodo al 0 % también se ve. Los demás días sin actividad siguen en gris, y los días en pausa o fuera de periodo no cambian. La leyenda, el texto de cada celda y la columna «Periodo cumplido» de «Ver datos» lo recogen. Nunca rojo.
- Bajo la cifra de cumplimiento, una nota cuando en un hábito «sin tope» lo hecho de más compensa periodos flojos y el total supera el porcentaje de periodos cumplidos.

### Diferencias
- Android solo muestra el histórico completo. Con un rango distinto de «Todo», porcentaje y rachas usan solo los periodos que llegan al rango (enteros).
- El calendario y los gráficos son propios de la PWA.
- «Crítico» no depende de tener la alerta activada.
- Los diarios nunca son críticos.

## 13. H5: pestaña «Estadísticas»

Funciones puras en `web/src/lib/habitos/estadisticas.js`, sobre las reglas de la sección 12. El cumplimiento global es el mismo cálculo que en «Hoy». No hay rachas ni análisis por día de la semana.

### Mapa de calor
- Solo hábitos diarios (frecuencia actual), uno por cada día del rango. Cuenta `estadoDia`: cumplido (o «cumplido sin registro») sobre aplicables.
- No son aplicables los días anteriores al alta, en pausa o fuera de `dias_semana` (en Límite Máximo diario, como en el histórico, `dias_semana` no se mira).
- Niveles: 0 %, menos del 50 %, 50–74 %, 75–99 % y 100 %. Un día sin aplicables es neutro. Hoy se muestra como «en curso».

### Categorías y ranking
- Cada hábito aporta la media de sus periodos cerrados del mes (según la fecha de inicio del periodo). La categoría se pondera como el cumplimiento global (dificultad, antigüedad y decaimiento en pausa, con los pesos de hoy).
- El ranking ordena por el porcentaje de la tarjeta. Sin periodos cerrados, al final y sin cifra.

### Tendencia
- Los últimos 30 días (hasta ayer) frente a los 90 anteriores. No depende del rango.
- Un periodo pertenece al tramo en el que termina; se puntúa con `porcentaje`.
- Sube o baja a partir de 5 puntos. Se excluye el hábito con menos de 14 días aplicables, o sin periodos cerrados, en alguno de los dos tramos.

### Comparativas
- Semana y mes en curso frente al anterior, solo días terminados (hasta ayer) y hasta el mismo día en ambos. El lunes o el día 1 no hay comparativa.
- Diarios: media de sus días; cumplido si lo están todos los aplicables.
- Semanales y mensuales: avance hasta ese día sobre el objetivo entero (`periodoActual`); cumplido si ya lo alcanzó. Los mensuales no entran en la comparativa semanal.
- Semanales en la comparativa mensual: las semanas que empiezan dentro del tramo; cumplido si todas alcanzaron el objetivo.
- El global de cada tramo se pondera como el cumplimiento global.

### Pausas
- Días del rango cubiertos por una pausa, pausas que lo tocan y, si sigue en pausa, desde cuándo.

### Datos
Al abrir la pestaña se asegura un histórico de 120 días (para la tendencia). Con el rango inicial de 12 meses ya está cargado.

## 14. H6: pestaña «Por hábito» y retoques de Estadísticas

Funciones puras en `web/src/lib/habitos/porHabito.js` y `ejes.js`. El cumplimiento es el de la tarjeta de «Hoy»; la pestaña no lo recalcula.

### Periodo
Los mensuales van por mes; los semanales y los diarios, por semana. En los diarios, una semana agrupa sus días y solo cuenta cuando ha terminado.

### Cifras
- **Cantidad:** total registrado en el rango (incluido hoy); media, mejor (máximo) y peor periodo sobre los periodos cerrados que llegan al rango; días con registro.
- **Sí/no y veces:** en los diarios, días cumplidos y fallados; en semanales y mensuales, veces hechas y las que faltaron para el objetivo (lo hecho de más no resta). Periodos cumplidos de totales y su porcentaje.
- **Límite máximo:** media y máximo por periodo, límite actual y periodos por encima del límite. En un límite diario, la semana cuenta como superada si algún día lo superó.

### Comparativa y tendencia
Las mismas reglas de la sección 13 aplicadas a un solo hábito, con lo registrado en cada tramo. El avance de un límite máximo no pasa del 100 % (también en la comparativa global).

### Historial
Sin versiones, se usa el objetivo actual. Si la primera versión es posterior al alta, antes de ella se aplica esa versión, la más antigua. Las pausas son [inicio, fin): se muestra como fin el último día en pausa.

### Mapas de calor
- Un bloque por mes, con las semanas en columnas (lunes arriba). El nombre del mes va donde empieza su bloque, con el año en el primero y en enero; si el primer bloque es demasiado estrecho no se escribe.
- Hoy se pinta solo con borde («en curso»), salvo que el hábito esté en pausa o ese día no toque.

### Gráficas de barras
Eje con 0, la mitad y el máximo. En las mensuales, una etiqueta por barra (inicial si no cabe) y el año cuando cambia.

### Colores de categoría
Variables `--hb-cat-1` a `--hb-cat-8` del tema, asignadas por el orden de las categorías. No son los colores que las categorías tienen en la app.

### Periodos de los extremos (H6c)
En las cifras por periodo (media, mejor, peor, cumplidos de totales y, en semanales y mensuales, veces hechas y falladas) un periodo cuenta solo si ha terminado y no tiene días con datos anteriores al rango. La semana o el mes en que empieza el hábito cuenta si empezó dentro del rango. Sin ningún periodo se muestra «—». El total registrado, los días con registro y los días cumplidos o fallados de un diario son del rango y no cambian.

El cumplimiento no cambia: sigue contando entero el periodo en que empieza el rango, igual que la tarjeta de «Hoy». Las gráficas lo muestran y avisan de que ese extremo es parcial. En los diarios, la primera barra suma solo los días del rango.

