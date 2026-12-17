package com.ivy.data.sync

import arrow.core.Either
import arrow.core.raise.catch
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SupabaseRestClient @Inject constructor(
    private val ktorClient: dagger.Lazy<HttpClient>,
    private val json: Json,
) {
    private val pushChunkSize = 200
    private val pullPageSize = 1000

    suspend fun <T> upsertBatch(
        table: String,
        rows: List<T>,
        itemSerializer: KSerializer<T>,
        accessToken: String,
        onConflict: String? = null,
    ): Either<String, Unit> = catch({
        if (rows.isEmpty()) return Either.Right(Unit)

        val listSerializer = ListSerializer(itemSerializer)
        for (chunk in rows.chunked(pushChunkSize)) {
            val response = ktorClient.get().post("${SupabaseConfig.SUPABASE_URL}/rest/v1/$table") {
                header("apikey", SupabaseConfig.SUPABASE_PUBLISHABLE_KEY)
                header("Authorization", "Bearer $accessToken")
                header("Prefer", "resolution=merge-duplicates,return=minimal")
                if (!onConflict.isNullOrBlank()) {
                    parameter("on_conflict", onConflict)
                }
                contentType(ContentType.Application.Json)
                setBody(json.encodeToString(listSerializer, chunk))
            }
            if (!response.status.isSuccess()) {
                val err = response.bodyAsText()
                return Either.Left("Push $table lỗi (${response.status.value}): $err")
            }
        }
        Either.Right(Unit)
    }) { e ->
        Either.Left("Push $table lỗi kết nối: ${e.message}")
    }

    suspend fun <T> pullUpdated(
        table: String,
        since: Instant?,
        itemSerializer: KSerializer<T>,
        accessToken: String,
    ): Either<String, List<T>> = catch({
        val listSerializer = ListSerializer(itemSerializer)
        val result = mutableListOf<T>()
        var from = 0

        while (true) {
            val to = from + pullPageSize - 1
            val response = ktorClient.get().get("${SupabaseConfig.SUPABASE_URL}/rest/v1/$table") {
                header("apikey", SupabaseConfig.SUPABASE_PUBLISHABLE_KEY)
                header("Authorization", "Bearer $accessToken")
                header("Range-Unit", "items")
                header("Range", "$from-$to")
                parameter("select", "*")
                parameter("order", "updated_at.asc")
                if (since != null && since > Instant.EPOCH) {
                    parameter("updated_at", "gt.$since")
                }
            }
            if (!response.status.isSuccess()) {
                val err = response.bodyAsText()
                return Either.Left("Pull $table lỗi (${response.status.value}): $err")
            }
            val bodyText = response.bodyAsText()
            val page = json.decodeFromString(listSerializer, bodyText)
            result.addAll(page)
            if (page.size < pullPageSize) break
            from += pullPageSize
        }

        Either.Right(result)
    }) { e ->
        Either.Left("Pull $table lỗi kết nối: ${e.message}")
    }
}
