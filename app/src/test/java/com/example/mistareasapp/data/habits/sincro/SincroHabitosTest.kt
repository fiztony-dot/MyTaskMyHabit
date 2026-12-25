package com.example.mistareasapp.data.habits.sincro

import com.example.mistareasapp.data.habits.migracion.ErrorNube
import com.example.mistareasapp.data.habits.migracion.Rechazo
import com.example.mistareasapp.data.habits.migracion.RespuestaLote
import com.example.mistareasapp.data.habits.migracion.TablaHabitos
import com.example.mistareasapp.data.habits.migracion.cuerpoLote
import java.io.File
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SincroHabitosTest {
    @get:Rule val carpeta = TemporaryFolder()

    private fun json(texto: String) = Json.parseToJsonElement(texto) as JsonObject
    private fun registro(dia: Int, valor: Int, extra: String = "") =
        "REGISTROS|7|2027-01-%02d".format(dia) to
            json("""{"habito_id":7,"fecha":"2027-01-%02d","valor_progreso":$valor,"id_local":$dia$extra}""".format(dia))
    private val habito = "HABITOS|7" to json("""{"id":7,"nombre":"Ejemplo"}""")
    private val iniciado = EstadoSincro(iniciado = true)

    private fun conCola(actual: Map<String, JsonObject>) = AlmacenSincro(File(carpeta.newFolder(), "cola.json"))
        .also { runBlocking { it.actualizar { _ -> detectar(iniciado, actual, "t1") } } }

    private fun todoBien(lote: List<JsonObject>) = RespuestaLote(lote.size, emptyList())

    // ── Fusión ──────────────────────────────────────────────────────────────

    @Test
    fun variosCambiosSobreLaMismaFilaDejanSoloElUltimo() {
        val clave = registro(1, 1).first
        var estado = detectar(iniciado, mapOf(habito, registro(1, 1)), "t1")
        estado = detectar(estado, mapOf(habito, registro(1, 2)), "t2") // guardar + guardar
        assertEquals("t2" to false, estado.pendientes.getValue(clave).let { it.clienteEn to it.borrar })
        estado = detectar(estado, mapOf(habito), "t3") // guardar + borrar
        assertEquals("t3" to true, estado.pendientes.getValue(clave).let { it.clienteEn to it.borrar })
        assertEquals(json("""{"habito_id":7,"fecha":"2027-01-01"}"""), estado.pendientes.getValue(clave).clave)
        estado = detectar(estado, mapOf(habito, registro(1, 3)), "t4") // borrar + guardar
        assertEquals("t4" to false, estado.pendientes.getValue(clave).let { it.clienteEn to it.borrar })
        assertEquals(2, estado.pendientes.size)
    }

    @Test
    fun sinCambiosNoSeEncolaNada() {
        val actual = mapOf(habito, registro(1, 1))
        val estado = detectar(iniciado, actual, "t1").copy(pendientes = emptyMap())
        assertEquals(estado, detectar(estado, actual, "t2"))
    }

    @Test
    fun losBorradosMasivosEsperanConfirmacion() {
        val actual = mapOf(habito, registro(1, 1))
        val estado = detectar(iniciado, actual, "t1").copy(pendientes = emptyMap())
        val retenido = detectar(estado, emptyMap(), "t2")
        assertEquals(2, retenido.borradosRetenidos)
        assertTrue(retenido.pendientes.isEmpty())
        val confirmado = detectar(retenido, emptyMap(), "t3", permitirMasivo = true)
        assertEquals(2, confirmado.pendientes.values.count { it.borrar })
        assertEquals(0, confirmado.borradosRetenidos)
    }

    // ── Envío ───────────────────────────────────────────────────────────────

    @Test
    fun enviaLoActualEnLotesDe500YVaciaLaCola() = runBlocking {
        val actual = (1..1200).associate { "HABITOS|$it" to json("""{"id":$it}""") } 
        val almacen = conCola(actual)
        val lotes = mutableListOf<List<JsonObject>>()
        val ahora = actual + ("HABITOS|1" to json("""{"id":1,"nombre":"nuevo"}"""))
        enviarCola(almacen, ahora, { lotes.add(it); todoBien(it) }, {})
        assertEquals(listOf(500, 500, 200), lotes.map { it.size })
        assertTrue(lotes.all { cuerpoLote(it).toByteArray().size <= 500 * 1024 })
        assertTrue("nuevo" in lotes.first().first().toString())
        assertTrue(almacen.leer().pendientes.isEmpty())
    }

    @Test
    fun respetaElLimiteDeTamanoDelLote() = runBlocking {
        val grande = "x".repeat(4000)
        val almacen = conCola((1..300).associate { "HABITOS|$it" to json("""{"id":$it,"d":"$grande"}""") })
        val tamanos = mutableListOf<Int>()
        enviarCola(almacen, (1..300).associate { "HABITOS|$it" to json("""{"id":$it,"d":"$grande"}""") },
            { tamanos.add(cuerpoLote(it).toByteArray().size); todoBien(it) }, {})
        assertTrue(tamanos.size > 1 && tamanos.all { it <= 500 * 1024 })
    }

    @Test
    fun sinRedSeConservaLaColaYSeReintenta() = runBlocking {
        val actual = mapOf(habito)
        val almacen = conCola(actual)
        val error = runCatching { enviarCola(almacen, actual, { throw ErrorNube.SinRed() }, {}) }.exceptionOrNull()
        val (estado, reintentar) = trasError(almacen.leer(), error as ErrorNube)
        assertTrue(reintentar)
        assertEquals(1, estado.pendientes.size)
    }

    @Test
    fun laSesionCaducadaPausaSinPerderLaCola() {
        val estado = detectar(iniciado, mapOf(habito), "t1")
        val (tras, reintentar) = trasError(estado, ErrorNube.SesionCaducada())
        assertEquals(false, reintentar)
        assertTrue(tras.sesionCaducada)
        assertEquals(estado.pendientes, tras.pendientes)
    }

    @Test
    fun anteUnFalloDelServidorEsperaCadaVezMas() = runBlocking {
        val actual = mapOf(habito)
        val esperas = mutableListOf<Long>()
        var intentos = 0
        enviarCola(conCola(actual), actual, { if (++intentos < 3) throw ErrorNube.Servidor(503); todoBien(it) }, { esperas.add(it) })
        assertEquals(listOf(2_000L, 8_000L), esperas)
    }

    @Test
    fun laFilaRechazadaSeApartaYNoBloqueaNiSeReintenta() = runBlocking {
        val actual = mapOf(habito, registro(1, 1))
        val almacen = conCola(actual)
        enviarCola(almacen, actual, { RespuestaLote(1, listOf(Rechazo(1, "Valor fuera de rango"))) }, {})
        val estado = almacen.leer()
        assertTrue(estado.pendientes.isEmpty())
        assertEquals("Valor fuera de rango", estado.rechazadas.getValue(registro(1, 1).first).motivo)
        assertTrue(detectar(estado, actual, "t2").pendientes.isEmpty())
        val enNube = mapOf(TablaHabitos.HABITOS to listOf(habito.second))
        assertTrue(reconciliar(estado, actual, enNube, "t2").pendientes.isEmpty())
        // Si la fila cambia, se vuelve a intentar
        assertEquals(1, detectar(estado, mapOf(habito, registro(1, 2)), "t3").pendientes.size)
    }

    @Test
    fun loMarcadoDuranteElEnvioSiguePendiente() = runBlocking {
        val actual = mapOf(habito)
        val almacen = conCola(actual)
        enviarCola(almacen, actual, { lote ->
            almacen.actualizar { detectar(it, mapOf("HABITOS|7" to json("""{"id":7,"nombre":"otro"}""")), "t2") }
            todoBien(lote)
        }, {})
        assertEquals("t2", almacen.leer().pendientes.getValue("HABITOS|7").clienteEn)
    }

    // ── Persistencia y reconciliación ───────────────────────────────────────

    @Test
    fun laColaSobreviveAUnReinicio() = runBlocking {
        val fichero = File(carpeta.newFolder(), "cola.json")
        val estado = detectar(iniciado, mapOf(habito, registro(1, 1)), "t1")
        AlmacenSincro(fichero).actualizar { estado }
        assertEquals(estado, AlmacenSincro(fichero).leer())
        fichero.writeText("roto")
        assertEquals(EstadoSincro(), AlmacenSincro(fichero).leer())
    }

    @Test
    fun laReconciliacionEncolaSoloLoQueDifiere() {
        val local = mapOf(
            "HABITOS|7" to json("""{"id":7,"hora_alerta":"18:00","limite_maximo":2.0,"tramos_limite":"[{\"desde\":0.0,\"hasta\":null,\"porcentaje\":100}]"}"""),
            registro(1, 1), registro(2, 5), registro(3, 1)
        )
        val enNube = mapOf(
            TablaHabitos.HABITOS to listOf(json("""{"id":7,"hora_alerta":"18:00:00","limite_maximo":2,"tramos_limite":[{"porcentaje":100,"hasta":null,"desde":0}]}""")),
            TablaHabitos.REGISTROS to listOf(registro(1, 1).second, registro(2, 4).second, registro(4, 1).second)
        )
        val estado = reconciliar(EstadoSincro(), local, enNube, "t1")
        assertNull(estado.pendientes["HABITOS|7"])
        assertNull(estado.pendientes[registro(1, 1).first])
        assertEquals(
            mapOf(registro(2, 5).first to false, registro(3, 1).first to false, registro(4, 1).first to true),
            estado.pendientes.mapValues { it.value.borrar }
        )
        assertEquals("7", estado.pendientes.getValue(registro(4, 1).first).clave.getValue("habito_id").jsonPrimitive.content)
        assertEquals(JsonPrimitive(7), habito.second["id"])
    }
}
