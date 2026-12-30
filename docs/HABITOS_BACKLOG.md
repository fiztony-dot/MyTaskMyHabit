# Backlog de Hábitos

Estado a 29 de diciembre de 2026. El detalle está en [HABITOS_GESTION_PWA.md](HABITOS_GESTION_PWA.md) (secciones 9 a 11).

## 1. Gestión de hábitos desde la PWA

Hoy la PWA es solo lectura. Hecho: el análisis (H7) y la fase 0, protección del histórico en Android (H8).

Ya decidido: los cambios quedan «pendientes» hasta que el móvil los aplica, y desde la PWA los hábitos solo se archivan, no se borran.

| Fase | Qué se hace | Toca | Riesgo | Estado |
|---|---|---|---|---|
| 1 | Cola de órdenes: tabla y rutas, sin nadie que las use | SQL, Worker | Bajo | Sin empezar |
| 2 | El móvil baja y aplica las órdenes | Android | Alto | Sin empezar |
| 3 | Crear hábitos y categorías; editar datos sin efecto en los cálculos | PWA | Bajo-medio | Sin empezar |
| 4 | Pausar, reanudar, archivar y desarchivar | PWA | Medio | Sin empezar |
| 5 | Cambiar el objetivo, con vista previa de los periodos afectados | PWA | Alto | Sin empezar |

### Preguntas abiertas antes de las fases 3 a 5

| Pregunta | Recomendación |
|---|---|
| ¿Se puede cambiar la frecuencia o el tipo de un hábito con histórico? | No desde la PWA; archivar y crear otro |
| ¿Fechas de vigencia y de pausa en el pasado? | Vigencia sí, con vista previa; pausa sí; reanudación nunca anterior al inicio |
| ¿La PWA podrá crear hábitos de límite máximo, con tramos y UBE? | Crear con los tramos por defecto; editar tramos, más adelante |
| ¿Entran ordenar, archivar y borrar periodos de pausa? | Ordenar y archivar sí; borrar periodos de pausa no |

## 2. Pendiente de decisión (Android y datos)

**Hecho (29 dic 2026):** pausa con fecha futura. El hábito solo figura en pausa desde la fecha de inicio (Android `dfacd33`; PWA en el commit siguiente, «A-H2 … (PWA y docs)»). Sin cambiar el modelo de datos.

| Tema | Efecto actual | Arreglo posible | Toca datos o cifras | Riesgo |
|---|---|---|---|---|
| Categorías empatadas en `orden` | Las flechas no las mueven | Renumerarlas | Datos | Bajo |
| Hábitos antiguos sin versión inicial | El tramo anterior usa la primera versión | Rellenar las versiones | Datos | Medio |
| Frecuencia, tipo, medición y días salen del hábito actual | Cambiarlos reinterpreta el pasado | Leerlos de la versión | Cifras ya calculadas | Alto |

## 3. Alertas

- Con ahorro de batería, un ciclo puede retrasarse y saltarse el aviso.

Los otros defectos que [HABITOS_MIGRACION.md](HABITOS_MIGRACION.md) (sección 1.5) da por abiertos o corregidos no requieren trabajo. En concreto, el 4 (avisar aunque hoy ya esté marcado) figura allí como abierto, pero el código actual ya no avisa en ese caso.

## 4. Comprobaciones pendientes

- Comparar los cálculos de antes y después de H8 con una copia JSON de hábitos. Falta la ruta del archivo, que debe quedar fuera del repositorio.

## 5. Antes de ofrecer la restauración desde la nube

No está en ninguna fase. Un móvil nuevo crea categorías y hábitos de ejemplo con ids 1, 2, 3…, que habría que tratar antes de restaurar en él desde la nube.

## Hecho recientemente

- Prueba en el móvil con `ZZPRUEBA2`: correcta.
- Móvil con la última versión (comprobado el 29 de diciembre).
- A-H1, textos de pausas y «> 50 %» en Android (`fd1f290`).
- H14 y H15.
- PWA: H9 a H15 (rediseño y ajustes).

## 6. Ideas y decisiones abiertas

- Registrar o crear hábitos por voz en la PWA: interesa, sin decidir.
- Decidir si se quita o no el Ranking del Resumen de Hábitos (se dejó porque dije que me gustaba).
- Tira de días del hábito en el Resumen (idea aparcada; hoy está la vista «Por día» del mapa de calor en «Por hábito»).
- Hábitos por voz con MyListener: aparcado desde el 29/11 por complejidad (cantidad, máximo, subtareas).
- Diferencia de cálculo entre Android (siempre todo el historial) y la PWA (rango elegido): documentada, sin decidir si se cambia.
- Redondeo: un global que caiga justo en .5 podría redondearse distinto en Android y en la PWA; no visto en la práctica.
- Alertas con una pausa que empieza a mitad de semana o de mes: los «días que quedan» aún cuentan los posteriores al inicio de la pausa, así que el aviso de último día posible podría no saltar.

## 7. Tareas por voz (`VozTaskParser.kt`)

Vistos al copiar las reglas a la PWA (30 dic 2026). Android no se ha tocado.

**Pendiente solo en Android** (la PWA ya lo hace bien):

- «ya» da prioridad alta también dentro de otra palabra («playa», «proyecto»).
- El título sale sin tildes ni eñes («reunión» → «Reunion», «año» → «Ano»).
- Cualquier «a la…» o «a las…» sale del título aunque no sea una hora: «ir a la playa» → «Ir».
- «mañana por la mañana» pone hoy, y deja «por la» en el título.

**Pendiente en Android y en la PWA** (la PWA lo copia):

- «mañana por la tarde» y «mañana por la noche» ponen **hoy**.
- «por la mañana» deja «por la» en el título, y «de la mañana», «de la»; «a las 9 de la mañana» pone mañana.
- «el viernes» deja «el» en el título.
- Una hora en letra detrás de otro «a la…» no se reconoce («ir a la playa a las cinco»). La PWA la deja en el título.
- Una hora sin día se guarda sin fecha (en la PWA el formulario pide el día).

La PWA está en `task-worker/src/voz-tarea.js` y sus pruebas.
