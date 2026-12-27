package com.example.mistareasapp.data.health.sincro

import com.example.mistareasapp.data.habits.migracion.ErrorNube
import com.example.mistareasapp.data.habits.migracion.Rechazo
import com.example.mistareasapp.data.habits.migracion.RespuestaLote
import com.example.mistareasapp.data.habits.migracion.cuerpoLote
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import java.io.IOException
import java.time.LocalDate
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Cuántas filas hay de cada cosa. */
data class Recuentos(val sesiones: Int, val pasos: Int, val reposo: Int)

/** Endpoints de ejercicio del Worker. El token lo pone el cliente; aquí no se registra nada. */
class ApiEjercicio(private val client: HttpClient, private val base: String) {

    suspend fun enviar(ops: List<JsonObject>): RespuestaLote {
        val (codigo, cuerpo) = pedir {
            client.post("$base/api/ejercicio/cambios") {
                contentType(ContentType.Application.Json)
                setBody(cuerpoLote(ops))
            }
        }
        return leer(codigo) {
            RespuestaLote(
                cuerpo.getValue("aplicadas").jsonPrimitive.int,
                cuerpo.getValue("rechazadas").jsonArray.map {
                    val r = it.jsonObject
                    Rechazo(r.getValue("indice").jsonPrimitive.int, r.getValue("codigo").jsonPrimitive.content)
                }
            )
        }
    }

    /** Recuentos de la nube entre dos fechas. Solo lee; el Worker admite 5 años por petición. */
    suspend fun contar(desde: LocalDate, hasta: LocalDate): Recuentos {
        var total = Recuentos(0, 0, 0)
        var inicio = desde
        while (inicio <= hasta) {
            val fin = minOf(inicio.plusYears(5).minusDays(1), hasta)
            val rango = "desde=$inicio&hasta=$fin"
            paginas("sesiones?$rango") { total = total.copy(sesiones = total.sesiones + filas(it, "sesiones")) }
            paginas("diario?$rango") {
                total = total.copy(pasos = total.pasos + filas(it, "pasos"), reposo = total.reposo + filas(it, "fcReposo"))
            }
            inicio = fin.plusDays(1)
        }
        return total
    }

    private fun filas(cuerpo: JsonObject, campo: String) = cuerpo.getValue(campo).jsonArray.size

    private suspend fun paginas(ruta: String, usar: (JsonObject) -> Unit) {
        var pagina = 1
        do {
            val (codigo, cuerpo) = pedir { client.get("$base/api/ejercicio/$ruta&pagina=$pagina") }
            val hayMas = leer(codigo) {
                usar(cuerpo)
                cuerpo.getValue("hayMas").jsonPrimitive.booleanOrNull == true
            }
            pagina++
        } while (hayMas)
    }

    /** Una respuesta que no tiene la forma del contrato es un fallo del servidor, no una entrega. */
    private fun <T> leer(codigo: Int, bloque: () -> T): T =
        runCatching(bloque).getOrElse { throw ErrorNube.Servidor(codigo) }

    private suspend fun pedir(peticion: suspend () -> HttpResponse): Pair<Int, JsonObject> {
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
        return codigo to leer(codigo) { Json.parseToJsonElement(texto).jsonObject }
    }
}
