package com.example.mistareasapp.core.health

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PuertaLecturaTest {
    private var reloj = 1_000_000_000L
    private val puerta = PuertaLectura { reloj }
    private var lecturas = 0

    private fun pasar(ultima: Long? = null) = runBlocking { puerta.pasar(ultima) { lecturas++ } }

    @Test fun `como mucho una vez cada diez minutos`() {
        assertTrue(pasar())
        reloj += PuertaLectura.INTERVALO_MS - 1
        assertFalse(pasar())
        reloj += 1
        assertTrue(pasar())
        assertEquals(2, lecturas)
    }

    @Test fun `una lectura reciente por otra via tambien cuenta`() {
        assertFalse(pasar(ultima = reloj - 60_000))
        assertTrue(pasar(ultima = reloj - PuertaLectura.INTERVALO_MS))
    }

    @Test fun `una marca futura no bloquea`() {
        assertTrue(pasar(ultima = reloj + 3_600_000))
    }

    @Test fun `no lanza dos lecturas a la vez`() = runBlocking {
        val fin = CompletableDeferred<Unit>()
        val primera = async(start = CoroutineStart.UNDISPATCHED) { puerta.pasar(null) { lecturas++; fin.await() } }
        reloj += PuertaLectura.INTERVALO_MS
        assertFalse(puerta.pasar(null) { lecturas++ })
        fin.complete(Unit)
        assertTrue(primera.await())
        assertEquals(1, lecturas)
    }

    @Test fun `un fallo libera la puerta`() {
        runCatching { runBlocking { puerta.pasar(null) { error("fallo") } } }
        reloj += PuertaLectura.INTERVALO_MS
        assertTrue(pasar())
    }
}
