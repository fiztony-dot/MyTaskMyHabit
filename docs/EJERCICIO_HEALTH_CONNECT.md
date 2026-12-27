# Ejercicio desde Amazfit vía Health Connect: análisis (E0)

Estado: análisis (E0) y prueba de acceso en el móvil real (E1a), 27 dic 2026. E1a añadió código Android que solo lee y no guarda nada; no se ha cambiado SQL, Worker ni PWA. Los ejemplos son inventados; los recuentos de 1.4 son los de la prueba. Lo implementado después está en las secciones 13 a 16.

Camino de los datos: reloj → Zepp → Health Connect → MyTaskMyHabit (Android) → Room → Supabase → PWA. Como en hábitos, **Android es el único que lee y escribe; la PWA solo muestra**. Sueño y marcado automático de hábitos quedan fuera. Las decisiones del usuario están en la sección 12.

Cómo leer las afirmaciones:

| Marca | Significa |
|---|---|
| **[doc]** | Está en la documentación oficial de Android (enlaces en el anexo), consultada el 27 dic 2026 |
| **[repo]** | Visto en el código de este proyecto |
| **[móvil]** | Comprobado por el usuario en su móvil |
| **[supuesto]** | No comprobado. Hay que verificarlo antes de depender de ello |

## Resumen y recomendación

1. Es viable sin tocar `tareas_db` (hábitos y tareas): **base nueva `salud_db`**, cola propia y endpoints propios.
2. **Obliga a subir `compileSdk` de 35 a 36**: la librería estable lo exige ([doc], [repo]).
3. A diferencia de H3b, **la nube nunca borra por ausencia**. Health Connect no garantiza el histórico (tras reinstalar solo se leen unos 30 días), así que que algo falte en Room no significa que se haya borrado. Solo se borra ante un aviso de borrado de Health Connect.
4. Antes de construir E1 hay que mirar varias cosas en el móvil (sección 2.3). La que más dudas daba, la **frecuencia cardíaca en reposo**, sí llega (1.4).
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

Propuesta: librería **1.1.0** (no la alpha), subir `compileSdk` a 36 y mantener `minSdk 26`; por debajo de Android 9, ocultar «Ejercicio». 1.1.0 compila con Kotlin 2.1.0 [repo] (comprobado en E1a, ya con `compileSdk 36`).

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
| `READ_RESTING_HEART_RATE` | Reposo | Sí: hay datos (1.4) |
| `READ_HEALTH_DATA_IN_BACKGROUND` | Leer con la app cerrada | Sí, **opcional**: sin él se lee al abrir |
| `READ_HEALTH_DATA_HISTORY` | Leer más allá de los 30 días | Sí, **opcional**: sin él se importan 30 días |

No se piden velocidad, desnivel ni rutas (`READ_EXERCISE_ROUTE`): no se usan.

- **Segundo plano:** sin el permiso, la lectura solo es fiable con la app en primer plano [doc]. Antes de pedirlo hay que comprobar `FEATURE_READ_HEALTH_DATA_IN_BACKGROUND`, que puede no estar disponible (en Android 13 o anterior faltan las funciones ligadas al sistema) [doc].
- **Histórico:** sin el permiso se puede leer desde 30 días antes de la **primera** concesión. Lo posterior sigue siendo legible; no es una ventana móvil. Al desinstalar se revocan todos los permisos y la cuenta vuelve a empezar [doc].
- El usuario puede revocar permisos en cualquier momento: comprobarlos antes de cada lectura [doc].
- Que el diálogo deje de aparecer tras dos rechazos es [supuesto]; en ese caso habría que abrir los ajustes de Health Connect.

### 1.4 Qué exige Google

| Requisito | App publicada en Google Play | App personal instalada directamente |
|---|---|---|
| Actividad que explica los permisos (`ACTION_SHOW_PERMISSIONS_RATIONALE` para ≤ 13; `activity-alias` con `VIEW_PERMISSION_USAGE` y categoría `HEALTH_PERMISSIONS` para 14+) | Obligatoria [doc] | **Incluirla igual**: es parte de la integración técnica incluida en E1a, con la que el diálogo funciona [móvil]; no se probó sin ella |
| `<queries>` con `com.google.android.apps.healthdata` | Obligatorio [doc] | Igual |
| Política de privacidad pública | Obligatoria, la misma que muestra la actividad [doc] | Basta el texto en la actividad [supuesto] |
| Declaración de apps de salud y sección de seguridad de datos en Play Console | Obligatorias, con justificación por tipo de dato [doc] | No aplican: no hay ficha en Play |

La documentación consultada **no dice expresamente** que una app instalada directamente pueda usar los permisos sin declaración. E1a lo ha comprobado: **funciona** [móvil].

#### Resultado de la prueba E1a (27 dic 2026) [móvil]

Móvil real con Android 16, app instalada directamente (`installDebug`), sin Google Play.

- **Permisos:** el diálogo funcionó y quedaron todos concedidos, incluidos los opcionales de historial y segundo plano, ambos «disponibles en este móvil».
- **Origen de los datos:** `com.huami.watch.hmwatchmanager` (Zepp).
- **Entrenamientos, últimos 30 días:** 9.

| Tipo | Sesiones | Distancia | Pulso | Tramos |
|---|---|---|---|---|
| Natación en piscina (74) | 5 | Sí | Sí | Sí (p. ej. 19 y 27, de ellos unos 9 y 13 pausas o descansos) |
| Senderismo (37) | 1 | Sí | Sí | Sí |
| «Otro» (0): modo «Entrenamiento libre» del reloj | 3 | No | Sí | De 1 a 3 |

- **Registros, últimos 7 días:** 47 de distancia, 5.585 de frecuencia cardíaca (5.657 muestras) y 7 de frecuencia en reposo.
- **Pasos:** el agregado por día es correcto.
- **Dato más antiguo legible:** unos 30 días, aun con el permiso de historial concedido. Health Connect solo contiene el último mes de Zepp.

**Límites:** no se ha probado la lectura en segundo plano (solo la concesión del permiso), ni revocar o rechazar permisos. Las distancias no se han comparado con las cifras de Zepp. Pádel, spinning, fuerza, caminata y running no tenían sesiones en el periodo.

---

## 2. Qué sabemos y qué falta saber del Amazfit Balance 2 XT

### 2.1 Comprobado [móvil]

- Zepp escribe en Health Connect, en un solo sentido.
- Health Connect recibe de Zepp: ejercicio, pasos, distancia, velocidad, desnivel ganado, calorías activas y totales, y frecuencia cardíaca.
- Una natación en piscina de 31 minutos aparece como «Natación en piscina», origen Zepp, con segmentos que alternan «Natación en piscina» y «Pausa».
- E1a (1.4): la natación llega como tipo 74 y el senderismo como 37, con distancia, pulso y tramos; «Entrenamiento libre» llega como «Otro» (0), sin distancia.
- E1a: Zepp escribe la frecuencia cardíaca en reposo.
- E1a: el paquete de Zepp es `com.huami.watch.hmwatchmanager`.

### 2.2 Supuesto, sin comprobar

- Qué tipo llega para fuerza, caminata, running, pádel y spinning (**sigue abierto**: sin sesiones en el periodo de E1a).
- Qué hace Zepp al resincronizar: actualizar la misma sesión, o borrar y crear otra.
- Cuánto tarda un entrenamiento en aparecer y si exige abrir Zepp.
- Número de largos y estilo de nado: no contar con ellos.

### 2.3 Comprobaciones en el móvil (antes de E1)

Tras E1a: la 5 está resuelta y la 12 es Android 16. De la 1, 2 y 7 se sabe que hay distancia, pulso y tramos, pero no si las cifras coinciden con Zepp. De la 4, solo el senderismo. Siguen abiertas la 3, la 4 (caminata y carrera), la 13 y la 14.

En Health Connect → «Datos y acceso» (los nombres de menú pueden variar según la versión de Android):

| # | Qué mirar | Anotar |
|---|---|---|
| 1 | Actividad → Distancia, el día de la natación | ¿Hay entradas de Zepp entre el inicio y el fin? ¿Suman los metros que muestra Zepp? |
| 2 | Constantes vitales → Frecuencia cardíaca, mismo intervalo | ¿Hay muestras durante la natación? ¿Cada cuánto? |
| 3 | Actividad → Ejercicio, tras una sesión de fuerza | Nombre del tipo y si trae segmentos |
| 4 | Lo mismo tras una caminata, un senderismo y una carrera | Nombre del tipo («Otro» también es un resultado) |
| 5 | Constantes vitales → Frecuencia cardíaca en reposo | ¿Hay un valor por día con origen Zepp? |
| 6 | Un entrenamiento largo (más de 1 h) | ¿Sale como una sola sesión o partido? ¿Calorías y distancia completas? |
| 7 | Abrir la natación y revisar sus segmentos | ¿Cubren toda la sesión? ¿Las pausas coinciden con los descansos? |
| 8 | Pasos de un día | ¿Qué orígenes hay (Zepp, móvil, Google Fit)? |
| 9 | Prioridad de apps en «Actividad» | ¿Está Zepp la primera? |
| 10 | Borrar o editar un entrenamiento de prueba en Zepp y sincronizar | ¿Cambia o desaparece en Health Connect? |
| 11 | Tras entrenar, sin abrir Zepp | ¿Aparece solo? ¿Cuánto tarda? |
| 12 | Ajustes del teléfono | Versión de Android y marca |
| 13 | Actividad → Ejercicio, tras un partido de pádel | ¿Llega como tenis, como «Otro» o como otra cosa? ¿Trae título? |
| 14 | Lo mismo tras una sesión de spinning | ¿Llega como ciclismo en bicicleta estática, como ciclismo o como «Otro»? |

Tipos que se esperan:

| Actividad | Constante de Health Connect [doc] | Lo que envíe Zepp |
|---|---|---|
| Natación en piscina | 74 | 74 [móvil] |
| Fuerza | 70 (o 81, halterofilia) | [supuesto] |
| Senderismo | 37 | 37 [móvil] |
| Caminata | 79 | [supuesto] |
| Running | 56 (o 57, en cinta) | [supuesto] |
| Pádel | **No existe constante de pádel.** Puede llegar como tenis (76) u «Otro» (0) | [supuesto] |
| Spinning | Bicicleta estática (9); quizá ciclismo (8) | [supuesto] |

La app mostrará 9 como «Spinning» y, si la comprobación 13 confirma que Zepp envía el pádel como tenis, 76 como «Pádel». Si llega como «Otro» solo se podrá distinguir si trae título: el modo «Entrenamiento libre» del reloj ya usa ese tipo [móvil].

---

## 3. Lectura sin duplicados ni pérdidas

### 3.1 Pasos con varias fuentes

- Usar `aggregateGroupByPeriod` por días sobre `StepsRecord.COUNT_TOTAL`. **Nunca sumar registros sueltos**: móvil y reloj contarían dos veces.
- Health Connect elimina solapamientos solo en actividad y sueño, según la prioridad de apps que elige el usuario; la app no puede cambiarla [doc]. **Decidido:** pasos agregados con Zepp como prioridad. El usuario pone Zepp el primero (comprobación 9); no se filtra por origen, para contar también los pasos del móvil cuando no se lleva el reloj.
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

**Decidido:** solo se importan las sesiones de Zepp (filtro por su nombre de paquete).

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

1. Pedir permisos, incluido el de historial (opcional).
2. Leer hacia atrás por bloques de un mes, paginando (`pageToken`; 1.000 por página por defecto [doc]). Sin historial, desde hoy menos 30 días.
3. Hay cuotas de lectura, más estrictas en segundo plano [doc]: hacer la primera importación con la app abierta, guardando el avance por bloque para reanudar.
4. Mostrar «datos desde el …». En E1a, con el permiso de historial, el dato más antiguo tenía unos 30 días [móvil]: Health Connect solo contiene el último mes de Zepp. Si Zepp tiene más histórico, traerlo queda fuera.

---

## 4. Modelo de datos en Room (propuesta)

**Base nueva `salud_db`, en su versión 1**, con su propia clase de Room. No hay migración: `tareas_db` sigue en la versión 33 y no se toca. Consecuencias:

- El detector de H3b no se despierta al importar ejercicio.
- Restaurar o importar hábitos no hace retroceder el ejercicio.
- No hay claves ni consultas que crucen las dos bases.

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
- El token de cambios y el estado de la lectura van fuera de la base (DataStore), como en H3b: restaurar una copia de `salud_db` no debe traer un token antiguo.
- `objetivo` guarda el objetivo de pasos vigente ese día: **7.000** por defecto, editable. Cambiarlo no modifica días pasados. Los días de la primera importación toman el valor vigente al importar.

Ejemplo inventado: sesión tipo 74, 20:00–20:30, 900 m, pulso medio 120, segmentos `62 · 39 · 62`.

---

## 5. Modelo de datos en Supabase (propuesta)

Implementado en E2a; el contrato definitivo está en la sección 13.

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
| App reinstalada o móvil nuevo | La copia automática no trae `salud_db`: empieza vacía. La nube conserva todo y la PWA lo sigue mostrando, pero Android no puede recuperarlo en estas fases (6.1) |
| Restaurar o importar hábitos o `tareas_db` | El ejercicio no cambia |
| Restaurar una copia manual de `salud_db` | Vuelve a ese momento. Borrar el token y la cola, y releer. Lo que solo esté en la nube no se toca |

### 6.1 El hueco de la reinstalación

- La nube conserva el histórico completo, pero Android solo vuelve a ver lo que Health Connect permita: desde 30 días antes de la nueva concesión, o más con el permiso de historial y hasta donde Health Connect conserve.
- Lo anterior se ve en la PWA y **no en Android**. No se pierde ni se borra, porque la ausencia nunca borra.
- Hasta que exista el envío a la nube (E2b) no hay nube que lo conserve: al desinstalar, lo que Health Connect ya no entregue solo estará en una copia manual.
- **Propuesta para más adelante (E4): descarga desde la nube.** Android rellenaría `salud_db` con las sesiones y los días que no tenga, usando los `GET` de la sección 5. Solo añade filas que falten (clave `(origen, inicio)` o fecha), nunca pisa lo leído de Health Connect, no baja filas con `eliminado_en` y no las vuelve a encolar.

---

## 7. Android mínimo

Pantalla «Ejercicio»:

- Lista de los últimos 30 entrenamientos: tipo, fecha, duración, distancia, calorías y pulso medio.
- Pasos de hoy y objetivo diario (7.000 por defecto, editable).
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
| `salud_db` y cola en el móvil | Resúmenes y segmentos | La app y quien tenga una copia manual |
| Supabase | Lo mismo, con borrado lógico | El Worker con `service_role`; quien administre el proyecto |
| PWA | Lo que descarga | Quien tenga la sesión |

Puntos a resolver:

- **Copia automática de Android: excluida.** `allowBackup="true"` y las reglas actuales no excluyen nada [repo]. E1b debe excluir `salud_db` y sus ficheros auxiliares, `ejercicio_sincro.json` y el DataStore de ejercicio en `backup_rules.xml` (Android 11 o anterior) y en `data_extraction_rules.xml` (12+), tanto en `cloud-backup` como en `device-transfer`. Excluir también el traspaso entre móviles es la opción prudente; se puede revertir.
- **Copia manual: incluye `salud_db`, sin cifrar.** Antes de guardarla, avisar: «Contiene datos de salud y no va cifrada». Hoy «Guardar fuera» guarda solo un JSON de las 7 tablas de hábitos, y la base entera sale por «Copias de Seguridad» → «Exportar a archivo», que solo copia `tareas_db` [repo]. E1b debe hacer que ambas guarden además `salud_db` como **fichero aparte**, sin cambiar los formatos actuales, y permitir restaurarlo.
- **Copias internas:** las automáticas de hábitos y las diarias de `tareas_db` no incluyen ejercicio.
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
| **E1b** Android | Base nueva `salud_db` (versión 1), importador, pantalla mínima, exclusión de la copia automática y copia manual con aviso. Sin nube | Medio (copias; `tareas_db` no cambia) | Actualiza sin tocar hábitos ni tareas; repetir la importación no cambia recuentos; cifras iguales a Zepp en una muestra; la copia manual se restaura; la automática no contiene datos de salud |
| **E2a** Worker y SQL | `014_ejercicio.sql` y endpoints, sin clientes | Bajo | Pruebas de Node; repetir un lote no duplica; `anon` sin acceso |
| **E2b** Envío Android | Cola, workers y reconciliación | Medio | Sin red se sube después; revocar permisos no borra nada |
| **E3** PWA | Panel de la sección 8 | Bajo | Cifras iguales a Android en una muestra; caché excluida |
| **E4** Descarga desde la nube (más adelante) | Rellenar `salud_db` tras reinstalar o cambiar de móvil (6.1) | Medio | No pisa ni duplica; no resucita borrados; no reencola |

**Orden:** Previa → E1a → E1b → E2a → E2b → E3; E4 más adelante. E1a puede adelantarse y empezar a acumular datos pronto. E2a puede ir en paralelo con E1b, y E3 con datos inventados en paralelo con E2b.

**Convivencia con la gestión de hábitos desde la PWA (H7/H8):**

- **Ficheros compartidos:** `AndroidManifest.xml`, la navegación (`MiApp.kt`), las reglas de copia, las pantallas de copias, `task-worker/src/index.js` y las rutas de la PWA. Un solo agente en Android a la vez.
- Al redactar esto había cambios de notificaciones de tareas sin commitear en `AndroidManifest.xml`, `MainActivity.kt` y `MiApp.kt`: cerrarlos antes de E1.
- **Detector de H3b:** vigila solo `tareas_db`, así que el ejercicio en `salud_db` no lo despierta.
- **Número de SQL:** reservar `014`, o renumerar si H7 llega antes. La versión de `tareas_db` queda libre para H7.
- **Copias de H8:** el JSON de 7 tablas y el `.db` de `tareas_db` no cambian de formato; `salud_db` va en su propio fichero. Partir del código de copias ya commiteado (incluye la comprobación del archivo antes de importar).

---

## 12. Decisiones

Tomadas por el usuario el 27 dic 2026.

| # | Tema | Decisión |
|---|---|---|
| 1 | Base de datos | Base aparte `salud_db`, versión 1. La copia manual («Guardar fuera») la incluye, con aviso de que no va cifrada; la copia automática de Android, no |
| 2 | Historial y segundo plano | Sí, los dos opcionales; la app funciona sin ellos |
| 3 | Copia automática de Android | Excluir los datos de salud |
| 4 | Origen | Solo sesiones de Zepp; pasos agregados con Zepp como prioridad |
| 5 | Objetivo de pasos | 7.000 al día, editable, guardado con cada día |
| 6 | Frecuencia en reposo | Se guarda, porque Zepp la escribe (revisada en E1b) |
| 7 | Muestras de pulso | No se guardan: solo media y máxima |
| 8 | Actividades habituales | Natación, fuerza, caminata, senderismo, running, pádel y spinning (tipos en 2.3) |

---

## 13. Contrato de la API (E2a)

Implementado en `task-worker/src/ejercicio.js` sobre `server/migrations/014_ejercicio.sql`. Lo usan E2b (envío desde Android) y E3 (PWA). Los ejemplos son inventados.

Común a los tres endpoints: `Authorization: Bearer <token>` (sin él, 401); el usuario sale solo del token; todas las respuestas llevan `Cache-Control: no-store`; los errores de petición son `{ "error": "…" }`; en los logs solo van códigos de estado.

### 13.1 `GET /api/ejercicio/sesiones?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&pagina=N`

```json
{ "sesiones": [ {
    "origen": "com.huami.watch.hmwatchmanager",
    "inicio": "2026-12-27T08:52:00Z", "fin": "2026-12-27T09:23:00Z",
    "desfaseSeg": 3600, "fecha": "2026-12-27",
    "tipo": 74, "titulo": null, "etiqueta": null,
    "duracionSeg": 1860, "activoSeg": 1500,
    "distanciaM": 900, "kcalActivas": 180, "kcalTotales": 210,
    "fcMedia": 120, "fcMaxima": 150,
    "segmentos": [ {"inicio": "2026-12-27T08:52:00Z", "fin": "2026-12-27T08:58:00Z", "tipo": 62, "repeticiones": null} ]
} ], "hayMas": false }
```

### 13.2 `GET /api/ejercicio/diario?desde=&hasta=&pagina=`

```json
{ "pasos": [ {"fecha": "2026-12-27", "pasos": 3284, "distanciaM": 2400, "objetivo": 7000} ],
  "fcReposo": [ {"fecha": "2026-12-27", "bpm": 58} ], "hayMas": false }
```

### 13.3 Reglas de lectura

- `desde` y `hasta` son obligatorios e incluidos, y filtran por `fecha`, el día local calculado por Android. La PWA no convierte zonas horarias.
- **Máximo 5 años por petición** (`hasta` ≤ `desde` + 5 años); más es un 400. Para «Todo» hay que pedir por tramos.
- 500 filas por página; `pagina` empieza en 1 (si falta, es 1). En `diario`, cada lista pagina por separado con el mismo número y `hayMas` es cierto si queda algo en cualquiera de las dos.
- Orden: sesiones por `inicio` (y `origen` si empatan); diario por `fecha`. Ascendente.
- Un valor ausente es `null`, nunca 0. `segmentos` es siempre una lista, vacía si no hay.
- Las filas eliminadas no se devuelven.
- Los instantes salen en UTC con `Z`, con milisegundos solo si no son cero.

### 13.4 `POST /api/ejercicio/cambios`

Máximo 500 operaciones y 512 KB (413 si se supera).

```json
{ "ops": [
  { "tipo": "pasos", "clienteEn": "2026-12-27T22:00:00Z", "eliminada": false,
    "datos": {"fecha": "2026-12-27", "pasos": 3284, "distanciaM": 2400, "objetivo": 7000} },
  { "tipo": "fcReposo", "clienteEn": "2026-12-27T22:00:00Z",
    "datos": {"fecha": "2026-12-27", "bpm": 58} }
] }
```

- `tipo`: `sesion`, `pasos` o `fcReposo`. `datos` usa los mismos nombres que los `GET`.
- **La fila va completa**, también al eliminar: todos los campos presentes (a `null` si no hay valor, incluida `etiqueta`) y ninguno de más.
- `eliminada` es opcional (`false`). Con `true` se marca la fila; si no existía, se crea ya marcada para que un envío antiguo no la resucite.
- Claves: sesión `(origen, inicio)`; pasos y reposo `fecha`. Siempre dentro del usuario del token.
- Un `clienteEn` más antiguo que el guardado se ignora. Con el mismo o posterior se aplica si algo cambia. Repetir un lote no cambia nada.
- **La ausencia nunca borra.**

Respuesta (200 aunque haya operaciones rechazadas):

```json
{ "aplicadas": 1, "ignoradas": 1, "rechazadas": [ {"indice": 2, "codigo": "campo_no_valido"} ] }
```

`ignoradas` son operaciones antiguas o repetidas: para la cola de E2b están entregadas.

| Código | Motivo |
|---|---|
| `op_no_valida` | No es un objeto, le sobran claves, falta `datos` o `eliminada` no es booleano |
| `tipo_no_valido` | `tipo` desconocido |
| `cliente_en_no_valido` | `clienteEn` no es ISO 8601 con zona |
| `cliente_en_futuro` | Más de 48 h por delante del servidor |
| `campo_no_admitido` | Campo que no existe en ese tipo |
| `falta_campo` | Fila incompleta |
| `campo_no_valido` | Tipo o rango incorrecto |
| 5 caracteres (p. ej. `23514`) | Código de error de Postgres |

### 13.5 Límites de los campos

| Campo | Admitido |
|---|---|
| `origen` | 1 a 200 caracteres: letras, números, `.`, `_`, `-` |
| `inicio`, `fin` | ISO 8601 con zona, años 2000 a 2100; `fin` ≥ `inicio`. Se guardan con milisegundos |
| `fecha` | `AAAA-MM-DD`, años 2000 a 2100 |
| `desfaseSeg` | Entero entre -64800 y 64800 |
| `tipo` (sesión y segmento) | Entero de 0 a 1000 |
| `titulo` / `etiqueta` | Hasta 500 / 40 caracteres, o `null`; en blanco se guarda `null` |
| `duracionSeg`, `activoSeg` | Enteros de 0 a 604800 (obligatorios) |
| `distanciaM`, `kcalActivas`, `kcalTotales` | Números no negativos (con decimales, como en Android) o `null` |
| `fcMedia`, `fcMaxima`, `bpm` | Enteros de 1 a 300; `bpm` obligatorio |
| `pasos`, `objetivo` | Enteros de 0 a 1.000.000 o `null` |
| `segmentos` | Hasta 1.000 (o `null`), cada uno con `inicio`, `fin`, `tipo` y `repeticiones` (entero o `null`) |

### 13.6 Pendiente para E2b y E3

- **E3:** resuelto; la PWA pide el histórico en tramos de 5 años como máximo.
- **E2b:** resuelto (sección 17): la etiqueta se une a la sesión al enviar y 0 repeticiones sale como `null`.

### 13.7 `GET /api/ejercicio/natacion?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&pagina=N`

Ruta nueva (E5) sobre `server/migrations/015_ejercicio_natacion_bitacora.sql`; las anteriores no cambian. **Solo lectura** (otro método, 405). Mismas reglas que 13.3: autenticación, `no-store`, rango de 5 años como máximo, 500 filas por página y ausentes como `null`. Orden: `fecha` y `numero`, ascendente. Ejemplo inventado, con parte de los campos:

```json
{ "sesiones": [ { "numero": 99, "fecha": "2030-01-15", "enfoque": "Sesión inventada",
    "distanciaM": 500, "tiempoSeg": 600, "swolf": 50, "largos": 20, "pulsoMedio": null } ],
  "hayMas": false }
```

Campos, siempre todos: `numero`, `fecha`, `enfoque`, `distanciaM`, `tiempoSeg`, `ritmoMedioSeg100m`, `swolf`, `largos`, `tiempoTotalSeg`, `pausadoSeg`, `nadoEfectivoSeg`, `descansoSeg`, `ciclos`, `ciclosPorLargo`, `movBrazoPorLargo`, `mPorCiclo`, `cadenciaMedia`, `cadenciaMax`, `pulsoMedio`, `pulsoMax`, `mejorRitmoSeg100m`, `teAerobico`, `kcal`, `observaciones`.

---

## 14. Puesta en marcha de E2a (la hace el usuario)

El orden importa: **primero el SQL, después el Worker**.

### 14.1 Aplicar la migración

1. Entra en Supabase y abre el proyecto. Comprueba que la dirección del navegador contiene `clpowitmhoibiuszetpg`. Si no, para.
2. Abre **SQL Editor** → consulta nueva.
3. Pega entero `server/migrations/014_ejercicio.sql` y pulsa **Run**.
4. Debe terminar sin errores y devolver **4 filas** (3 tablas y la función), con `anon_puede = false`, `authenticated_puede = false` y `service_role_puede = true`. Si sale un error `014: …`, no se ha aplicado nada.

Antes de entregarlo se probó con PGlite (PostgreSQL 15, 17 y 19 compilados a WebAssembly) con datos inventados: aplicación repetida, idempotencia, borrado lógico, aislamiento y permisos. No se ha ejecutado en Supabase ni en un PostgreSQL de servidor. Si falla, no despliegues el Worker y pasa el mensaje de error.

### 14.2 Desplegar el Worker

Desde la carpeta `task-worker`, con el código commiteado:

```powershell
npx wrangler deploy
```

### 14.3 Comprobar la versión

```powershell
npx wrangler deployments status
```

Debe aparecer **una sola versión, al 100 %**, con la hora del despliegue. También se ve en Cloudflare → Workers & Pages → `mytaskmyhabit-worker` → Deployments.

```powershell
curl.exe -i "https://api.myafiappdomain.com/api/ejercicio/sesiones?desde=2026-12-01&hasta=2026-12-27"
```

Sin token debe responder **401** con `Cache-Control: no-store`. Un 404 significa que sigue la versión anterior.

### 14.4 Consulta de comprobación (solo lectura)

Devuelve estructura, permisos y recuentos, ningún dato de salud. Antes de E2b, `filas` debe ser 0.

```sql
SELECT c.relname AS tabla,
       c.relrowsecurity AS rls,
       (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS politicas,
       has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS anon_puede,
       has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS authenticated_puede,
       has_function_privilege('anon', 'public.ejercicio_aplicar_cambios(bigint, jsonb)', 'EXECUTE') AS anon_ejecuta,
       CASE c.relname
         WHEN 'ejercicio_sesiones'      THEN (SELECT count(*) FROM public.ejercicio_sesiones)
         WHEN 'ejercicio_pasos_diarios' THEN (SELECT count(*) FROM public.ejercicio_pasos_diarios)
         WHEN 'ejercicio_fc_reposo'     THEN (SELECT count(*) FROM public.ejercicio_fc_reposo)
       END AS filas
  FROM pg_class c
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relname LIKE 'ejercicio%'
 ORDER BY 1;
```

Esperado: 3 filas con `rls = true`, `politicas = 0` y las tres columnas `anon_…`/`authenticated_…` a `false`.

---

## 15. Panel en la PWA (E3)

Ruta `/ejercicio`, junto a Hábitos y Travel. **Solo lectura**: no marca, edita ni etiqueta. Sustituye al esbozo de la sección 8, sin el bloque de pasos (fase posterior). Aún no se ha visto con datos reales: la nube no los tiene.

Rangos 30 días / 90 días (el inicial) / 12 meses / Todo, botón de actualizar y tres pestañas. La pestaña y el rango van en la dirección; la actividad elegida y la sesión abierta no.

| Pestaña | Qué muestra |
|---|---|
| Resumen | Entrenamientos, tiempo, distancia y calorías activas, con la diferencia con el periodo anterior; barras por semana (30 y 90 días) o por mes (12 meses y Todo) de número y de minutos, apiladas por actividad, con selector para cambiarlo; reparto por actividad; los 8 últimos entrenamientos y «Ver más» (de 8 en 8, sin pedir nada) |
| Por ejercicio | En este orden: selector de actividad; cuatro cifras grandes (sesiones, tiempo total, distancia total si la hay, mejor semana) y el resto en una fila pequeña; en natación, ritmo por 100 m y metros de cada sesión; «Evolución»; comparativas en una franja con ▲▼ y «Ver detalle»; lista de sesiones |
| Mapa y tendencias | 12 meses, un día por celda, por minutos o por sesiones; últimos 30 días frente a los 90 anteriores; pulso en reposo por semana. El mapa son siempre los últimos 12 meses y lo dice |

**Detalle según el rango** («Evolución», con «Agrupar: Sesión · Semana · Mes» para cambiarlo; la elección vale para ese rango):

| Rango | Agrupación | Gráficas |
|---|---|---|
| 30 días | Una barra por sesión, con su fecha | Minutos y distancia por sesión |
| 90 días | Semanas | Sesiones, minutos y distancia |
| 12 meses y Todo | Meses | Sesiones, minutos y distancia |

El pulso medio por semana ya no se grafica: queda como cifra secundaria y en cada sesión.

**Pantalla de una sesión** (`/ejercicio/sesion`). Se abre desde la lista de sesiones, los últimos entrenamientos, las barras por sesión y los puntos de ritmo (también con teclado). Muestra actividad, fecha y hora local, duración, tiempo activo, distancia, calorías activas y totales y pulso medio y máximo («—» si faltan); en natación, ritmo, tramos, descansos, pausa, el dibujo de los tramos y su tabla; la comparación con la media de la misma actividad en el rango (incluida la propia sesión si cae dentro); y «Sesión anterior» y «Sesión siguiente» de la misma actividad, en todo el histórico.

- **Privacidad de la ruta:** la dirección no lleva parámetros. Qué sesión es (`origen` e `inicio`) y la dirección del panel del que se viene van en el estado del historial del navegador, que no aparece en la lista de páginas visitadas. Al recargar, o al llegar sin haber pasado por el panel, se vuelve a `/ejercicio`.
- **Volver:** «Atrás» o el botón del navegador conservan actividad, pestaña, rango, agrupación, «Ver más» y la posición. Anterior y siguiente no añaden entradas al historial.
- El service worker no guarda la página de sesión aparte: es la misma aplicación precargada, y `/api/ejercicio` sigue fuera de la caché.

### 15.1 Reglas de cálculo

- **Actividad:** la etiqueta manual y, si no, el nombre del tipo (`Tipo N` para los no listados). El título del reloj no se usa.
- **Ausentes:** `null` se muestra «—» y no suma como 0. La distancia y las calorías suman solo las sesiones que las traen; la distancia media, solo sesiones con distancia. El pulso medio pesa cada sesión por su duración.
- **Calorías:** las activas (`kcalActivas`).
- **Primer dato:** el día más antiguo con sesión o pulso en reposo. Antes no hay inactividad: no salen semanas, y en el mapa se marca aparte. En «Todo» se avisa de que el histórico empieza en la primera importación.
- **Semanas y meses:** semana de lunes a domingo. La que está en curso se marca; la que empieza antes del rango o del primer dato es parcial. Mejor, peor y racha usan solo semanas cerradas y enteras, y la peor solo las que tienen alguna sesión (si no hay ninguna, «—»); la semana en curso suma a la racha si ya tiene sesión y no la rompe si está vacía.
- **Comparación del Resumen:** el rango sin hoy frente a los mismos días justo antes. Si ese periodo empieza antes del primer dato, o con «Todo», no hay comparación.
- **Esta semana / anterior:** solo días terminados y hasta el mismo día en las dos. Si ninguna tiene sesiones, se dice en lugar de la tabla de ceros.
- **Tendencias:** 30 días frente a los 90 anteriores (hasta ayer), por semana; cambio a partir de un 5 % relativo; hacen falta 14 días de datos en cada tramo. No depende del rango. El pulso en reposo no se colorea como bueno o malo.
- **Natación** (tipos 73 y 74): ritmo = `activoSeg` × 100 / `distanciaM`, solo con distancia. Tramos = segmentos 62; descansos = 39 y 44. No hay largos ni estilos.
- **Mapa:** niveles de minutos en 30, 60 y 90; de sesiones en 2, 3 y 4. Un día sin ejercicio, gris.
- **Mejor barra:** la de valor más alto entre las sesiones, o entre las semanas o meses cerrados y enteros. En un empate se marcan todas y el valor se escribe sobre la más reciente; un 0 nunca es el mejor. El periodo en curso lleva trazo discontinuo.
- **Comparativas compactas:** ▲▼ con el porcentaje (cambio a partir de un 5 %); si antes era 0, sin porcentaje.
- **Color:** por actividad, repartido sobre todos los datos (no cambia al filtrar ni entre pestañas); a partir de la octava, «Otras».
- **Orden:** leyenda, tabla de reparto y tramos apilados van por tiempo total del rango, de mayor a menor, con «Otras» al final.

### 15.2 Datos y privacidad

- Se pide desde 2015-01-01 **en tramos de 5 años como mucho** (límite de 13.3; resuelve el pendiente de 13.6), paginando cada tramo.
- Los datos viven solo en la memoria de la pantalla. El service worker excluye `/api/ejercicio` de su caché (`web/src/lib/cacheApi.js`). Nada va a la consola.
- **Datos de ejemplo:** si no hay datos o la API no responde, «Aún no hay datos de ejercicio» y «Ver con datos de ejemplo» (`?ejemplo=1`). Son inventados, se generan en el navegador con la forma del contrato y llevan un aviso fijo.
- Código: `web/src/lib/ejercicio/`, `web/src/components/ejercicio/`, `web/src/pages/Ejercicio.jsx`. Pruebas: `web/tests/ejercicio.test.js` (`npm test`).

### 15.3 Colores y gráficas

**Colores** (`--ej-cat-1` a `7` y `--ej-otras` en `ejercicio.css`; Hábitos conserva los suyos):

| | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Otras |
|---|---|---|---|---|---|---|---|---|
| Claro | `#0098ff` | `#c8212a` | `#c88805` | `#88007f` | `#d45ac6` | `#662800` | `#1643be` | `#6b7280` |
| Oscuro | `#047aaf` | `#ff7c22` | `#e7d40a` | `#c1347b` | `#ff97ff` | `#98660d` | `#9672fe` | `#9ca3af` |

- **Método:** simulación de deuteranopía y protanopía de Machado y otros (2009) a severidad 1 y distancia en OKLab (×100), en **todos los pares**, no solo los vecinos, porque el orden cambia con el rango. Contraste WCAG contra la superficie.
- **Resultado (27 dic 2026):** entre los siete colores, el par más parecido queda en 11,0 (claro) y 11,1 (oscuro); contando el gris de «Otras», 11,0 y 10,6 (objetivo: 8 o más). Con visión normal, 19 o más entre los siete. Todos con 3:1 o más. En tritanopía el par peor baja a 5,9 en claro: ahí distinguen la leyenda, la tabla y la lectura al señalar.
- La claridad varía a propósito (es lo que separa los tonos con daltonismo), así que no cumple la banda de luminosidad uniforme de la guía de gráficos.
- Los tramos apilados van separados por 2 px del color del fondo.

**Gráficas** (`components/ejercicio/Grafica.jsx` y `BarrasApiladas.jsx`):

- Se reparten el ancho disponible. Hasta 24 barras nunca hay desplazamiento; con más, solo si cada una bajara de 12 px. «Evolución» pone las gráficas en fila si caben (380 px cada una) y en una columna si no.
- En las gráficas de una sola actividad las barras llevan su color, suave; la mejor, entero y con el valor encima.
- Una sesión sin dato deja el hueco con una marca vertical «—», explicada bajo la gráfica.
- El texto de un dato solo aparece al pasar el ratón o al enfocar con el teclado.
- Las fechas del eje no se salen ni se pisan (`lib/ejercicio/ejes.js`).
- **Ritmo por 100 m y pulso en reposo** (lo que no es un acumulado): línea con puntos y eje ajustado al mínimo y máximo con margen; avisa de que no empieza en cero. Sin dato, hueco. En el ritmo, lo más rápido va arriba.

### 15.4 Identidad de Ejercicio

Acento verde azulado `#0f766e` (cabecera, pestaña activa, botones y selectores), con texto blanco a 5,5:1. No se confunde con el índigo de Tareas y Hábitos ni con la paleta de actividades. En oscuro la cabecera es `#114541` y los trazos de foco, `#5eead4`. Se aplica con variables CSS solo dentro del contenedor de Ejercicio (y su menú de móvil); la barra de apps no cambia.

---

## 16. Lo implementado en Android (E1b)

`salud_db` (versión 1), importador y pantalla «Ejercicio». Sin nube. `tareas_db` sigue en la versión 33.

### 16.1 Qué hay

| Parte | Ficheros | Notas |
|---|---|---|
| Base | `data/health/` | Las cuatro tablas de la sección 4 y `ejercicio_etiquetas` (`origen`, `inicioMs` → `etiqueta`), aparte para que reimportar no la pise. Sin `REPLACE`. Apertura sin borrado |
| Importador | `core/health/ImportadorEjercicio.kt`, `FuenteSalud.kt`, `FuenteHealthConnect.kt` | Estado y token en `ejercicio_estado.json`, fuera de Room |
| Segundo plano | `core/health/EjercicioWorker.kt` | Cada 4 h; solo con permiso, función disponible y primera importación hecha |
| Pantalla | `ui/screens/health/` | Configuración → «Ejercicio». El diagnóstico de E1a queda plegado al final |
| Copias | `core/backup/CopiasSalud.kt` | «Copias de Seguridad» → «Ejercicio (datos de salud)». También se ofrece al usar «Exportar a archivo» y «Guardar fuera» |

### 16.2 Cambios respecto al análisis

- **Frecuencia en reposo:** se guarda, porque Zepp la escribe (revierte la decisión 6).
- **Un valor que deja de llegar no borra el guardado** (métricas, pasos, distancia y reposo), no solo cuando falta el permiso.
- La primera importación avanza en bloques de 30 días hasta el registro más antiguo legible. Si después se concede un permiso nuevo o el de historial, se repite sin duplicar.
- **Restaurar `salud_db`** guarda antes la actual en `backups_salud/` y reinicia el estado de lectura; el objetivo se conserva.
- **Exclusiones** de la copia en la nube y del traspaso entre móviles: `salud_db` y sus auxiliares, el estado, `backups_salud/` y `bases_danadas_salud/` (las copias de una base de salud dañada van en esa carpeta propia).
- **«Guardar fuera» y «Exportar a archivo»** no escriben dos ficheros de una vez: después de la suya, la app pregunta dónde guardar la de ejercicio.
- **Pruebas:** Robolectric (dependencia solo de pruebas) para probar Room en el PC sin instalar en ningún móvil.
- **Fuente falsa:** solo en la versión de desarrollo, en un emulador y con el fichero `files/fuente_falsa`.

### 16.3 Límites conocidos

- Si una sesión cambia de hora de inicio es otra sesión, y la antigua solo se va con su aviso de borrado (3.2).
- Una etiqueta va ligada a `(origen, inicio)`: si cambia el inicio, no la sigue.
- Con `salud_db` dañada y sin ninguna copia, la salida es «Empezar de cero» (16.5).
- La app fuerza el tema oscuro: el claro no se ha podido ver.
- TalkBack no se ha probado; la pantalla usa controles estándar, encabezados y etiquetas de acción.

### 16.4 Verificación (27 dic 2026)

- **Pruebas en el PC:** importación, repetición, cambios, borrado por aviso, ausencia, token caducado, métricas tardías, pasos con dos orígenes, desfase, tiempo activo, etiquetas, copias y exclusiones.
- **Emulador** (datos inventados, sin red): crear e importar; repetir y reimportar sin cambios; etiquetar; exportar y restaurar con el mismo contenido; base dañada conservada, con aviso, y recuperada al restaurar. Las tablas de `tareas_db` tienen los mismos recuentos y huellas antes y después.
- **Móvil real** (tras `installDebug`), comprobado desde el PC leyendo solo recuentos: coincide con E1a (1.4), con 9 sesiones en 30 días (5 de natación, 1 de senderismo y 3 de «Entrenamiento libre»), 7 días de pasos y 7 de frecuencia en reposo; las 5 nataciones tienen tramos guardados. Las tablas de `tareas_db` tienen los mismos recuentos y huellas antes y después de instalar.
- **Móvil real**, confirmado por el usuario: la importación se repite sin cambios (misma lista de sesiones); la etiqueta se conserva tras volver a importar; «Verificar sin subir» de hábitos dice «Verificación correcta»; «Exportar a archivo» pregunta por el segundo archivo, el de ejercicio, con el aviso de que no va cifrado.
- **Sin probar:** la lectura en segundo plano, el tema claro y TalkBack. Tampoco consta que en el móvil se hayan visto los tramos en pantalla, restaurado una copia, cambiado el objetivo de pasos ni usado «Guardar fuera».
- **Para E2b:** cambiar una etiqueta no toca la fila de la sesión; el envío tiene que detectarlo comparando las dos tablas (ver 13.6).

### 16.5 «Empezar de cero» con la base dañada (E1c)

Botón en el aviso de «Ejercicio», **solo con `salud_db` marcada como dañada**. Pide confirmación. La otra salida sigue siendo restaurar una copia, que es la única que recupera las etiquetas y lo antiguo.

Al confirmar (`CopiasSalud.empezarDeCero`), en este orden:

1. Copia el fichero dañado y sus auxiliares a `bases_danadas_salud/apartada_salud_db_<fecha_hora>.db` (con sufijo si ya existe; nunca sobrescribe) y comprueba los tamaños. **Si falla, no cambia nada** y lo dice.
2. Apaga «Enviar a la nube» y olvida todo lo enviado, para que la relectura no mande `etiqueta: null` encima de las etiquetas de la nube.
3. Olvida el token y hasta dónde se había leído (el objetivo de pasos se queda).
4. Borra los originales, quita la marca de dañada y crea una base vacía (versión 1).
5. Vuelve a leer Health Connect.

| Se conserva | Se pierde en la app |
|---|---|
| El fichero dañado, y la copia que se hizo al detectarlo | Las etiquetas puestas en este móvil |
| `tareas_db` (tareas, hábitos y compra), sin tocar | Lo que Health Connect ya no entregue (conserva aproximadamente el último mes) |
| Las copias de ejercicio guardadas y lo que esté en la nube | El estado de envío |

La carpeta es la de las bases de salud dañadas, excluida de la copia de Android y del traspaso (no `bases_danadas/`, que sí se copia). Está en el almacenamiento propio de la app: **desinstalar la borra**.

**Al volver a encender el envío** se manda todo lo releído, con `etiqueta: null` en las sesiones sin etiqueta: eso sustituiría las etiquetas que la nube tuviera de esas sesiones. Apagarlo solo evita que ocurra sin que tú lo decidas; si quieres conservarlas, vuelve a ponerlas en el móvil antes de encenderlo.

**Verificado (27 dic 2026):** pruebas en el PC (copia única, dos usos, base nueva, reinicios, `tareas_db` intacta, fallo al copiar, base sana, confirmación) y emulador con una `salud_db` rota a propósito (aviso, cancelar, confirmar, fichero apartado idéntico, base nueva releída, envío apagado, `tareas_db` con los mismos recuentos y huellas). **Sin probar en el móvil real.** Tampoco se ha probado el fallo por falta de espacio en un dispositivo ni un corte a mitad.

---

## 17. Envío a la nube desde Android (E2b)

**Apagado por defecto.** Probado solo contra servidores falsos, con datos inventados: **no se ha ejecutado contra la API real ni contra Supabase** (el SQL sigue sin aplicar y el Worker sin desplegar).

### 17.1 Cómo funciona

| Parte | Fichero (`data/health/sincro/`) |
|---|---|
| Estado y detección de cambios | `EstadoEnvio.kt`, `AlmacenEnvio.kt` |
| De Room a la forma de 13.4 | `FilasEjercicio.kt` |
| Peticiones | `ApiEjercicio.kt` |
| Envío, reintentos y verificación | `EnviadorEjercicio.kt` |
| Interruptor, WorkManager y sesión | `SincroEjercicio.kt` |

1. Se lee todo `salud_db` y se calcula una huella de cada fila (sesión, día de pasos, día de reposo). Lo que difiera de lo último aceptado queda pendiente, con `clienteEn` = hora de detección, que no cambia al reenviar.
2. Se envía en lotes de como mucho 500 operaciones y 500 KB (margen bajo los 512 KB), con red y espera creciente.
3. Cuándo: al encender, tras cada importación (también la de segundo plano), al etiquetar, al abrir la app y una vez al día (reconciliación contra las huellas, sin preguntar a la nube).

Apagado no hay ninguna petición; si se apaga a mitad, no sale el siguiente lote. Lo ya enviado se queda en la nube.

### 17.2 Qué se manda y qué no

- **Sí:** sesiones con sus tramos y su etiqueta, pasos diarios (con distancia y objetivo) y frecuencia en reposo.
- `repeticiones` 0 sale como `null`; todo lo ausente, como `null`. El título se recorta a 500 caracteres (límite de 13.5).
- **No:** muestras de pulso, sueño, el identificador de Health Connect ni **ningún borrado**. Una sesión marcada como eliminada, o un dato que ya no esté en el móvil, deja de estar pendiente y no se toca en la nube.

### 17.3 Respuestas y errores

| Caso | Qué pasa |
|---|---|
| `aplicadas` e `ignoradas` | Entregadas |
| `rechazadas` | Se anota el código; 3 intentos en envíos distintos y queda «con error». Vuelve a intentarse si la fila cambia o con «Enviar ahora» |
| 401 | Se para hasta que haya una sesión nueva, como en hábitos |
| Sin red, 429, 5xx o respuesta ilegible | Se conserva y se reintenta |
| Otro 4xx (p. ej. 404 sin desplegar) | Sin insistir: se reintenta en el siguiente cambio o en la reconciliación diaria |

En los logs solo van recuentos y códigos.

### 17.4 Estado de envío

`files/ejercicio_sincro.json`, fuera de Room, escrito en un temporal y renombrado. Está excluido de la copia en la nube de Android y del traspaso entre móviles. Guarda el interruptor, las huellas enviadas y cuándo, lo pendiente y el último error. Si se pierde o no se puede leer, el envío queda **apagado**; al encenderlo se reenvía todo, sin duplicar.

«Verificar sin subir» lee con los `GET` desde 2015 en tramos de 5 años y compara recuentos. Que la nube tenga más filas es normal (no se borra nada).

### 17.5 Tras restaurar una copia

Restaurar `salud_db` desde «Copias de Seguridad» olvida todo lo enviado (el interruptor se queda como estaba) y se reenvía todo al abrir «Ejercicio» o en la siguiente lectura o reconciliación. Las claves evitan duplicados, pero el reenvío lleva hora nueva: **los valores de una copia antigua pisan a los de la nube** (p. ej. una etiqueta cambiada después de la copia). Las filas que solo estén en la nube no se tocan.

### 17.6 Versión de desarrollo

En un emulador, la versión de desarrollo **nunca envía a la API real**: solo al servidor local que indique `files/nube_falsa` (`http://10.0.2.2:puerto` o `http://localhost:puerto`), con un cliente sin token. Sin ese fichero no envía. Su manifiesto permite HTTP sin cifrar solo hacia esas direcciones.

### 17.7 Verificación (27 dic 2026)

- **Pruebas en el PC** (MockWebServer): fila completa, no reenvío, etiqueta, ausentes, lotes, red, 5xx, 404, 401, rechazos, apagado, restauración, verificación, logs y destino del emulador. `tareas_db` sigue en 33 y `salud_db` en 1.
- **Emulador** (datos y token inventados, DNS anulado, servidor falso por `adb reverse`): apagado sin peticiones; al encender y abrir la app, 23 operaciones; una etiqueta, 1 operación; verificación correcta; apagado, etiquetar y reiniciar sin peticiones.
- **Sin probar:** la API real y Supabase, el móvil real, la reconciliación diaria esperando a que salte, la sesión caducada en el dispositivo y la restauración en el dispositivo (sí en pruebas).

### 17.8 Límites conocidos

- El estado no distingue cuentas: si se entra con otro usuario, lo ya enviado no se le reenvía. Apagar no lo reinicia.
- Las reglas de copia de Android **no excluyen el token** (`datastore/auth_prefs.preferences_pb`), ni en hábitos ni aquí; queda como estaba.

---

## 18. Bitácora de natación (E5)

### 18.1 Por qué existe

Health Connect no tiene campos para SWOLF, ciclos ni eficiencia, y la app solo lee lo reciente. Esos datos se anotan a mano y se guardan en una tabla propia, `ejercicio_natacion_bitacora`. **No se mezcla con `ejercicio_sesiones`** ni cambia su contrato: quien la muestre la relaciona con las sesiones del reloj solo por `fecha`.

### 18.2 Esquema

Clave `(usuario_id, numero)`. Obligatorios: la clave y `fecha`; el resto, opcional (`NULL` si no hay dato, nunca 0). Los números son `NUMERIC` no negativos.

| Columna | Contenido |
|---|---|
| `numero`, `fecha` | Número de sesión de la bitácora y día |
| `enfoque`, `observaciones` | Texto; `observaciones` conserva el original completo |
| `distancia_m`, `tiempo_seg`, `ritmo_medio_seg_100m`, `swolf` | Distancia, tiempo, ritmo medio (segundos por 100 m) y SWOLF |
| `largos` | Vueltas |
| `tiempo_total_seg`, `pausado_seg`, `nado_efectivo_seg`, `descanso_seg` | Tiempos en segundos |
| `ciclos`, `ciclos_por_largo`, `mov_brazo_por_largo`, `m_por_ciclo` | Brazada |
| `cadencia_media`, `cadencia_max` | Ciclos por minuto |
| `pulso_medio`, `pulso_max` | Pulsaciones por minuto |
| `mejor_ritmo_seg_100m`, `te_aerobico`, `kcal` | Mejor ritmo (u «óptimo»), efecto aeróbico y calorías |
| `actualizado_en` | Última escritura |

RLS activado y sin políticas; `anon` y `authenticated` sin permisos; `service_role` puede leer, insertar y actualizar.

### 18.3 Definiciones

- La piscina mide 25 m y una «vuelta» es un largo.
- «Tiempo» = tiempo total menos el pausado en el borde.
- «BPM» en la bitácora es cadencia de brazada en ciclos por minuto, no pulso: va a `cadencia_media` y `cadencia_max`.
- «ciclo» (nombre interno) = «brazada» (nombre visible) = brazada completa de ambos brazos; «movimientos de brazo» cuenta cada brazo por separado (el doble).
- Un ciclo son dos movimientos de brazo (movimientos = ciclos × 2). Cada columna guarda lo anotado; no se calcula una a partir de otra.
- **Excepciones:** en las sesiones #03 y #07 los valores «BPM» no cuadran con esa definición; `cadencia_media`, `cadencia_max`, `pulso_medio` y `pulso_max` quedan `NULL`. El texto original sigue en `observaciones`.

### 18.4 Añadir una sesión a mano

Comprueba que el proyecto de Supabase es `clpowitmhoibiuszetpg`. En el SQL Editor, pega la plantilla, cambia `TU_USUARIO` y los valores (todos inventados) y pon `NULL` en lo que no tengas. Los tiempos y ritmos van en segundos (10:00 = 600). Repetirla con el mismo `numero` **sustituye la fila entera**, sin duplicar.

<!-- plantilla-bitacora -->
```sql
INSERT INTO ejercicio_natacion_bitacora (
  usuario_id, numero, fecha, enfoque,
  distancia_m, tiempo_seg, ritmo_medio_seg_100m, swolf, largos,
  tiempo_total_seg, pausado_seg, nado_efectivo_seg, descanso_seg,
  ciclos, ciclos_por_largo, mov_brazo_por_largo, m_por_ciclo,
  cadencia_media, cadencia_max, pulso_medio, pulso_max,
  mejor_ritmo_seg_100m, te_aerobico, kcal, observaciones)
VALUES (
  (SELECT id FROM usuarios WHERE username = 'TU_USUARIO'), 99, '2030-01-15', 'Sesión inventada',
  500, 600, 120, 50, 20,
  660, 60, 540, 30,
  200, 10, 20, 2.5,
  25, 30, NULL, NULL,
  100, 2.0, 150, 'Texto inventado')
ON CONFLICT (usuario_id, numero) DO UPDATE SET
  fecha = excluded.fecha, enfoque = excluded.enfoque,
  distancia_m = excluded.distancia_m, tiempo_seg = excluded.tiempo_seg,
  ritmo_medio_seg_100m = excluded.ritmo_medio_seg_100m, swolf = excluded.swolf,
  largos = excluded.largos, tiempo_total_seg = excluded.tiempo_total_seg,
  pausado_seg = excluded.pausado_seg, nado_efectivo_seg = excluded.nado_efectivo_seg,
  descanso_seg = excluded.descanso_seg, ciclos = excluded.ciclos,
  ciclos_por_largo = excluded.ciclos_por_largo,
  mov_brazo_por_largo = excluded.mov_brazo_por_largo, m_por_ciclo = excluded.m_por_ciclo,
  cadencia_media = excluded.cadencia_media, cadencia_max = excluded.cadencia_max,
  pulso_medio = excluded.pulso_medio, pulso_max = excluded.pulso_max,
  mejor_ritmo_seg_100m = excluded.mejor_ritmo_seg_100m, te_aerobico = excluded.te_aerobico,
  kcal = excluded.kcal, observaciones = excluded.observaciones,
  actualizado_en = now();
```

La carga inicial con datos reales es un fichero aparte, **fuera del repositorio**.

### 18.5 Orden de despliegue (lo hace el usuario)

1. Comprobar que el proyecto es `clpowitmhoibiuszetpg` y pegar entera `015_ejercicio_natacion_bitacora.sql` en el SQL Editor (antes hacen falta las tablas de usuarios; la 014 no es requisito). Debe devolver 1 fila: RLS activado, `anon` y `authenticated` a `false`, `service_role` a `true`.
2. Ejecutar la carga de datos.
3. Desplegar el Worker (`npx wrangler deploy` desde `task-worker`) y comprobar que `GET /api/ejercicio/natacion` sin token responde 401.

Si la 015 ya está aplicada, la consulta de 14.4 devuelve además una fila de esta tabla, sin recuento.

---

## Anexo: fuentes

Consultadas el 27 dic 2026, en `developer.android.com/health-and-fitness/`:

- `health-connect/get-started`, `availability`, `data-types`, `read-data`, `aggregate-data`, `sync-data`, `features/steps`
- `guides/health-connect/publish/declare-access`, `guides/health-connect/plan/rate-limiting`

Además: `developer.android.com/jetpack/androidx/releases/health-connect`; referencia de `ExerciseSessionRecord`, `ExerciseSegment`, `ChangesResponse`, `DistanceRecord`, `HeartRateRecord` y `RestingHeartRateRecord` en `developer.android.com/reference/kotlin/androidx/health/connect/client/`; y `support.google.com/googleplay/android-developer/answer/12991134`.

Discrepancias vistas en la documentación: el `minSdk` de la librería figura como 26 en la guía y 24 en las notas de 1.2.0-alpha05 (no afecta: el proyecto usa 26). Las guías se contradicen sobre leer en segundo plano sin el permiso específico; aquí se asume que hace falta. Los nombres de las métricas de calorías y el de `StepsRecord` para agregados por día no se comprobaron en la referencia.
