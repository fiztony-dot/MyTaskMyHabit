package com.example.mistareasapp.core.notifications.habits

/** [deAyer]: la alerta era de ayer y el aviso sale pasada la medianoche. */
fun textoAlerta(nombre: String, resultado: HabitoAlertaResultado, deAyer: Boolean): String {
    val llevas = "${resultado.cumplidos}/${resultado.objetivo} $nombre"
    val quedan = "quedan ${resultado.diasRestantes} días"
    return when (resultado.tipo) {
        TipoAlertaHabito.DIARIA ->
            if (deAyer) "Ayer no registraste $nombre" else "Aún no has registrado $nombre hoy"
        TipoAlertaHabito.SEMANAL ->
            if (deAyer) "Ayer estaba en riesgo: llevabas $llevas esa semana"
            else "En riesgo: llevas $llevas esta semana y $quedan"
        TipoAlertaHabito.MENSUAL ->
            if (deAyer) "Ayer estaba en riesgo: llevabas $llevas ese mes"
            else "En riesgo: llevas $llevas este mes y $quedan"
    }
}
