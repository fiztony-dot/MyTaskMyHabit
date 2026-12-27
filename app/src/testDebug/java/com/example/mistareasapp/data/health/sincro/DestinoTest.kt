package com.example.mistareasapp.data.health.sincro

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.mistareasapp.core.network.ApiClient
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowBuild

@RunWith(RobolectricTestRunner::class)
class DestinoTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test fun `un emulador de desarrollo nunca envia a la API real`() {
        ShadowBuild.setHardware("ranchu")
        assertNull(urlNube(context))
        val fichero = File(context.filesDir, "nube_falsa")
        fichero.writeText(ApiClient.BASE_URL)
        assertNull(urlNube(context))
        fichero.writeText("http://10.0.2.2.ejemplo.invalid:80")
        assertNull(urlNube(context))
        fichero.writeText("http://10.0.2.2:8099\n")
        assertEquals("http://10.0.2.2:8099", urlNube(context))
    }

    @Test fun `un movil envia a la API`() {
        ShadowBuild.setHardware("inventado")
        assertEquals(ApiClient.BASE_URL, urlNube(context))
    }
}
