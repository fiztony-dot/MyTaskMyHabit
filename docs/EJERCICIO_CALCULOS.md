# Ejercicio: dónde se calcula cada cosa (análisis, 30 dic 2026)

Solo análisis: no se ha cambiado código, datos ni SQL. Sin cifras reales de sesiones.

**Acordado:** la PWA muestra, no calcula. **Hoy no se cumple:** `web/src/lib/ejercicio/` suma, promedia, compara y une fuentes.

## 1. Tiempos: por qué la PWA no coincide con Zepp

| Dato | Dónde está | Qué es |
|---|---|---|
| `duracionSeg` | `salud_db`, nube y API | De inicio a fin, con las paradas |
| `activoSeg` | `salud_db`, nube y API | De inicio a fin menos pausas (39) y descansos (44) |

La PWA usaba `duracionSeg` (`lib/ejercicio/sesiones.js`, `unir`). **Corregido el 30 dic 2026:** usa `activoSeg` y, si falta, `duracionSeg`.

Comprobado en una natación en piscina y una carrera (solo esas dos):

- `activoSeg` coincide con el tiempo de Zepp con pocos segundos de diferencia.
- Inicio a fin no coincide; la diferencia son las pausas.
- No llegaron descansos (44): «menos pausas» y «menos pausas y descansos» dan lo mismo. No se puede decidir entre ambas con estas dos sesiones.
- Sumar solo los tramos de ejercicio queda algo por debajo (hay huecos de segundos sin tramo).
- El tipo de tramo de ejercicio depende del deporte (carrera, estilo de nado).

**Cambio hecho para enseñar lo mismo que Zepp:** en `unir`, `durSeg: s.activoSeg ?? s.duracionSeg ?? b?.tiempoSeg ?? null`. No depende de la ventana de pegado, ni de Android, Worker o SQL. Afecta a totales, barras, comparativas y marcas, que pasan todos a tiempo activo. La barra «Tiempo de la sesión» sigue enseñando el total y las pausas. La PWA redondea a minutos; para ver minutos y segundos en la sesión, usar `reloj`.

### Pulso medio

`FuenteHealthConnect.metricas` pide a Health Connect el agregado `BPM_AVG` entre el inicio y el fin: **incluye los ratos parado**. Es la causa probable de que salga más bajo que en Zepp, pero **no está comprobada**: la app no guarda las muestras de pulso.

Para igualarlo habría que pedir el agregado de cada intervalo sin pausa y ponderar por duración (Android, `ImportadorEjercicio` y `FuenteHealthConnect`). Conviene probar antes que da lo de Zepp. La relectura solo recalcula los últimos 7 días: las sesiones anteriores conservarían el valor actual salvo que se reimporten.

## 2. Qué calcula hoy la PWA y dónde podría calcularse

| Cálculo | Fuera de la PWA |
|---|---|
| Unir Health Connect y bitácora (por fecha y orden) y rellenar huecos de una con la otra | Worker o vista en la base. Android solo si tiene la bitácora |
| Deporte de cada sesión (etiqueta manual o tipo) y catálogo | Worker |
| Límites de día, semana, mes y año | Worker (la PWA manda la fecha de hoy) |
| Cifra principal: nº de entrenamientos, tiempo, distancia, calorías, días con ejercicio, avance del objetivo semanal, desde cuándo hay datos | Worker o función SQL |
| Tarjeta por deporte: sesiones, tiempo, distancia, pulso medio, SWOLF medio o calorías, % del tiempo, orden, última sesión | Worker o función SQL |
| Variación frente al periodo anterior | Worker o función SQL |
| Calendario: total y sesiones de cada día; día elegido por defecto | Worker (elegir el día puede quedar en la PWA) |
| Año: total por mes y deporte | Worker o función SQL |
| Vista de deporte: totales, ritmo y SWOLF medios, duración media, barras por día o mes y cuál es la mejor | Worker o función SQL |
| Marcas personales (más larga, más distancia, mejor ritmo, mejor SWOLF) | Worker o función SQL |
| Serie de evolución (ritmo, SWOLF, brazadas, metros, cadencia) | Worker da los valores; la PWA los dibuja |
| Comparación de una sesión con tu media | Worker o función SQL |
| Tiempo de la sesión: nadando, descanso, pausado y sus porcentajes | Android (por sesión) o Worker |
| Sesión anterior y siguiente | Worker |

En la PWA quedarían el formato de textos, la altura de barras y puntos y la navegación.

## 3. Ventana de pegado

| | En Android | En la PWA |
|---|---|---|
| Encontrar la sesión | Con la sesión delante, sin red | Contra lo que haya en la nube; si falta, se une al llegar |
| Guardado | Tabla nueva en `salud_db` (cambia el esquema) y envío | Ruta `POST` nueva en el Worker |
| Bitácora ya cargada | Hay que bajarla una vez con `GET /api/ejercicio/natacion` y guardarla | Ya está donde debe |
| SQL | Ninguno para la tabla (`service_role` ya puede insertar y actualizar) | Igual |
| Copias y borrado | Nuevas reglas: copia, restauración y conflictos entre móvil y nube | Sin cambios en el móvil |
| La PWA | Sigue de solo lectura | Deja de ser de solo lectura |

Al pegar, `Sesión` es el número (clave con el usuario): repetir sustituye. La unión es por fecha y orden, así que con dos nataciones el mismo día manda el orden. La plantilla no trae distancia, tiempos, pulso ni calorías: salen de la sesión del reloj. Sustituir una fila antigua con la plantilla no debe vaciar las columnas que la plantilla no trae. El texto se interpreta en el Worker o en Android, no en la PWA.

Bajar la bitácora al móvil: una descarga paginada al actualizar la app, con `(usuario, numero)` como clave para no duplicar. Lo cargado a mano después en Supabase exigiría volver a bajar.

## 4. Opciones

| | 1. Calcula el Worker | 2. Calcula la base de datos | 3. Calcula Android y sube resúmenes |
|---|---|---|---|
| Qué es | El Worker entrega cada pantalla ya calculada; la lógica de `modelo.js` se traslada | Vistas y funciones SQL | El móvil calcula y envía tablas de resumen |
| Coste | Medio-bajo: mismo lenguaje y pruebas | Medio-alto | Alto: bitácora en el móvil, tablas, rutas y SQL |
| Riesgo | Bajo; medir el tiempo de CPU del Worker | Medio: SQL a mano y pruebas difíciles | Alto: dos copias de la verdad |
| Si el móvil no ha sincronizado | Se ve lo que hay en la nube; falta lo último y se puede pegar igualmente | Igual | Todo lo calculado queda viejo, incluidos «hoy» y «esta semana», y lo pegado no se refleja |

**Recomendación: opción 1**, con la ventana de pegado en la PWA. Orden propuesto:

1. Tiempo activo en la PWA (hecho).
2. Trasladar los cálculos al Worker.
3. Ventana de pegado y su ruta `POST` (hecho el 30 dic 2026, antes que el 2; ver `EJERCICIO_HEALTH_CONNECT.md`, 18.6).
4. Aparte, pulso sin paradas en Android, si la prueba confirma que coincide con Zepp.
