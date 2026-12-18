package com.ivy.data.sync

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

data class SyncSession(
    val accessToken: String,
    val refreshToken: String,
    val userId: String,
    val userEmail: String,
    val expiresAtEpochSec: Long,
)

@Singleton
class SyncSessionStore @Inject constructor(
    private val dataStore: DataStore<Preferences>,
) {
    private object Keys {
        val ACCESS_TOKEN = stringPreferencesKey("supabase_access_token")
        val REFRESH_TOKEN = stringPreferencesKey("supabase_refresh_token")
        val USER_ID = stringPreferencesKey("supabase_user_id")
        val USER_EMAIL = stringPreferencesKey("supabase_user_email")
        val EXPIRES_AT = longPreferencesKey("supabase_expires_at")
        val LAST_SYNCED_AT = longPreferencesKey("supabase_last_synced_at_ms")
    }

    val sessionFlow: Flow<SyncSession?> = dataStore.data.map { prefs ->
        val access = prefs[Keys.ACCESS_TOKEN] ?: return@map null
        val refresh = prefs[Keys.REFRESH_TOKEN] ?: return@map null
        val userId = prefs[Keys.USER_ID] ?: return@map null
        SyncSession(
            accessToken = access,
            refreshToken = refresh,
            userId = userId,
            userEmail = prefs[Keys.USER_EMAIL].orEmpty(),
            expiresAtEpochSec = prefs[Keys.EXPIRES_AT] ?: 0L,
        )
    }

    val lastSyncedAtFlow: Flow<Instant?> = dataStore.data.map { prefs ->
        prefs[Keys.LAST_SYNCED_AT]?.takeIf { it > 0L }?.let(Instant::ofEpochMilli)
    }

    suspend fun getSession(): SyncSession? = sessionFlow.first()

    suspend fun saveSession(session: SyncSession) {
        dataStore.edit { prefs ->
            prefs[Keys.ACCESS_TOKEN] = session.accessToken
            prefs[Keys.REFRESH_TOKEN] = session.refreshToken
            prefs[Keys.USER_ID] = session.userId
            prefs[Keys.USER_EMAIL] = session.userEmail
            prefs[Keys.EXPIRES_AT] = session.expiresAtEpochSec
        }
    }

    suspend fun clearSession() {
        dataStore.edit { prefs ->
            prefs.remove(Keys.ACCESS_TOKEN)
            prefs.remove(Keys.REFRESH_TOKEN)
            prefs.remove(Keys.USER_ID)
            prefs.remove(Keys.USER_EMAIL)
            prefs.remove(Keys.EXPIRES_AT)
        }
    }

    suspend fun getLastSyncedAt(): Instant =
        lastSyncedAtFlow.first() ?: Instant.EPOCH

    suspend fun saveLastSyncedAt(instant: Instant) {
        dataStore.edit { prefs ->
            prefs[Keys.LAST_SYNCED_AT] = instant.toEpochMilli()
        }
    }

    suspend fun resetLastSyncedAt() {
        dataStore.edit { prefs ->
            prefs.remove(Keys.LAST_SYNCED_AT)
        }
    }
}
