package com.example.mistareasapp.data.habits.migracion

import com.example.mistareasapp.core.network.ApiClient
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Endpoints de hábitos del Worker. El token lo pone [ApiClient]; aquí no se registra nada. */
object ApiHabitos {

    suspend fun enviarCambios(ops: List<JsonObject>): RespuestaLote = pedir {
        ApiClient.client.post("/api/habitos/cambios") {
            contentType(ContentType.Application.Json)
            setBody(cuerpoLote(ops))
        }
    }.let { cuerpo ->
        val data = cuerpo.getValue("data").jsonObject
        RespuestaLote(
            data.getValue("aplicadas").jsonPrimitive.int,
            data.getValue("rechazadas").jsonArray.map {
                val r = it.jsonObject
                Rechazo(r.getValue("indice").jsonPrimitive.int, r.getValue("motivo").jsonPrimitive.content)
            }
        )
    }

    /** Todo lo que hay en el servidor, recorriendo las páginas de registros. */
    suspend fun leerTodo(): Map<TablaHabitos, List<JsonObject>> {
        val definiciones = pedir { ApiClient.client.get("/api/habitos/definiciones") }.getValue("data").jsonObject
        fun filas(nombre: String) = (definiciones[nombre] as JsonArray).map { it.jsonObject }
        return mapOf(
            TablaHabitos.CATEGORIAS to filas("categorias"),
            TablaHabitos.HABITOS to filas("habitos"),
            TablaHabitos.TAREAS to filas("tareas"),
            TablaHabitos.VERSIONES to filas("versiones"),
            TablaHabitos.PAUSAS to filas("pausas"),
            TablaHabitos.REGISTROS to paginas("registros"),
            TablaHabitos.TAREAS_REGISTROS to paginas("tareas")
        )
    }

    private suspend fun paginas(tipo: String): List<JsonObject> {
        val filas = mutableListOf<JsonObject>()
        var pagina = 1
        do {
            val cuerpo = pedir {
                ApiClient.client.get("/api/habitos/registros?desde=1900-01-01&hasta=9999-12-31&tipo=$tipo&pagina=$pagina")
            }
            filas += cuerpo.getValue("data").jsonArray.map { it.jsonObject }
            pagina++
        } while (cuerpo["hayMas"]?.jsonPrimitive?.booleanOrNull == true)
        return filas
    }

    private suspend fun pedir(peticion: suspend () -> HttpResponse): JsonObject {
        val (codigo, texto) = try {
            val respuesta = peticion()
            respuesta.status.value to respuesta.bodyAsText()
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            throw ErrorNube.SinRed()
        }
        when {
            codigo == 401 -> throw ErrorNube.SesionCaducada()
            codigo == 429 -> throw ErrorNube.Limite()
            codigo !in 200..299 -> throw ErrorNube.Servidor(codigo)
        }
        return runCatching { Json.parseToJsonElement(texto).jsonObject }
            .getOrElse { throw ErrorNube.Servidor(codigo) }
    }
}
