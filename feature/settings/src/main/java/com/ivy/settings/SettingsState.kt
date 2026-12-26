package com.ivy.settings

import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset
import com.ivy.base.legacy.Theme
import com.ivy.base.legacy.UiStyle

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
    val uiStyle: UiStyle = UiStyle.LEGACY,
    val lightThemePreset: LightThemePreset = LightThemePreset.IVY_CLASSIC,
    val darkThemePreset: DarkThemePreset = DarkThemePreset.SLATE_INDIGO,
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
