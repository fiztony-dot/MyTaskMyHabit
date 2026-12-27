package com.example.mistareasapp.ui.screens.health

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performClick
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class BaseSaludDanadaTest {
    @get:Rule val pantalla = createComposeRule()
    private var veces = 0

    private fun mostrar(danada: Boolean) =
        pantalla.setContent { BaseSaludDanada(danada, null, false) { veces++ } }

    private fun botones() = pantalla.onAllNodesWithText("Empezar de cero")

    @Test fun `con la base sana no aparece el boton`() {
        mostrar(false)
        botones().assertCountEquals(0)
    }

    @Test fun `sin confirmar no se hace nada`() {
        mostrar(true)
        botones().assertCountEquals(1)
        botones().onLast().performClick()
        pantalla.onNodeWithText("Las etiquetas que pusiste en este móvil se pierden.").assertExists()
        assertEquals(0, veces)
        pantalla.onNodeWithText("Cancelar").performClick()
        botones().assertCountEquals(1)
        assertEquals(0, veces)
    }

    @Test fun `al confirmar se hace una vez`() {
        mostrar(true)
        botones().onLast().performClick()
        // El último es el de la confirmación
        botones().onLast().performClick()
        pantalla.waitForIdle()
        assertEquals(1, veces)
    }
}
