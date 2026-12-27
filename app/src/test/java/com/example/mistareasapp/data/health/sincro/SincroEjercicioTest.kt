package com.example.mistareasapp.data.health.sincro

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.mistareasapp.core.backup.CopiasSalud
import com.example.mistareasapp.data.habits.migracion.lotes
import com.example.mistareasapp.data.habits.migracion.cuerpoLote
import com.example.mistareasapp.data.health.EtiquetaEntidad
import com.example.mistareasapp.data.health.PasosDiaEntidad
import com.example.mistareasapp.data.health.ReposoEntidad
import com.example.mistareasapp.data.health.SaludDatabase
import com.example.mistareasapp.data.health.SegmentoEntidad
import com.example.mistareasapp.data.health.SesionEntidad
import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp
import java.io.File
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowLog

/** Todos los datos son inventados y el servidor es falso: nada sale del PC. */
@RunWith(RobolectricTestRunner::class)
class SincroEjercicioTest {
    @get:Rule val carpeta = TemporaryFolder()
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val dao get() = SaludDatabase.obtener(context).dao()

    private var ahora: Instant = Instant.parse("2027-03-10T12:00:00Z")
    private val servidor = MockWebServer()
    private val cliente = HttpClient(OkHttp)
    private lateinit var almacen: AlmacenEnvio

    /** Cuerpos de los lotes recibidos. */
    private val lotesRecibidos = mutableListOf<List<JsonObject>>()
    private val consultas = mutableListOf<String>()
    /** Lo guardado en la «nube»: clave → datos. */
    private val nube = LinkedHashMap<String, JsonObject>()
    private var fallo: MockResponse? = null
    private var rechazar: (JsonObject) -> String? = { null }
    private var alRecibir: () -> Unit = {}

    private val falso = object : Dispatcher() {
        override fun dispatch(request: RecordedRequest): MockResponse {
            fallo?.let { return it }
            val ruta = request.path!!
            if (request.method == "GET") {
                consultas += ruta
                val dentro = { d: JsonObject ->
                    val fecha = d.texto("fecha")
                    fecha >= ruta.substringAfter("desde=").take(10) && fecha <= ruta.substringAfter("hasta=").take(10)
                }
                fun filas(tipo: String) = nube.filterKeys { it.startsWith(tipo) }.values.filter(dentro)
                val cuerpo = if ("sesiones" in ruta) """{"sesiones":${filas(SESION)},"hayMas":false}"""
                else """{"pasos":${filas(PASOS)},"fcReposo":${filas(REPOSO)},"hayMas":false}"""
                return MockResponse().setBody(cuerpo)
            }
            val ops = Json.parseToJsonElement(request.body.readUtf8()).jsonObject
                .getValue("ops").jsonArray.map { it.jsonObject }
            lotesRecibidos += ops
            alRecibir()
            var aplicadas = 0
            var ignoradas = 0
            val rechazadas = mutableListOf<String>()
            ops.forEachIndexed { i, op ->
                val codigo = rechazar(op)
                val datos = op.getValue("datos").jsonObject
                val clave = op.texto("tipo") + "|" + (datos["inicio"] ?: datos.getValue("fecha")).jsonPrimitive.content
                when {
                    codigo != null -> rechazadas += """{"indice":$i,"codigo":"$codigo"}"""
                    nube[clave] == datos -> ignoradas++
                    else -> { nube[clave] = datos; aplicadas++ }
                }
            }
            return MockResponse().setBody(
                """{"aplicadas":$aplicadas,"ignoradas":$ignoradas,"rechazadas":[${rechazadas.joinToString(",")}]}"""
            )
        }
    }

    private fun JsonObject.texto(campo: String) = getValue(campo).jsonPrimitive.content

    @Before fun preparar() {
        servidor.dispatcher = falso
        servidor.start()
        almacen = AlmacenEnvio(File(carpeta.root, "envio.json"))
        almacen.actualizar { it.copy(activo = true) }
    }

    @After fun cerrar() {
        servidor.shutdown()
        cliente.close()
        SaludDatabase.cerrar()
    }

    private fun enviador(destino: AlmacenEnvio = almacen) = EnviadorEjercicio(
        { SaludDatabase.obtener(context) }, destino,
        ApiEjercicio(cliente, servidor.url("").toString().removeSuffix("/")),
        { ahora }, {}
    )

    private fun enviar(destino: AlmacenEnvio = almacen) = runBlocking { enviador(destino).enviar() }

    private val inicio = Instant.parse("2027-03-09T18:00:00Z").toEpochMilli()

    private fun sesion(n: Int = 0, eliminada: Boolean = false) = SesionEntidad(
        "com.inventada.reloj", inicio + n * 3_600_000L, "hc$n", inicio + n * 3_600_000L + 1_800_000, 3600,
        "2027-03-09", 74, "Título inventado", 1800, 1500, 987.5, null, null, 123, null, inicio,
        if (eliminada) inicio else null
    )

    private fun datos() = runBlocking {
        dao.guardarSesion(
            sesion(),
            listOf(
                SegmentoEntidad("com.inventada.reloj", inicio, 0, inicio, inicio + 60_000, 62, 0),
                SegmentoEntidad("com.inventada.reloj", inicio, 1, inicio + 60_000, inicio + 90_000, 39, 12)
            )
        )
        dao.insertar(PasosDiaEntidad("2027-03-09", 4321, null, 7000, 1))
        dao.insertar(ReposoEntidad("2027-03-09", 57, 1))
    }

    private fun operaciones() = lotesRecibidos.flatten()

    @Test fun `la fila sale completa, con null en lo ausente y sin borrados`() {
        datos()
        assertTrue(enviar())
        val ops = operaciones().associateBy { it.texto("tipo") }
        assertEquals(setOf(SESION, PASOS, REPOSO), ops.keys)
        ops.values.forEach { assertEquals(setOf("tipo", "clienteEn", "datos"), it.keys) }
        val sesion = ops.getValue(SESION).getValue("datos").jsonObject
        assertEquals(
            setOf(
                "origen", "inicio", "fin", "desfaseSeg", "fecha", "tipo", "titulo", "etiqueta", "duracionSeg",
                "activoSeg", "distanciaM", "kcalActivas", "kcalTotales", "fcMedia", "fcMaxima", "segmentos"
            ), sesion.keys
        )
        assertEquals("2027-03-09T18:00:00Z", sesion.texto("inicio"))
        listOf("etiqueta", "kcalActivas", "kcalTotales", "fcMaxima").forEach { assertEquals(JsonNull, sesion[it]) }
        val tramos = sesion.getValue("segmentos").jsonArray.map { it.jsonObject }
        assertEquals(JsonNull, tramos[0]["repeticiones"])
        assertEquals("12", tramos[1].texto("repeticiones"))
        assertEquals(JsonNull, ops.getValue(PASOS).getValue("datos").jsonObject["distanciaM"])
        assertEquals(0, almacen.leer().porEnviar)
        assertEquals(ahora.toEpochMilli(), almacen.leer().ultimaCorrectaMs)
    }

    @Test fun `no reenvia lo ya enviado, tampoco al reabrir`() {
        datos()
        enviar()
        ahora = ahora.plusSeconds(60)
        enviar()
        enviar(AlmacenEnvio(File(carpeta.root, "envio.json")))
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `cambiar solo la etiqueta genera una operacion con hora nueva`() {
        datos()
        enviar()
        ahora = ahora.plusSeconds(60)
        runBlocking { dao.etiquetar(EtiquetaEntidad("com.inventada.reloj", inicio, "Etiqueta inventada")) }
        enviar()
        val nueva = lotesRecibidos.last().single()
        assertEquals("Etiqueta inventada", nueva.getValue("datos").jsonObject.texto("etiqueta"))
        assertEquals(ahora.toString(), nueva.texto("clienteEn"))
        // Quitarla también es un cambio
        runBlocking { dao.quitarEtiqueta("com.inventada.reloj", inicio) }
        enviar()
        assertEquals(JsonNull, lotesRecibidos.last().single().getValue("datos").jsonObject["etiqueta"])
    }

    @Test fun `lo eliminado o ausente no se envia ni se borra en la nube`() {
        datos()
        enviar()
        runBlocking { dao.actualizar(sesion(eliminada = true)) }
        SaludDatabase.obtener(context).openHelper.writableDatabase.execSQL("DELETE FROM ejercicio_pasos_diarios")
        enviar()
        assertEquals(1, servidor.requestCount)
        assertEquals(3, nube.size)
        assertTrue(operaciones().none { "eliminada" in it })
    }

    @Test fun `los lotes respetan 500 operaciones y 512 KB`() {
        runBlocking { repeat(1203) { dao.insertar(ReposoEntidad(LocalDate.of(2023, 1, 1).plusDays(it.toLong()).toString(), 60, 1)) } }
        enviar()
        assertEquals(listOf(500, 500, 203), lotesRecibidos.map { it.size })
        assertEquals(1203, nube.size)

        val gorda = JsonObject(mapOf("x" to JsonPrimitive("ñ".repeat(100_000))))
        val partidos = lotes(List(7) { gorda })
        assertTrue(partidos.size > 1)
        assertEquals(7, partidos.sumOf { it.size })
        assertTrue(partidos.all { cuerpoLote(it).toByteArray().size <= 512 * 1024 })
    }

    @Test fun `sin red queda pendiente y se reintenta con la misma hora`() {
        datos()
        fallo = MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)
        assertFalse(enviar())
        assertEquals("sin_red", almacen.leer().ultimoError)
        assertEquals(3, almacen.leer().porEnviar)
        val detectado = ahora.toString()
        fallo = null
        ahora = ahora.plusSeconds(600)
        assertTrue(enviar())
        assertTrue(operaciones().all { it.texto("clienteEn") == detectado })
        assertNull(almacen.leer().ultimoError)
        assertEquals(0, almacen.leer().porEnviar)
    }

    @Test fun `un fallo del servidor se reintenta y un 404 no insiste`() {
        datos()
        fallo = MockResponse().setResponseCode(503)
        assertFalse(enviar())
        assertEquals("http_503", almacen.leer().ultimoError)
        fallo = MockResponse().setResponseCode(404)
        assertTrue(enviar())
        assertEquals("http_404", almacen.leer().ultimoError)
        fallo = MockResponse().setBody("""{"otra":"cosa"}""")
        assertFalse(enviar())
        assertEquals(3, almacen.leer().porEnviar)
    }

    @Test fun `con 401 para hasta que haya sesion nueva`() {
        datos()
        fallo = MockResponse().setResponseCode(401)
        assertTrue(enviar())
        assertTrue(almacen.leer().sesionCaducada)
        val peticiones = servidor.requestCount
        assertTrue(enviar())
        assertEquals(peticiones, servidor.requestCount)
        assertEquals(3, almacen.leer().porEnviar)
    }

    @Test fun `una rechazada se reintenta tres veces y queda con error`() {
        datos()
        rechazar = { if (it.texto("tipo") == PASOS) "campo_no_valido" else null }
        repeat(6) { enviar() }
        assertEquals(MAX_INTENTOS, operaciones().count { it.texto("tipo") == PASOS })
        assertEquals(1, operaciones().count { it.texto("tipo") == SESION })
        assertEquals(1, almacen.leer().conError)
        assertEquals(0, almacen.leer().porEnviar)
        assertEquals("campo_no_valido", almacen.leer().pendientes.values.single().codigo)
        // «Enviar ahora» le devuelve los intentos
        rechazar = { null }
        enviador().reintentarErrores()
        enviar()
        assertEquals(0, almacen.leer().conError)
        assertEquals(3, nube.size)
    }

    @Test fun `lo que cambia durante el envio sigue pendiente`() {
        datos()
        alRecibir = {
            alRecibir = {}
            runBlocking { dao.actualizar(ReposoEntidad("2027-03-09", 61, 2)) }
            almacen.actualizar { detectar(it, mapOf("$REPOSO|2027-03-09" to filaReposo(ReposoEntidad("2027-03-09", 61, 2))), ahora) }
        }
        enviar()
        assertEquals(1, almacen.leer().porEnviar)
        enviar()
        assertEquals("61", nube.getValue("$REPOSO|2027-03-09").texto("bpm"))
    }

    @Test fun `una hora futura por un reloj adelantado se corrige`() {
        val filas = mapOf("$REPOSO|2027-03-09" to filaReposo(ReposoEntidad("2027-03-09", 57, 1)))
        val adelantado = detectar(EstadoEnvio(), filas, ahora.plusSeconds(30L * 86400))
        val corregido = detectar(adelantado, filas, ahora)
        assertEquals(ahora.toString(), corregido.pendientes.values.single().clienteEn)
        assertNotEquals(adelantado, corregido)
    }

    @Test fun `apagado no hay ninguna peticion`() {
        datos()
        almacen.actualizar { it.copy(activo = false) }
        assertTrue(enviar())
        enviador().reintentarErrores()
        assertEquals("El envío está apagado.", runBlocking { enviador().verificar() })
        assertEquals(0, servidor.requestCount)
        assertFalse(EstadoEnvio().activo)
        assertFalse(AlmacenEnvio(File(carpeta.root, "nuevo.json")).leer().activo)
    }

    @Test fun `apagar a mitad no manda el siguiente lote`() {
        runBlocking { repeat(600) { dao.insertar(ReposoEntidad(LocalDate.of(2024, 1, 1).plusDays(it.toLong()).toString(), 60, 1)) } }
        alRecibir = { almacen.actualizar { it.copy(activo = false) } }
        assertTrue(enviar())
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `verificar compara recuentos sin escribir`() {
        datos()
        assertTrue(runBlocking { enviador().verificar() }.startsWith("Faltan filas"))
        assertEquals(EstadoEnvio(activo = true), almacen.leer())
        assertEquals(0, lotesRecibidos.size)
        enviar()
        consultas.clear()
        assertTrue(runBlocking { enviador().verificar() }.startsWith("Verificación correcta"))
        assertTrue(consultas.all { it.startsWith("/api/ejercicio/sesiones?") || it.startsWith("/api/ejercicio/diario?") })
        assertTrue(consultas.any { "desde=2015-01-01&hasta=2019-12-31" in it })
        assertEquals(1, lotesRecibidos.size)
        SaludDatabase.obtener(context).openHelper.writableDatabase.execSQL("DELETE FROM ejercicio_fc_reposo")
        assertTrue(runBlocking { enviador().verificar() }.startsWith("La nube tiene más filas"))
    }

    @Test fun `tras restaurar una copia se reenvia todo sin duplicar`() {
        datos()
        val compartido = SincroEjercicio.almacen(context)
        try {
            compartido.actualizar { EstadoEnvio(activo = true) }
            enviar(compartido)
            val copia = carpeta.newFile()
            assertNull(runBlocking { CopiasSalud.exportar(context) { copia.outputStream() } })
            runBlocking { CopiasSalud.restaurar(context) { copia.inputStream() } }
            assertEquals(EstadoEnvio(activo = true), compartido.leer())
            ahora = ahora.plusSeconds(60)
            enviar(compartido)
            assertEquals(listOf(3, 3), lotesRecibidos.map { it.size })
            assertEquals(3, nube.size)
        } finally {
            // El almacén es único por proceso: se deja como nuevo para las demás pruebas
            compartido.actualizar { EstadoEnvio() }
        }
    }

    @Test fun `ningun dato de salud en los logs`() {
        datos()
        runBlocking { dao.etiquetar(EtiquetaEntidad("com.inventada.reloj", inicio, "Etiqueta inventada")) }
        ShadowLog.clear()
        fallo = MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)
        enviar()
        fallo = MockResponse().setResponseCode(500).setBody("Etiqueta inventada 4321")
        enviar()
        fallo = null
        rechazar = { "campo_no_valido" }
        enviar()
        runBlocking { enviador().verificar() }
        val registro = ShadowLog.getLogs().filter { it.tag.startsWith("EJERCICIO") }
        assertTrue(registro.isNotEmpty())
        val texto = ShadowLog.getLogs().joinToString("\n") { "${it.tag} ${it.msg} ${it.throwable?.message.orEmpty()}" }
        listOf("Etiqueta inventada", "Título inventado", "4321", "987", "2027-03", "com.inventada").forEach {
            assertFalse(it, it in texto)
        }
    }
}
