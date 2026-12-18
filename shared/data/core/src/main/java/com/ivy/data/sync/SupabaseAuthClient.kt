package com.ivy.data.sync

import arrow.core.Either
import arrow.core.raise.catch
import io.ktor.client.HttpClient
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

@Serializable
private data class PasswordSignInRequest(
    val email: String,
    val password: String,
)

@Serializable
private data class RefreshTokenRequest(
    @SerialName("refresh_token")
    val refreshToken: String,
)

@Serializable
private data class AuthTokenResponse(
    @SerialName("access_token")
    val accessToken: String,
    @SerialName("refresh_token")
    val refreshToken: String,
    @SerialName("expires_in")
    val expiresIn: Long = 3600L,
    @SerialName("expires_at")
    val expiresAt: Long? = null,
    val user: AuthUserDto,
)

@Serializable
private data class AuthUserDto(
    val id: String,
    val email: String? = null,
)

@Singleton
class SupabaseAuthClient @Inject constructor(
    private val ktorClient: dagger.Lazy<HttpClient>,
    private val json: Json,
    private val sessionStore: SyncSessionStore,
) {
    suspend fun signIn(email: String, password: String): Either<String, SyncSession> = catch({
        if (!SupabaseConfig.isConfigured) {
            return Either.Left("Supabase chưa được cấu hình (thiếu SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY trong local.properties).")
        }
        val response = ktorClient.get().post("${SupabaseConfig.SUPABASE_URL}/auth/v1/token?grant_type=password") {
            header("apikey", SupabaseConfig.SUPABASE_PUBLISHABLE_KEY)
            contentType(ContentType.Application.Json)
            setBody(
                json.encodeToString(
                    PasswordSignInRequest.serializer(),
                    PasswordSignInRequest(email = email.trim(), password = password)
                )
            )
        }
        val bodyText = response.bodyAsText()
        if (!response.status.isSuccess()) {
            return Either.Left("Đăng nhập thất bại (${response.status.value}): $bodyText")
        }
        val parsed = json.decodeFromString(AuthTokenResponse.serializer(), bodyText)
        val session = parsed.toSyncSession()
        sessionStore.saveSession(session)
        Either.Right(session)
    }) { e ->
        Either.Left(e.message ?: "Lỗi kết nối Supabase Auth")
    }

    suspend fun refreshSession(): Either<String, SyncSession> = catch({
        val current = sessionStore.getSession()
            ?: return Either.Left("Chưa đăng nhập Supabase")

        val response = ktorClient.get().post("${SupabaseConfig.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token") {
            header("apikey", SupabaseConfig.SUPABASE_PUBLISHABLE_KEY)
            contentType(ContentType.Application.Json)
            setBody(
                json.encodeToString(
                    RefreshTokenRequest.serializer(),
                    RefreshTokenRequest(refreshToken = current.refreshToken)
                )
            )
        }
        val bodyText = response.bodyAsText()
        if (!response.status.isSuccess()) {
            return Either.Left("Làm mới phiên thất bại (${response.status.value}): $bodyText")
        }
        val parsed = json.decodeFromString(AuthTokenResponse.serializer(), bodyText)
        val session = parsed.toSyncSession()
        sessionStore.saveSession(session)
        Either.Right(session)
    }) { e ->
        Either.Left(e.message ?: "Lỗi làm mới phiên Supabase")
    }

    suspend fun getValidSession(): Either<String, SyncSession> {
        val current = sessionStore.getSession()
            ?: return Either.Left("Chưa đăng nhập Supabase")
        val nowSec = Instant.now().epochSecond
        return if (current.expiresAtEpochSec > nowSec + 60L) {
            Either.Right(current)
        } else {
            refreshSession()
        }
    }

    suspend fun signOut() {
        val current = sessionStore.getSession()
        if (current != null) {
            runCatching {
                ktorClient.get().post("${SupabaseConfig.SUPABASE_URL}/auth/v1/logout") {
                    header("apikey", SupabaseConfig.SUPABASE_PUBLISHABLE_KEY)
                    header("Authorization", "Bearer ${current.accessToken}")
                }
            }
        }
        sessionStore.clearSession()
    }

    private fun AuthTokenResponse.toSyncSession(): SyncSession = SyncSession(
        accessToken = accessToken,
        refreshToken = refreshToken,
        userId = user.id,
        userEmail = user.email.orEmpty(),
        expiresAtEpochSec = expiresAt ?: (Instant.now().epochSecond + expiresIn),
    )
}
