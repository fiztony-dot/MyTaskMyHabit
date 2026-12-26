package com.example.mistareasapp.data.habits

import com.example.mistareasapp.data.habits.migracion.TablaHabitos
import com.example.mistareasapp.data.habits.migracion.construirCopia
import com.example.mistareasapp.data.habits.migracion.preparar
import com.example.mistareasapp.data.habits.sincro.EstadoSincro
import com.example.mistareasapp.data.habits.sincro.detectar
import com.example.mistareasapp.data.habits.sincro.filasActuales
import java.time.LocalDate
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class Fase0HabitosTest {
    @get:Rule val carpeta = TemporaryFolder()

    private val alta = LocalDate.of(2026, 12, 1)
    private fun dia(d: Int) = LocalDate.of(2026, 12, d)
    private val diario = Habito(id = 7, nombre = "Ejemplo", fechaInicio = alta, vecesPorDia = 4)

    // ── Versiones ───────────────────────────────────────────────────────

    @Test fun `caso E - la primera edicion conserva el objetivo anterior para el pasado`() {
        val versiones = versionesAGuardar(diario, diario.copy(vecesPorDia = 1), dia(10), emptyList())

        assertEquals(listOf(alta to 4, dia(10) to 1), versiones.map { it.fechaInicio to it.vecesPorDia })
        assertEquals(4, versiones.vigenteEn(dia(1)).vecesPorDia)
        assertEquals(4, versiones.vigenteEn(dia(9)).vecesPorDia)
        assertEquals(1, versiones.vigenteEn(dia(10)).vecesPorDia)
        // Antes del alta (el lunes de la primera semana) rige la más antigua, que es la anterior
        assertEquals(4, versiones.vigenteEn(LocalDate.of(2026, 11, 30)).vecesPorDia)
    }

    @Test fun `la version inicial guarda la definicion anterior completa`() {
        val cantidad = diario.copy(
            frecuencia = FrecuenciaHabito.SEMANAL, tipoObjetivo = TipoObjetivoHabito.CUANTITATIVO,
            objetivoValor = 150, unidad = "min"
        )
        val inicial = versionesAGuardar(cantidad, cantidad.copy(objetivoValor = 100), dia(14), emptyList()).first()

        assertEquals(cantidad.toVersion(alta), inicial)
    }

    @Test fun `con versiones previas solo se anade la nueva`() {
        val existentes = listOf(diario.toVersion(alta))
        val versiones = versionesAGuardar(diario, diario.copy(vecesPorDia = 2), dia(10), existentes)

        assertEquals(listOf(dia(10) to 2), versiones.map { it.fechaInicio to it.vecesPorDia })
    }

    @Test fun `vigencia el dia del alta o antes - solo la nueva`() {
        for (vigencia in listOf(alta, alta.minusDays(3))) {
            val versiones = versionesAGuardar(diario, diario.copy(vecesPorDia = 1), vigencia, emptyList())
            assertEquals(listOf(vigencia to 1), versiones.map { it.fechaInicio to it.vecesPorDia })
        }
    }

    @Test fun `sin cambio de definicion no hay versiones`() {
        val renombrado = diario.copy(nombre = "Otro", dificultad = 5)
        assertTrue(versionesAGuardar(diario, renombrado, dia(10), emptyList()).isEmpty())
    }

    @Test fun `si tambien cambia la fecha de alta se usa la anterior`() {
        val versiones = versionesAGuardar(diario, diario.copy(vecesPorDia = 1, fechaInicio = dia(3)), dia(10), emptyList())
        assertEquals(alta, versiones.first().fechaInicio)
    }

    // ── Sincronización (H3b) ────────────────────────────────────────────

    // Como las lee Room: fechas en días desde 1970
    private fun filaHabito() = mapOf<String, Any?>(
        "id" to 7L, "nombre" to "Ejemplo", "categoriaId" to 0L, "fechaInicio" to alta.toEpochDay()
    )
    private fun filaVersion(id: Long, v: HabitoVersion) = mapOf<String, Any?>(
        "id" to id, "habitoId" to v.habitoId, "fechaInicio" to v.fechaInicio.toEpochDay(),
        "vecesPorDia" to v.vecesPorDia.toLong()
    )

    @Test fun `las dos versiones de la primera edicion entran en la cola de subida`() {
        val sinVersiones = mapOf(TablaHabitos.HABITOS.local to listOf(filaHabito()))
        val antes = detectar(EstadoSincro(iniciado = true), filasActuales(preparar(sinVersiones)), "t0")
        val versiones = versionesAGuardar(diario, diario.copy(vecesPorDia = 1), dia(10), emptyList())
        val con = sinVersiones + (TablaHabitos.VERSIONES.local to versiones.mapIndexed { i, v -> filaVersion(i + 1L, v) })

        val despues = detectar(antes.copy(pendientes = emptyMap()), filasActuales(preparar(con)), "t1")

        assertEquals(
            setOf("VERSIONES|7|2026-12-01", "VERSIONES|7|2026-12-10"),
            despues.pendientes.keys.filter { it.startsWith("VERSIONES") }.toSet()
        )
        assertTrue(despues.pendientes.values.none { it.borrar })
    }

    // ── Pausas ──────────────────────────────────────────────────────────

    @Test fun `no se reanuda antes del inicio de la pausa`() {
        assertFalse(puedeReanudar(dia(10), dia(9)))
        assertTrue(puedeReanudar(dia(10), dia(10)))
        assertTrue(puedeReanudar(null, dia(1)))
    }

    @Test fun `la pausa en curso no se borra`() {
        val abierta = HabitoPausa(habitoId = 7, fechaInicio = dia(5), fechaFin = null)
        val cerrada = abierta.copy(fechaFin = dia(8))
        assertFalse(puedeBorrarPausa(diario.copy(pausado = true), abierta))
        assertTrue(puedeBorrarPausa(diario.copy(pausado = true), cerrada))
        // Una pausa abierta suelta en un hábito activo sí se puede limpiar
        assertTrue(puedeBorrarPausa(diario, abierta))
    }

    // ── Copias automáticas ──────────────────────────────────────────────

    private val momento = LocalDateTime.of(2026, 12, 26, 10, 0)

    @Test fun `la copia se lista con su fecha y motivo`() {
        val dir = carpeta.newFolder()
        val contenido = construirCopia(mapOf(TablaHabitos.HABITOS.local to listOf(filaHabito())), "t")
        guardarCopia(dir, contenido, momento, MotivoCopia.EDITAR)
        guardarCopia(dir, contenido, momento.plusMinutes(1), MotivoCopia.BORRAR)
        dir.resolve("otra.json").writeText("{}")

        val copias = listarCopias(dir)

        assertEquals(listOf(MotivoCopia.BORRAR, MotivoCopia.EDITAR), copias.map { it.motivo })
        assertEquals(momento, copias.last().creada)
        assertEquals(contenido, copias.last().fichero.readText())
        assertTrue(dir.listFiles()!!.none { it.name.endsWith(".tmp") })
    }

    @Test fun `solo se conservan las mas recientes`() {
        val dir = carpeta.newFolder()
        repeat(5) { guardarCopia(dir, "{}", momento.plusSeconds(it.toLong()), MotivoCopia.PAUSA, maximo = 3) }

        assertEquals(listOf(4, 3, 2), listarCopias(dir).map { it.creada.second })
    }
}
