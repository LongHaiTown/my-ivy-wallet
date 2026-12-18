package com.ivy.data.sync

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import timber.log.Timber

@HiltWorker
class SupabaseSyncWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val syncEngine: SupabaseSyncEngine,
    private val sessionStore: SyncSessionStore,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        if (sessionStore.getSession() == null) {
            return Result.success()
        }

        return syncEngine.syncNow().fold(
            ifLeft = { error ->
                Timber.w("SupabaseSyncWorker failed (attempt=$runAttemptCount): $error")
                if (runAttemptCount < 3) Result.retry() else Result.failure()
            },
            ifRight = { report ->
                Timber.i(
                    "SupabaseSyncWorker succeeded: pushed=${report.pushedCount}, pulled=${report.pulledCount}"
                )
                Result.success()
            }
        )
    }
}
