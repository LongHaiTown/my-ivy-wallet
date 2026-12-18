package com.ivy.settings

import com.ivy.base.legacy.Theme

data class CloudSyncUiState(
    val signedInEmail: String? = null,
    val lastSyncedAtText: String? = null,
    val isSyncing: Boolean = false,
    val statusMessage: String? = null,
    val isError: Boolean = false,
)

data class SettingsState(
    val currencyCode: String,
    val name: String,
    val currentTheme: Theme,
    val lockApp: Boolean,
    val showNotifications: Boolean,
    val hideCurrentBalance: Boolean,
    val hideIncome: Boolean,
    val treatTransfersAsIncomeExpense: Boolean,
    val startDateOfMonth: String,
    val progressState: Boolean,
    val languageOptionVisible: Boolean,
    val cloudSync: CloudSyncUiState = CloudSyncUiState(),
)
