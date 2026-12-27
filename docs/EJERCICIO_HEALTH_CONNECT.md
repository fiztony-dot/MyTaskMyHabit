# Ejercicio desde Amazfit vía Health Connect: análisis (E0)

Estado: **solo análisis** (27 dic 2026). No se ha cambiado código, SQL, Worker, móvil, emulador ni datos. Los ejemplos son inventados.

Camino de los datos: reloj → Zepp → Health Connect → MyTaskMyHabit (Android) → Room → Supabase → PWA. Como en hábitos, **Android es el único que lee y escribe; la PWA solo muestra**. Sueño y marcado automático de hábitos quedan fuera.

Cómo leer las afirmaciones:

| Marca | Significa |
|---|---|
| **[doc]** | Está en la documentación oficial de Android (enlaces en el anexo), consultada el 27 dic 2026 |
| **[repo]** | Visto en el código de este proyecto |
| **[móvil]** | Comprobado por el usuario en su móvil |
| **[supuesto]** | No comprobado. Hay que verificarlo antes de depender de ello |

## Resumen y recomendación

1. Es viable sin tocar las tablas de hábitos ni de tareas: tablas nuevas, cola propia y endpoints propios.
2. **Obliga a subir `compileSdk` de 35 a 36**: la librería estable lo exige ([doc], [repo]).
3. A diferencia de H3b, **la nube nunca borra por ausencia**. Health Connect no garantiza el histórico (tras reinstalar solo se leen unos 30 días), así que que algo falte en Room no significa que se haya borrado. Solo se borra ante un aviso de borrado de Health Connect.
4. Antes de construir E1 hay que mirar varias cosas en el móvil (sección 2.3). La más dudosa es la **frecuencia cardíaca en reposo**: no está entre los datos que se han visto llegar de Zepp.
5. Conviene empezar pronto: lo anterior a 30 días antes de conceder el permiso solo se puede leer con un permiso aparte.

---

## 1. Qué ofrece Health Connect

### 1.1 Versiones

| Elemento | Requisito | Fuente |
|---|---|---|
| Android 14+ (API 34) | Health Connect viene en el sistema | [doc] |
| Android 9 a 13 (API 28–33) | App «Health Connect» de Google Play | [doc] |
| Librería `androidx.health.connect:connect-client` | Estable **1.1.0** (8 oct 2025); la documentación usa en sus ejemplos 1.2.0-alpha06 | [doc] |
| Compilación | 1.1.0 y posteriores: `compileSdk 36` y AGP ≥ 8.9.1 | [doc] |
| Proyecto hoy | `minSdk 26`, `targetSdk 35`, `compileSdk 35`, AGP 8.13.2, Kotlin 2.1.0 | [repo] |

Propuesta: librería **1.1.0** (no la alpha), subir `compileSdk` a 36 y mantener `minSdk 26`; por debajo de Android 9, ocultar «Ejercicio». Que 1.1.0 compile con Kotlin 2.1.0 es [supuesto].

### 1.2 Registros que usaremos

| Registro | Qué aporta | Cómo se lee |
|---|---|---|
| `ExerciseSessionRecord` | Tipo, inicio, fin, zona horaria, título, notas, segmentos y vueltas | Lectura de registros y avisos de cambios |
| `ExerciseSegment` (dentro de la sesión) | Inicio, fin, tipo, repeticiones, peso | Viene con la sesión |
| `StepsRecord` | Pasos | Agregado diario |
| `DistanceRecord` | Distancia (`DISTANCE_TOTAL`) | Agregado sobre el intervalo de la sesión |
| `ActiveCaloriesBurnedRecord`, `TotalCaloriesBurnedRecord` | Calorías | Igual |
| `HeartRateRecord` | `BPM_AVG`, `BPM_MAX` | Igual |
| `RestingHeartRateRecord` | Frecuencia en reposo | Agregado diario |

**La sesión no trae distancia, calorías ni frecuencia cardíaca** [doc]: son registros aparte que se cruzan por el intervalo de la sesión.

| Constante | Valor |
|---|---|
| Sesión: natación en piscina / aguas abiertas | 74 / 73 |
| Sesión: caminata / carrera / bici | 79 / 56 / 8 |
| Sesión: entrenamiento de fuerza / halterofilia / otro | 70 / 81 / 0 |
| Segmento: pausa / descanso | 39 / 44 |
| Segmento: natación en piscina | 62 |

### 1.3 Permisos

Todos empiezan por `android.permission.health.` [doc].

| Permiso | Para | ¿Pedirlo? |
|---|---|---|
| `READ_EXERCISE` | Sesiones y segmentos | Sí |
| `READ_STEPS` | Pasos | Sí |
| `READ_DISTANCE` | Distancia | Sí |
| `READ_ACTIVE_CALORIES_BURNED`, `READ_TOTAL_CALORIES_BURNED` | Calorías | Sí |
| `READ_HEART_RATE` | Frecuencia media y máxima | Sí |
| `READ_RESTING_HEART_RATE` | Reposo | Sí, si la comprobación 5 de 2.3 da datos |
| `READ_HEALTH_DATA_IN_BACKGROUND` | Leer con la app cerrada | Sí, opcional: sin él se lee al abrir |
| `READ_HEALTH_DATA_HISTORY` | Leer más allá de los 30 días | Sí, opcional |

No se piden velocidad, desnivel ni rutas (`READ_EXERCISE_ROUTE`): no se usan.

- **Segundo plano:** sin el permiso, la lectura solo es fiable con la app en primer plano [doc]. Antes de pedirlo hay que comprobar `FEATURE_READ_HEALTH_DATA_IN_BACKGROUND`, que puede no estar disponible (en Android 13 o anterior faltan las funciones ligadas al sistema) [doc].
- **Histórico:** sin el permiso se puede leer desde 30 días antes de la **primera** concesión. Lo posterior sigue siendo legible; no es una ventana móvil. Al desinstalar se revocan todos los permisos y la cuenta vuelve a empezar [doc].
- El usuario puede revocar permisos en cualquier momento: comprobarlos antes de cada lectura [doc].
- Que el diálogo deje de aparecer tras dos rechazos es [supuesto]; en ese caso habría que abrir los ajustes de Health Connect.

### 1.4 Qué exige Google

| Requisito | App publicada en Google Play | App personal instalada directamente |
|---|---|---|
| Actividad que explica los permisos (`ACTION_SHOW_PERMISSIONS_RATIONALE` para ≤ 13; `activity-alias` con `VIEW_PERMISSION_USAGE` y categoría `HEALTH_PERMISSIONS` para 14+) | Obligatoria [doc] | **Incluirla igual**: es parte de la integración técnica [supuesto: sin ella el diálogo no funciona] |
| `<queries>` con `com.google.android.apps.healthdata` | Obligatorio [doc] | Igual |
| Política de privacidad pública | Obligatoria, la misma que muestra la actividad [doc] | Basta el texto en la actividad [supuesto] |
| Declaración de apps de salud y sección de seguridad de datos en Play Console | Obligatorias, con justificación por tipo de dato [doc] | No aplican: no hay ficha en Play |

La documentación consultada **no dice expresamente** que una app instalada directamente pueda usar los permisos sin declaración. Es [supuesto] y es lo primero que E1 debe probar en el móvil.

---

## 2. Qué sabemos y qué falta saber del Amazfit Balance 2 XT

### 2.1 Comprobado [móvil]

- Zepp escribe en Health Connect, en un solo sentido.
- Health Connect recibe de Zepp: ejercicio, pasos, distancia, velocidad, desnivel ganado, calorías activas y totales, y frecuencia cardíaca.
- Una natación en piscina de 31 minutos aparece como «Natación en piscina», origen Zepp, con segmentos que alternan «Natación en piscina» y «Pausa».

### 2.2 Supuesto, sin comprobar

- Que la natación traiga distancia en metros y frecuencia cardíaca en el mismo intervalo.
- Qué tipo llega para fuerza, caminata y el resto de actividades.
- Que Zepp escriba frecuencia cardíaca en reposo.
- Qué hace Zepp al resincronizar: actualizar la misma sesión, o borrar y crear otra.
- Cuánto tarda un entrenamiento en aparecer y si exige abrir Zepp.
- Nombre de paquete de Zepp (se leerá del origen de los datos).
- Número de largos y estilo de nado: no contar con ellos.

### 2.3 Comprobaciones en el móvil (antes de E1)

En Health Connect → «Datos y acceso» (los nombres de menú pueden variar según la versión de Android):

| # | Qué mirar | Anotar |
|---|---|---|
| 1 | Actividad → Distancia, el día de la natación | ¿Hay entradas de Zepp entre el inicio y el fin? ¿Suman los metros que muestra Zepp? |
| 2 | Constantes vitales → Frecuencia cardíaca, mismo intervalo | ¿Hay muestras durante la natación? ¿Cada cuánto? |
| 3 | Actividad → Ejercicio, tras una sesión de fuerza | Nombre del tipo y si trae segmentos |
| 4 | Lo mismo tras una caminata y tras cada otra actividad habitual | Nombre del tipo («Otro» también es un resultado) |
| 5 | Constantes vitales → Frecuencia cardíaca en reposo | ¿Hay un valor por día con origen Zepp? |
| 6 | Un entrenamiento largo (más de 1 h) | ¿Sale como una sola sesión o partido? ¿Calorías y distancia completas? |
| 7 | Abrir la natación y revisar sus segmentos | ¿Cubren toda la sesión? ¿Las pausas coinciden con los descansos? |
| 8 | Pasos de un día | ¿Qué orígenes hay (Zepp, móvil, Google Fit)? |
| 9 | Prioridad de apps en «Actividad» | ¿Está Zepp la primera? |
| 10 | Borrar o editar un entrenamiento de prueba en Zepp y sincronizar | ¿Cambia o desaparece en Health Connect? |
| 11 | Tras entrenar, sin abrir Zepp | ¿Aparece solo? ¿Cuánto tarda? |
| 12 | Ajustes del teléfono | Versión de Android y marca |

---

## 3. Lectura sin duplicados ni pérdidas

### 3.1 Pasos con varias fuentes

- Usar `aggregateGroupByPeriod` por días sobre `StepsRecord.COUNT_TOTAL`. **Nunca sumar registros sueltos**: móvil y reloj contarían dos veces.
- Health Connect elimina solapamientos solo en actividad y sueño, según la prioridad de apps que elige el usuario; la app no puede cambiarla [doc]. Hay que poner Zepp primero (comprobación 9).
- No filtrar por el origen `android` para los pasos del móvil: desde junio de 2026 llegan con un nombre sintético por dispositivo [doc]. El agregado sin filtro no depende de ello.
- Un día sin datos no devuelve grupo [doc]: es «sin datos», no cero pasos.

### 3.2 Identificadores y origen

| Campo de `metadata` | Uso |
|---|---|
| `id` | Resolver los avisos de borrado, que solo traen este id [doc] |
| `dataOrigin.packageName` | Saber quién escribió; filtrar las métricas de una sesión a su mismo origen |
| `lastModifiedTime` | Saber si una sesión cambió |
| `clientRecordId`, `clientRecordVersion` | Guardarlos si vienen; que Zepp los rellene es [supuesto] |

**Clave de una sesión: `(origen, inicio)`**, no el `id`. Así una sesión que Zepp borre y vuelva a escribir, o que llegue con otro id en un móvil nuevo, no se duplica. El `id` queda como columna indexada. Límite: si cambia la hora de inicio es otra sesión, y la antigua solo se va con su aviso de borrado.

Si dos apps registran el mismo entrenamiento habrá dos sesiones. Propuesta: importar solo las del origen elegido (por defecto Zepp).

### 3.3 Lectura incremental

| Dato | Método | Por qué |
|---|---|---|
| Sesiones | Token de cambios solo de `ExerciseSessionRecord` | Da altas, cambios y borrados. Se recomienda un token por tipo [doc] |
| Métricas de sesión | Recalcular las de los últimos 7 días en cada lectura | Distancia y pulso pueden llegar después que la sesión [supuesto] |
| Pasos y reposo | Recalcular el agregado de los últimos 7 días, y desde la última lectura correcta si hace más | Un borrado solo trae el id, sin día: con agregados es más simple recalcular |

Con los cambios: recorrer mientras `hasMore`, aplicar primero las altas y después los borrados (por `id`; si la fila ya tiene otro `id`, no hacer nada) y **guardar `nextChangesToken` solo después** de confirmar la transacción de Room. Repetir una página no duplica.

### 3.4 Token caducado

El token caduca si no se usa en unos 30 días y se detecta con `changesTokenExpired` [doc].

1. Pedir un token nuevo **antes** de releer, para no perder lo que entre durante la relectura.
2. Releer desde la última lectura correcta menos 7 días (o hasta donde se pueda).
3. Insertar o actualizar por `(origen, inicio)`.
4. Marcar como borradas las sesiones del intervalo releído que ya no estén, **solo** si la relectura terminó entera, con permiso, y el intervalo es legible con seguridad. Si faltan más de 5 o más de la mitad, no borrar y avisar.

### 3.5 Primera importación

1. Pedir permisos, incluido el de historial.
2. Leer hacia atrás por bloques de un mes, paginando (`pageToken`; 1.000 por página por defecto [doc]). Sin historial, desde hoy menos 30 días.
3. Hay cuotas de lectura, más estrictas en segundo plano [doc]: hacer la primera importación con la app abierta, guardando el avance por bloque para reanudar.
4. Mostrar «datos desde el …». Cuánto conserva Health Connect y desde cuándo ha escrito Zepp es [supuesto]; si Zepp tiene más histórico, traerlo queda fuera.

---

## 4. Modelo de datos en Room (propuesta)

Migración **33 → 34**: solo `CREATE TABLE` y `CREATE INDEX`. No toca ninguna tabla actual. Debe probarse sobre una copia real de la base.

| Tabla | Clave primaria | Columnas | Índices |
|---|---|---|---|
| `ejercicio_sesiones` | `(origen, inicioMs)` | `hcId`, `finMs`, `desfaseSeg`, `fecha` (local), `tipo` (número de Health Connect), `titulo`, `duracionSeg`, `activoSeg`, `distanciaM`, `kcalActivas`, `kcalTotales`, `fcMedia`, `fcMaxima`, `modificadoMs`, `eliminadoMs` | `hcId`, `fecha`, `(tipo, fecha)` |
| `ejercicio_segmentos` | `(origen, inicioSesionMs, indice)` | `inicioMs`, `finMs`, `tipo`, `repeticiones` | La clave; FK a la sesión con `CASCADE` |
| `ejercicio_pasos_diarios` | `fecha` | `pasos`, `distanciaM`, `objetivo`, `actualizadoMs` | — |
| `ejercicio_fc_reposo` | `fecha` | `bpm`, `actualizadoMs` | — |

- Los valores que falten son `null`, nunca 0.
- `duracionSeg` = fin − inicio. `activoSeg` = duración menos pausas (39) y descansos (44).
- `fecha` se calcula con el desfase de la propia sesión, así un viaje no cambia el día.
- Borrado lógico (`eliminadoMs`): permite propagarlo a la nube de forma explícita.
- Al actualizar una sesión se sustituyen todos sus segmentos en la misma transacción. Usar `UPDATE`/`INSERT`, **no `REPLACE`** (lección de H8).
- El token de cambios y el estado de la lectura van fuera de Room (DataStore), como en H3b: restaurar una copia de la base no debe traer un token antiguo.
- H7 propone órdenes con ids negativos, sin migración; si cambiara a una opción con migración, hay que coordinar el número de versión.

Ejemplo inventado: sesión tipo 74, 20:00–20:30, 900 m, pulso medio 120, segmentos `62 · 39 · 62`.

---

## 5. Modelo de datos en Supabase (propuesta)

Fichero nuevo `server/migrations/014_ejercicio.sql`, idempotente y aplicado a mano en `clpowitmhoibiuszetpg`. Mismo patrón que `013_habitos.sql` [repo].

Columnas comunes: `usuario_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE`, `cliente_en`, `actualizado_en`, `eliminado_en`.

| Tabla | Clave primaria | Columnas propias | Índices |
|---|---|---|---|
| `ejercicio_sesiones` | `(usuario_id, origen, inicio)` | `fin`, `desfase_seg`, `fecha`, `tipo`, `titulo`, duraciones, distancia, calorías, pulso, `segmentos JSONB` | `(usuario_id, fecha)`, `(usuario_id, actualizado_en)` |
| `ejercicio_pasos_diarios` | `(usuario_id, fecha)` | `pasos`, `distancia_m`, `objetivo` | `(usuario_id, actualizado_en)` |
| `ejercicio_fc_reposo` | `(usuario_id, fecha)` | `bpm` | `(usuario_id, actualizado_en)` |

- **Segmentos en una columna JSON de la sesión**, no en tabla aparte: se sustituyen enteros, una sola operación, sin huérfanos.
- **RLS:** activado, sin políticas, `REVOKE ALL` a `anon` y `authenticated`; solo entra `service_role` desde el Worker, que impone `usuario_id` a partir del JWT. No hay políticas por usuario en la base: el aislamiento lo hace el Worker, como en hábitos.
- **Función** `ejercicio_aplicar_cambios(usuario, ops)`: upsert por clave, ignora `cliente_en` más antiguo, borrado lógico y errores por operación solo con código.
- **Worker** (`src/ejercicio.js`): `POST /api/ejercicio/cambios` (lotes de máximo 500 operaciones y 512 KB, validación estricta, máximo 1.000 segmentos por sesión) y `GET /api/ejercicio/sesiones` y `/diario` con `desde`, `hasta` y páginas.
- **Hora del cliente:** `cliente_en` es la hora en que Android detectó el cambio. Hay un solo escritor, así que sirve para descartar reenvíos viejos.

---

## 6. Sincronización

Se reutiliza el diseño de H3b con componentes propios (`ejercicio_sincro.json`, workers y endpoints distintos), sin modificar los de hábitos.

| Pieza | H3b (hábitos) | Ejercicio |
|---|---|---|
| Detector | `FileObserver` sobre `tareas_db` | **No hace falta vigilante**: solo escribe el importador, que al terminar compara huellas y encola. Se repite al abrir la app, por si se cortó entre Room y la cola |
| Cola | Última operación por fila | Igual, con la clave del servidor |
| Envío | WorkManager con red, lotes, espera creciente, pausa con 401 | Igual |
| Borrados | Lo que falta en Room se borra | **Solo filas con `eliminadoMs`**. La ausencia nunca borra |
| Reconciliación | Diaria: sube y borra para igualar | Diaria o semanal: reenvía lo que falte o difiera; **no borra** lo que solo está en la nube |
| Borrados masivos | Retenidos hasta confirmar | Igual |

Lectura: al abrir «Ejercicio», con un botón «Actualizar» y, con permiso de segundo plano, cada pocas horas con WorkManager. En móviles con ahorro agresivo (Xiaomi y similares) puede retrasarse [supuesto].

| Situación | Qué pasa |
|---|---|
| Health Connect desinstalado, desactivado o sin actualizar | `getSdkStatus` lo indica [doc]; aviso en pantalla. No se borra nada |
| Permiso revocado | Se deja de leer ese tipo y se muestra «Falta permiso». Un tipo sin permiso no sobrescribe valores guardados con `null` |
| Zepp deja de escribir | La pantalla muestra la fecha del último dato; aviso si pasan varios días |
| Zepp reescribe una sesión con el mismo inicio | Actualiza la fila; no duplica |
| Zepp borra y crea otra con distinto inicio | El aviso de borrado marca la antigua; la nueva entra como alta |
| App reinstalada o móvil nuevo | Room vacío; la nube conserva todo y la PWA lo sigue mostrando. Android solo vuelve a ver lo que Health Connect permita. No hay descarga en estas fases |
| Restaurar o importar la base entera | Las tablas de ejercicio vuelven a ese momento. Borrar el token y releer. Lo que solo esté en la nube no se toca |

---

## 7. Android mínimo

Pantalla «Ejercicio»:

- Lista de los últimos 30 entrenamientos: tipo, fecha, duración, distancia, calorías y pulso medio.
- Pasos de hoy y objetivo diario editable.
- Estado: última lectura, «datos desde», pendientes de subir y errores sin datos personales.
- Botones «Conceder permisos», «Actualizar» y «Abrir Health Connect».
- Actividad que explica qué se lee y para qué.

**No incluye:** gráficos ni análisis, edición o alta manual, escritura en Health Connect, rutas o mapas, sueño, notificaciones, widgets ni relación con hábitos.

---

## 8. Panel en la PWA (esbozo)

Aplicación «Ejercicio» junto a Hábitos, solo lectura, con el estilo «Vivo» y gráficos en SVG propio.

| Bloque | Contenido |
|---|---|
| Resumen | Entrenamientos, tiempo, distancia y calorías del rango |
| Por semana y mes | Barras de número y tiempo, apiladas por tipo |
| Por tipo | Reparto, media de duración y distancia |
| Natación | Duración, metros, tiempo nadando y en pausa, tramos y descansos por sesión; ritmo por 100 m solo si hay distancia |
| Pasos | Barras diarias con línea de objetivo, media y días cumplidos |
| Mapa de calor | 12 meses, por minutos de ejercicio o por pasos |
| Tendencias | Últimos 30 días frente a los 90 anteriores; pulso en reposo si hay datos |

Convenciones de hábitos:

- Rangos **30 / 90 / 12 meses / Todo**.
- Medias, mejor, peor y «objetivo cumplido» solo con **periodos cerrados y enteros**; el periodo en curso se muestra como «en curso».
- **Días sin actividad en gris**, no en rojo. Un día sin datos de pasos es «sin datos», distinto de 0.
- Nada antes del primer dato cuenta como día sin actividad.
- Un valor que falte se muestra como «—».
- En «Todo», avisar de que el histórico empieza en la primera importación.

---

## 9. Relación con los hábitos (solo análisis)

**Recomendación: no hacerlo en esta fase.**

Para marcar solo «Pasos» o «Natación» haría falta una tabla de vínculos (hábito ↔ métrica o tipo de sesión, con unidad y conversión), una regla sobre marcas manuales y un componente que escribiera en `habitos_historial` con las mismas reglas que las pantallas.

| Riesgo | Detalle |
|---|---|
| Pisar el histórico | Un dato automático podría sustituir una marca o corrección manual; los registros no guardan su origen |
| Reescribir el pasado | La primera importación o una relectura cambiarían porcentajes y rachas ya calculados |
| Datos tardíos | El reloj sincroniza horas después: periodos cerrados cambiarían y las alertas avisarían antes de tiempo |
| Borrados | Si Zepp borra una sesión, ¿se desmarca? |
| Sincronización | H3b subiría cada cambio y los borrados podrían activar el freno de borrados masivos |

Alternativa sin riesgo para más adelante: que la PWA **muestre juntos** el hábito y el dato del reloj, sin escribir nada.

---

## 10. Privacidad y seguridad

| Dónde | Qué hay | Quién puede leerlo |
|---|---|---|
| Health Connect | Los originales | Apps con permiso |
| Room y cola en el móvil | Resúmenes y segmentos | La app (y sus copias) |
| Supabase | Lo mismo, con borrado lógico | El Worker con `service_role`; quien administre el proyecto |
| PWA | Lo que descarga | Quien tenga la sesión |

Puntos a resolver:

- **Copia automática de Android:** `allowBackup="true"` y reglas de ejemplo sin exclusiones [repo]: la base probablemente se copia a Google Drive [supuesto], y con ella los datos de salud.
- **Copias de la app:** la copia completa y la exportación de la base incluirán las tablas de ejercicio [repo]. Son ficheros sin cifrar.
- **Caché de la PWA:** el service worker guarda las respuestas de la API (`web/src/sw.js`) [repo]. Excluir `/api/ejercicio` de esa caché.
- **Token:** dura 365 días y es igual en Android y PWA; quien lo tenga lee y escribe.
- **Cierre de cuenta:** no he encontrado ninguna función para cerrarla. Borrando a mano la fila de `usuarios` caen en cascada las tablas de ejercicio; los datos del móvil, Health Connect, las copias exportadas y las copias de Supabase se borran aparte.
- **Borrado lógico:** las filas borradas siguen en la base. Si se quiere borrar de verdad todo el ejercicio, hará falta un paso explícito.
- **Logs:** solo recuentos y tipo de error, en Android y en el Worker. Nunca fechas, valores, tipos de actividad ni cuerpos de petición.
- **Repositorio:** pruebas solo con datos inventados.

---

## 11. Plan por fases

| Fase | Alcance | Riesgo | Aceptación |
|---|---|---|---|
| Previa | Comprobaciones de 2.3 | Ninguno | Tabla rellenada |
| **E1a** Prueba de acceso | `compileSdk 36`, librería, actividad de permisos, leer y mostrar recuentos | Medio (compilación; permisos fuera de Play) | La app actual sigue igual y Health Connect concede los permisos en el móvil real |
| **E1b** Android | Room 34, importador, pantalla mínima. Sin nube | Medio (migración sobre datos reales) | Actualiza sin perder hábitos ni tareas; repetir la importación no cambia recuentos; cifras iguales a Zepp en una muestra |
| **E2a** Worker y SQL | `014_ejercicio.sql` y endpoints, sin clientes | Bajo | Pruebas de Node; repetir un lote no duplica; `anon` sin acceso |
| **E2b** Envío Android | Cola, workers y reconciliación | Medio | Sin red se sube después; revocar permisos no borra nada |
| **E3** PWA | Panel de la sección 8 | Bajo | Cifras iguales a Android en una muestra; caché excluida |

**Orden:** Previa → E1a → E1b → E2a → E2b → E3. E1a puede adelantarse y empezar a acumular datos pronto. E2a puede ir en paralelo con E1b, y E3 con datos inventados en paralelo con E2b.

**Convivencia con la gestión de hábitos desde la PWA (H7/H8):**

- **Ficheros compartidos:** `AppDatabase.kt`, `AndroidManifest.xml`, la navegación (`MiApp.kt`), `task-worker/src/index.js` y las rutas de la PWA. Un solo agente en Android a la vez.
- Al redactar esto había cambios de notificaciones de tareas sin commitear en `AndroidManifest.xml`, `MainActivity.kt` y `MiApp.kt`: cerrarlos antes de E1.
- **Detector de H3b:** vigila todo `tareas_db`, así que cada importación lo despertará. Releerá las 7 tablas, no encontrará cambios y no encolará nada: cuesta algo de batería. Importar en **una transacción por lote** reduce los despertares. No añadir las tablas de ejercicio a su mapeo.
- **Números de SQL y de Room:** reservar `014` y la versión 34, o renumerar si H7 llega antes.
- **Copias de H8:** las de hábitos (JSON de 7 tablas) no cambian. Las de la base entera incluirán ejercicio; una copia de la versión 34 no se podrá abrir con una app anterior.

---

## 12. Preguntas para el usuario

| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Tablas en `tareas_db` (versión 34) o en una base aparte `salud_db`? | **Base aparte**: no despierta el detector de hábitos, se puede excluir de la copia de Android, restaurar hábitos no retrocede el ejercicio y no hay migración sobre el histórico. El modelo de la sección 4 sirve igual (sería su versión 1). Si prefieres una sola base, versión 34 como está descrito |
| 2 | ¿Pedimos historial y segundo plano? | Sí, los dos, y que la app funcione sin ellos |
| 3 | ¿Excluimos los datos de salud de la copia automática de Android? | Sí. Con base aparte no afecta a hábitos ni tareas; la nube ya es la copia |
| 4 | ¿Solo sesiones de Zepp o de cualquier app? | Solo Zepp al principio; los pasos, agregados con Zepp como prioridad |
| 5 | ¿Objetivo de pasos? | Uno fijo editable en Android, guardado con cada día para no reinterpretar el pasado. El valor lo eliges tú |
| 6 | ¿Subimos la frecuencia en reposo si Zepp no la escribe? | No calcularla por nuestra cuenta; dejarla fuera hasta que haya datos |
| 7 | ¿Guardamos muestras de pulso para dibujar la curva de cada sesión? | No: solo media y máxima |
| 8 | ¿Qué otras actividades haces, además de natación, fuerza y caminata? | Para darles nombre e icono; las demás se muestran como «Otro» |

---

## Anexo: fuentes

Consultadas el 27 dic 2026, en `developer.android.com/health-and-fitness/`:

- `health-connect/get-started`, `availability`, `data-types`, `read-data`, `aggregate-data`, `sync-data`, `features/steps`
- `guides/health-connect/publish/declare-access`, `guides/health-connect/plan/rate-limiting`

Además: `developer.android.com/jetpack/androidx/releases/health-connect`; referencia de `ExerciseSessionRecord`, `ExerciseSegment`, `ChangesResponse`, `DistanceRecord`, `HeartRateRecord` y `RestingHeartRateRecord` en `developer.android.com/reference/kotlin/androidx/health/connect/client/`; y `support.google.com/googleplay/android-developer/answer/12991134`.

Discrepancias vistas en la documentación: el `minSdk` de la librería figura como 26 en la guía y 24 en las notas de 1.2.0-alpha05 (no afecta: el proyecto usa 26). Las guías se contradicen sobre leer en segundo plano sin el permiso específico; aquí se asume que hace falta. Los nombres de las métricas de calorías y el de `StepsRecord` para agregados por día no se comprobaron en la referencia.
