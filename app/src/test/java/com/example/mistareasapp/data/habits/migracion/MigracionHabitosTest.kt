package com.example.mistareasapp.data.habits.migracion

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MigracionHabitosTest {
    private val dia = 20_000L // 2024-10-04

    private fun habito(id: Long) = mapOf<String, Any?>(
        "id" to id, "nombre" to "Ejemplo $id", "categoriaId" to 0L, "fechaInicio" to dia,
        "frecuencia" to "DIARIA", "alerta_activada" to 1L, "hora_alerta" to "18:00", "colorHex" to "#FF0000",
        "diasSemana" to "1, 3", "tramosLimite" to "", "archivado" to 0L
    )

    private fun registro(id: Long, habitoId: Long, fecha: Long, valor: Long) = mapOf<String, Any?>(
        "id" to id, "habitoId" to habitoId, "fecha" to fecha, "valorProgreso" to valor,
        "completado" to 1L, "valorProgresoDecimal" to 0.5
    )

    private fun datos(): DatosLocales = mapOf(
        "habitos" to listOf(habito(7)),
        "habitos_historial" to listOf(
            registro(2, 7, dia, 9), registro(1, 7, dia, 3), registro(3, 7, dia + 1, 1), registro(4, 99, dia, 1)
        ),
        "habitos_versiones" to listOf(mapOf<String, Any?>("id" to 5L, "habitoId" to 7L, "fechaInicio" to dia + 3))
    )

    @Test
    fun mapeaLosCamposDeRoomAlFormatoDeLaApi() {
        val h = preparar(datos()).de(TablaHabitos.HABITOS).filas.single()
        assertEquals(35, h.size)
        assertEquals("2024-10-04", h["fecha_inicio"]!!.jsonPrimitive.content)
        assertEquals("true", h["alerta_activada"]!!.jsonPrimitive.content)
        assertEquals("false", h["archivado"]!!.jsonPrimitive.content)
        assertEquals("#FF0000", h["color_hex"]!!.jsonPrimitive.content)
        assertEquals("1,3", h["dias_semana"]!!.jsonPrimitive.content)
        assertEquals(JsonNull, h["tramos_limite"])
        assertEquals(JsonNull, h["objetivo_valor"])
    }

    @Test
    fun reduceLosRepetidosDelDiaYApartaHuerfanos() {
        val preparacion = preparar(datos())
        val registros = preparacion.de(TablaHabitos.REGISTROS)
        assertEquals(listOf(4, 2, 1, 1), listOf(registros.enLocal, registros.filas.size, registros.reducidas, registros.huerfanas))
        assertEquals(9, registros.filas.first()["valor_progreso"]!!.jsonPrimitive.int)
        assertEquals(2, registros.filas.first()["id_local"]!!.jsonPrimitive.int)
        assertEquals(1, preparacion.habitosSinVersionInicial)
    }

    @Test
    fun lasOperacionesVanDePadresAHijos() {
        val ops = operaciones(preparar(datos()), "2027-01-01T10:00:00Z")
        assertEquals(
            listOf("habitos", "habitos_versiones", "habitos_registros", "habitos_registros"),
            ops.map { it["tabla"]!!.jsonPrimitive.content }
        )
        assertEquals("upsert", ops.first()["accion"]!!.jsonPrimitive.content)
    }

    private fun op(i: Int, relleno: Int = 0) = JsonObject(
        mapOf("tabla" to JsonPrimitive("habitos"), "n" to JsonPrimitive(i), "x" to JsonPrimitive("ñ".repeat(relleno)))
    )

    @Test
    fun losLotesRespetanElNumeroElTamanoYElOrden() {
        val porNumero = lotes(List(1201) { op(it) })
        assertEquals(listOf(500, 500, 201), porNumero.map { it.size })
        assertEquals(List(1201) { op(it) }, porNumero.flatten())

        val porTamano = lotes(List(10) { op(it, 1000) }, maxBytes = 5000)
        assertTrue(porTamano.all { cuerpoLote(it).toByteArray().size <= 5000 })
        assertEquals(10, porTamano.sumOf { it.size })
        assertEquals(2, porTamano.first().size)
    }

    @Test
    fun laSubidaReintentaParteElLoteYTraduceRechazos() = runBlocking {
        val tamanos = mutableListOf<Int>()
        val resultado = subir(
            List(200) { op(it) },
            enviar = { lote ->
                tamanos.add(lote.size)
                if (lote.size > 100) throw ErrorNube.Servidor(503)
                RespuestaLote(lote.size - 1, listOf(Rechazo(0, "Valor fuera de rango")))
            },
            esperar = {}
        )
        assertEquals(listOf(200, 200, 200, 100, 100), tamanos)
        assertEquals(200, resultado.enviadas)
        assertEquals(198, resultado.aplicadas)
        assertEquals("habitos: Valor fuera de rango", resultado.rechazadas.first())
    }

    @Test
    fun conSesionCaducadaNoSeReintenta() {
        var llamadas = 0
        val error = runCatching {
            runBlocking { subir(listOf(op(1)), enviar = { llamadas++; throw ErrorNube.SesionCaducada() }, esperar = {}) }
        }.exceptionOrNull()
        assertTrue(error is ErrorNube.SesionCaducada)
        assertEquals(1, llamadas)
    }

    @Test
    fun laVerificacionCoincideODetallaDiferencias() {
        val local = preparar(datos())
        val servidor = TablaHabitos.entries.associateWith { local.de(it).filas }
        assertEquals(emptyList<String>(), comparar(local, servidor))

        val registros = local.de(TablaHabitos.REGISTROS).filas
        val cambiado = JsonObject(registros.first() + ("valor_progreso" to JsonPrimitive(8)))
        val distinto = comparar(local, servidor + (TablaHabitos.REGISTROS to listOf(cambiado) + registros.drop(1)))
        assertEquals(listOf("Ejemplo 7: suma de valores 10 en el móvil y 9 en la nube"), distinto)

        val faltan = comparar(local, servidor + (TablaHabitos.REGISTROS to emptyList()))
        assertTrue(faltan.first().startsWith("Registros: 2 en el móvil y 0"))
        assertTrue(faltan.any { "días registrados" in it })
    }

    @Test
    fun laCopiaLlevaVersionRecuentosYColumnasDeRoom() {
        val copia = Json.parseToJsonElement(construirCopia(datos(), "2027-01-01T10:00:00Z")).jsonObject
        assertEquals("habitos", copia["modulo"]!!.jsonPrimitive.content)
        assertEquals(VERSION_COPIA, copia["version"]!!.jsonPrimitive.int)
        val filas = copia["filas"]!!.jsonObject
        assertEquals(7, filas.size)
        assertEquals(4, filas["habitos_historial"]!!.jsonPrimitive.int)
        assertEquals(0, filas["habitos_pausas"]!!.jsonPrimitive.int)
        // La copia conserva todo, también los repetidos y los huérfanos
        assertEquals(4, copia["habitos_historial"]!!.jsonArray.size)
        assertEquals("18:00", copia["habitos"]!!.jsonArray[0].jsonObject["hora_alerta"]!!.jsonPrimitive.content)
    }
}
