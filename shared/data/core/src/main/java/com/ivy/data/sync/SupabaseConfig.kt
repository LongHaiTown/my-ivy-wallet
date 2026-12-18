package com.ivy.data.sync

import com.ivy.data.BuildConfig

object SupabaseConfig {
    const val SUPABASE_URL: String = BuildConfig.SUPABASE_URL
    const val SUPABASE_PUBLISHABLE_KEY: String = BuildConfig.SUPABASE_PUBLISHABLE_KEY

    val isConfigured: Boolean
        get() = SUPABASE_URL.isNotBlank() && SUPABASE_PUBLISHABLE_KEY.isNotBlank()
}
