package com.example.mistareasapp.core.network

import android.content.Context
import io.ktor.client.plugins.HttpResponseValidator
import io.ktor.client.*
import io.ktor.client.engine.okhttp.*
import io.ktor.client.plugins.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import kotlinx.serialization.json.Json

/**
 * Cliente HTTP configurado para la API de MyTaskMyHabit.
 * Incluye inyección automática del token JWT en cada petición.
 */
object ApiClient {

    // URL base configurable — apunta al Worker de Cloudflare (dominio propio)
    // En desarrollo local se puede cambiar a http://10.0.2.2:10000 (emulador)
    const val BASE_URL = "https://api.myafiappdomain.com"

    private var cachedToken: String? = null

    fun updateToken(token: String?) {
        cachedToken = token
    }

    val client = HttpClient(OkHttp) {
        install(ContentNegotiation) {
            json(Json {
                ignoreUnknownKeys = true
                coerceInputValues = true
                encodeDefaults = true
            })
        }

        // 503 «no-comprobada»: el Worker no pudo comprobar la sesión. No se cierra: se avisa.
        HttpResponseValidator {
            validateResponse { respuesta -> AvisoSesion.ver(respuesta.status.value, respuesta.headers["X-Sesion"]) }
        }

        install(HttpTimeout) {
            requestTimeoutMillis = 60_000
            connectTimeoutMillis = 60_000
        }

        defaultRequest {
            url(BASE_URL)
            // NO fijamos Content-Type aquí: ContentNegotiation lo pone en application/json
            // al serializar cuerpos de objeto, y las subidas multipart necesitan su propio
            // Content-Type (boundary). Fijarlo globalmente rompía la subida de adjuntos.
            cachedToken?.let { token ->
                header(HttpHeaders.Authorization, "Bearer $token")
            }
        }
    }

    /** Carga el token desde DataStore al arrancar la app */
    suspend fun initFromStorage(context: Context) {
        cachedToken = AuthManager.getToken(context)
    }
}
