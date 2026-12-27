package com.example.mistareasapp.core.health

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.mistareasapp.data.health.EtiquetaEntidad
import com.example.mistareasapp.data.health.SaludDatabase
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ImportadorEjercicioTest {
    @get:Rule val carpeta = TemporaryFolder()

    private val zona = ZoneId.of("Europe/Madrid")
    private var ahora: Instant = Instant.parse("2027-03-10T12:00:00Z")
    private val hoy: LocalDate get() = ahora.atZone(zona).toLocalDate()
    private val fuente = FuenteSaludFalsa(zona)
    private lateinit var db: SaludDatabase
    private lateinit var almacen: AlmacenEjercicio
    private val dao get() = db.dao()

    @Before fun preparar() {
        db = SaludDatabase.construir(ApplicationProvider.getApplicationContext<Context>())
        almacen = AlmacenEjercicio(carpeta.newFile("estado.json"))
    }

    @After fun cerrar() = db.close()

    private fun leer() = runBlocking {
        ImportadorEjercicio(fuente, db, almacen, { ahora }, zona).leer()
    }

    private fun sesion(hace: Long, id: String = "s$hace", tipo: Int = 74, tramos: List<TramoHc> = emptyList()): SesionHc {
        val inicio = ahora.minus(Duration.ofDays(hace))
        return SesionHc(id, ORIGEN_ZEPP, inicio, inicio.plusSeconds(1800), 3600, tipo, null, tramos, inicio)
    }

    private fun guardada(s: SesionHc) = runBlocking { dao.sesion(s.origen, s.inicio.toEpochMilli()) }

    /** Todo lo que hay en la base, para comparar antes y después. */
    private fun volcado(): List<String> = db.openHelper.readableDatabase.let { sql ->
        listOf(
            "ejercicio_sesiones", "ejercicio_segmentos", "ejercicio_pasos_diarios",
            "ejercicio_fc_reposo", "ejercicio_etiquetas"
        ).flatMap { tabla ->
            sql.query("SELECT * FROM $tabla ORDER BY 1, 2, 3").use { c ->
                buildList {
                    while (c.moveToNext()) add(tabla + (0 until c.columnCount).joinToString("|") { c.getString(it) ?: "∅" })
                }
            }
        }
    }

    private fun conDatos(vararg hace: Long) {
        hace.forEach { fuente.lista += sesion(it) }
        (0L..9L).forEach { fuente.pasos.getOrPut(ORIGEN_ZEPP) { mutableMapOf() }[hoy.minusDays(it)] = 1000 + it }
        fuente.reposo[hoy] = 55
    }

    @Test fun `la primera importacion lee por bloques hasta el dato mas antiguo`() {
        conDatos(1, 40, 75)
        fuente.porPagina = 1
        fuente.lista += sesion(2, "ajena").copy(origen = "otra.app.inventada")
        assertTrue(leer())
        assertEquals(3, runBlocking { dao.contarSesiones() })
        assertEquals(hoy.minusDays(9), LocalDate.parse(runBlocking {
            db.openHelper.readableDatabase.query("SELECT MIN(fecha) FROM ejercicio_pasos_diarios").use {
                it.moveToFirst(); it.getString(0)
            }
        }))
        assertNull(almacen.leer().avance)
        assertEquals("token-1", almacen.leer().token)
    }

    @Test fun `sin historial solo pide los ultimos 30 dias`() {
        conDatos(1, 40)
        fuente.concedidos = fuente.concedidos.copy(historial = false)
        leer()
        assertEquals(1, runBlocking { dao.contarSesiones() })
        assertTrue(fuente.rangosPedidos.all { it.first >= ahora.minus(Duration.ofDays(30)) })
        // Al concederlo después, se importa lo anterior
        fuente.concedidos = fuente.concedidos.copy(historial = true)
        leer()
        assertEquals(2, runBlocking { dao.contarSesiones() })
    }

    @Test fun `repetir no cambia ni un valor`() {
        conDatos(1, 3, 40)
        leer()
        val antes = volcado()
        ahora = ahora.plusSeconds(60)
        leer()
        assertEquals(antes, volcado())
        almacen.releerTodo()
        leer()
        assertEquals(antes, volcado())
    }

    @Test fun `una importacion interrumpida se reanuda donde estaba`() {
        conDatos(1, 40, 75)
        val corte = ahora.minus(Duration.ofDays(35))
        fuente.fallarEnSesiones = { it < corte }
        assertFalse(leer())
        assertNotNull(almacen.leer().avance)
        assertEquals(1, runBlocking { dao.contarSesiones() })
        fuente.fallarEnSesiones = { false }
        fuente.rangosPedidos.clear()
        assertTrue(leer())
        assertEquals(3, runBlocking { dao.contarSesiones() })
        assertTrue(fuente.rangosPedidos.first().second < ahora)
    }

    @Test fun `altas cambios y borrado por aviso`() {
        conDatos(3)
        leer()
        val vieja = fuente.lista.single()
        val nueva = sesion(1, "n")
        fuente.paginasDeCambios += PaginaCambios(listOf(nueva, vieja.copy(tipo = 37)), emptyList(), "t2", hayMas = true)
        fuente.paginasDeCambios += PaginaCambios(emptyList(), listOf("n"), "t3", hayMas = false)
        fuente.lista.clear()
        assertTrue(leer())
        assertEquals(37, guardada(vieja)!!.tipo)
        assertNotNull(guardada(nueva)!!.eliminadoMs)
        assertNull(guardada(vieja)!!.eliminadoMs)
        assertEquals("t3", almacen.leer().token)
    }

    @Test fun `un aviso con el id antiguo no borra la fila reescrita`() {
        conDatos(1)
        leer()
        val reescrita = fuente.lista.single().copy(id = "otro")
        fuente.paginasDeCambios += PaginaCambios(listOf(reescrita), listOf("s1"), "t2", hayMas = false)
        leer()
        assertNull(guardada(reescrita)!!.eliminadoMs)
        assertEquals(1, runBlocking { dao.contarSesiones() })
    }

    @Test fun `la ausencia no borra`() {
        conDatos(1, 3)
        leer()
        fuente.lista.clear()
        fuente.pasos.clear()
        fuente.reposo.clear()
        val antes = volcado()
        ahora = ahora.plusSeconds(60)
        leer()
        assertEquals(antes, volcado())
    }

    @Test fun `el token solo avanza tras la transaccion`() {
        conDatos(3)
        leer()
        db.openHelper.writableDatabase.execSQL(
            "CREATE TRIGGER romper BEFORE INSERT ON ejercicio_sesiones BEGIN SELECT RAISE(ABORT, 'x'); END"
        )
        val pagina = PaginaCambios(listOf(sesion(1, "n")), listOf("s3"), "t2", hayMas = false)
        fuente.paginasDeCambios += pagina
        assertFalse(leer())
        assertEquals("token-1", almacen.leer().token)
        assertNull(guardada(fuente.lista.single())!!.eliminadoMs)
        db.openHelper.writableDatabase.execSQL("DROP TRIGGER romper")
        fuente.paginasDeCambios += pagina
        assertTrue(leer())
        assertEquals("t2", almacen.leer().token)
        assertEquals(1, runBlocking { dao.contarSesiones() })
    }

    @Test fun `con el token caducado relee y marca las pocas que faltan`() {
        conDatos(1, 2, 3, 4)
        leer()
        val quitada = fuente.lista.removeAt(1)
        fuente.tokenCaducado = true
        assertTrue(leer())
        assertNotNull(guardada(quitada)!!.eliminadoMs)
        assertEquals(3, runBlocking { dao.contarSesiones() })
        assertEquals("token-2", almacen.leer().token)
        assertNull(almacen.leer().aviso)
    }

    @Test fun `con el token caducado no borra si falta mas de la mitad`() {
        conDatos(1, 2, 3)
        leer()
        fuente.lista.removeAll { it.id != "s1" }
        fuente.tokenCaducado = true
        leer()
        assertEquals(3, runBlocking { dao.contarSesiones() })
        assertNotNull(almacen.leer().aviso)
    }

    @Test fun `con el token caducado y la relectura a medias no borra nada`() {
        conDatos(1, 2, 3, 4)
        leer()
        fuente.lista.removeAt(0)
        fuente.tokenCaducado = true
        fuente.fallarEnSesiones = { true }
        assertFalse(leer())
        assertEquals(4, runBlocking { dao.contarSesiones() })
        assertEquals("token-1", almacen.leer().token)
    }

    @Test fun `las metricas que llegan tarde se recogen en los ultimos 7 dias`() {
        conDatos(2, 20)
        leer()
        val (reciente, antigua) = fuente.lista
        assertNull(guardada(reciente)!!.distanciaM)
        fuente.metricasPorInicio[reciente.inicio] = MetricasSesion(distanciaM = 900.0, fcMedia = 120)
        fuente.metricasPorInicio[antigua.inicio] = MetricasSesion(distanciaM = 500.0)
        leer()
        assertEquals(900.0, guardada(reciente)!!.distanciaM!!, 0.0)
        assertNull(guardada(antigua)!!.distanciaM)
        assertNull(guardada(reciente)!!.kcalActivas)
    }

    @Test fun `un tipo sin permiso no pisa lo guardado`() {
        conDatos(2)
        fuente.metricasPorInicio[fuente.lista.single().inicio] = MetricasSesion(distanciaM = 900.0, fcMedia = 120)
        leer()
        fuente.concedidos = fuente.concedidos.copy(datos = setOf(Dato.SESIONES))
        fuente.paginasDeCambios += PaginaCambios(listOf(fuente.lista.single()), emptyList(), "t2", hayMas = false)
        leer()
        assertEquals(900.0, guardada(fuente.lista.single())!!.distanciaM!!, 0.0)
        assertEquals(1000L, runBlocking { dao.pasosDe(hoy.toString()) }!!.pasos)
    }

    @Test fun `los pasos son el agregado y no la suma de origenes`() {
        fuente.pasos[ORIGEN_ZEPP] = mutableMapOf(hoy to 4000L)
        fuente.pasos["movil.inventado"] = mutableMapOf(hoy to 3000L)
        leer()
        leer()
        assertEquals(4000L, runBlocking { dao.pasosDe(hoy.toString()) }!!.pasos)
        assertNull(runBlocking { dao.pasosDe(hoy.minusDays(1).toString()) })
    }

    @Test fun `cambiar el objetivo solo afecta a los dias nuevos`() {
        fuente.pasos[ORIGEN_ZEPP] = mutableMapOf(hoy to 4000L)
        leer()
        almacen.actualizar { it.copy(objetivo = 9000) }
        val primero = hoy
        ahora = ahora.plus(Duration.ofDays(1))
        fuente.pasos.getValue(ORIGEN_ZEPP).let { it[hoy] = 100L; it[primero] = 4500L }
        leer()
        assertEquals(7000, runBlocking { dao.pasosDe(primero.toString()) }!!.objetivo)
        assertEquals(4500L, runBlocking { dao.pasosDe(primero.toString()) }!!.pasos)
        assertEquals(9000, runBlocking { dao.pasosDe(hoy.toString()) }!!.objetivo)
    }

    @Test fun `tras mas de una semana sin leer recupera los dias intermedios`() {
        fuente.pasos[ORIGEN_ZEPP] = mutableMapOf(hoy to 1L)
        leer()
        ahora = ahora.plus(Duration.ofDays(20))
        fuente.pasos.getValue(ORIGEN_ZEPP)[hoy.minusDays(12)] = 2000L
        leer()
        assertEquals(2000L, runBlocking { dao.pasosDe(hoy.minusDays(12).toString()) }!!.pasos)
    }

    @Test fun `el dia sale del desfase de la propia sesion`() {
        val inicio = Instant.parse("2027-03-08T20:00:00Z")
        fuente.lista += sesion(1).copy(inicio = inicio, fin = inicio.plusSeconds(60), desfaseSeg = 10 * 3600)
        leer()
        assertEquals("2027-03-09", guardada(fuente.lista.single())!!.fecha)
    }

    @Test fun `el tiempo activo descuenta pausas y descansos sin contar dos veces`() {
        val s = sesion(1)
        fun tramo(de: Long, a: Long, tipo: Int) = TramoHc(s.inicio.plusSeconds(de), s.inicio.plusSeconds(a), tipo, 0)
        val tramos = listOf(tramo(0, 600, 62), tramo(600, 700, 39), tramo(650, 760, 44), tramo(1750, 1900, 39))
        assertEquals(1800L - 160 - 50, segundosActivos(s.inicio, s.fin, tramos))
        fuente.lista += s.copy(tramos = tramos)
        leer()
        assertEquals(1590L, guardada(s)!!.activoSeg)
        assertEquals(1800L, guardada(s)!!.duracionSeg)
    }

    @Test fun `la etiqueta manual sobrevive a reimportar`() {
        conDatos(2)
        leer()
        val s = fuente.lista.single()
        runBlocking { dao.etiquetar(EtiquetaEntidad(s.origen, s.inicio.toEpochMilli(), "Pádel")) }
        fuente.lista[0] = s.copy(id = "reescrita", tipo = 0)
        almacen.releerTodo()
        leer()
        assertEquals(0, guardada(s)!!.tipo)
        assertEquals("Pádel", runBlocking { dao.etiqueta(s.origen, s.inicio.toEpochMilli()) }!!.etiqueta)
    }

    @Test fun `sin permisos no lee ni escribe`() {
        conDatos(1)
        fuente.concedidos = Permisos(emptySet(), historial = false, segundoPlano = false)
        assertFalse(leer())
        assertEquals(0, runBlocking { dao.contarSesiones() })
        assertNull(almacen.leer().token)
    }
}
