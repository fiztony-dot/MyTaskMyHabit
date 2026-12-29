package com.example.mistareasapp.core.network

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AvisoSesionTest {
    @Test fun soloElMarcadoLevantaElAvisoYUnaRespuestaBuenaLoQuita() {
        AvisoSesion.ver(503, null) // cualquier otro 503 no es esto
        AvisoSesion.ver(401, null)
        assertFalse(AvisoSesion.sinComprobar.value)
        AvisoSesion.ver(503, "no-comprobada")
        assertTrue(AvisoSesion.sinComprobar.value)
        AvisoSesion.ver(500, null)
        assertTrue(AvisoSesion.sinComprobar.value)
        AvisoSesion.ver(200, null)
        assertFalse(AvisoSesion.sinComprobar.value)
    }
}
