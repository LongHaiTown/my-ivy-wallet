package com.ivy.data.sync

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SupabaseSyncScheduler @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val connectedConstraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

    fun schedulePeriodicSync(intervalHours: Long = 6L) {
        val request = PeriodicWorkRequestBuilder<SupabaseSyncWorker>(
            intervalHours,
            TimeUnit.HOURS,
        )
            .setConstraints(connectedConstraints)
            .build()

        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            PERIODIC_WORK_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            request,
        )
    }

    fun enqueueImmediateSync() {
        val request = OneTimeWorkRequestBuilder<SupabaseSyncWorker>()
            .setConstraints(connectedConstraints)
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            ONE_TIME_WORK_NAME,
            ExistingWorkPolicy.REPLACE,
            request,
        )
    }

    fun cancelSync() {
        WorkManager.getInstance(context).cancelUniqueWork(PERIODIC_WORK_NAME)
        WorkManager.getInstance(context).cancelUniqueWork(ONE_TIME_WORK_NAME)
    }

    companion object {
        const val PERIODIC_WORK_NAME = "SUPABASE_PERIODIC_SYNC"
        const val ONE_TIME_WORK_NAME = "SUPABASE_IMMEDIATE_SYNC"
    }
}
