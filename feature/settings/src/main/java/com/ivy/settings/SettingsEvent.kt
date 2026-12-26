package com.ivy.settings

import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset
import com.ivy.base.legacy.UiStyle
import com.ivy.domain.RootScreen

sealed interface SettingsEvent {
    data class SetCurrency(val newCurrency: String) : SettingsEvent
    data class SetName(val newName: String) : SettingsEvent
    data class ExportToCsv(val rootScreen: RootScreen) : SettingsEvent
    data class BackupData(val rootScreen: RootScreen) : SettingsEvent
    data object SwitchTheme : SettingsEvent
    data class SetUiStyle(val uiStyle: UiStyle) : SettingsEvent
    data class SetLightThemePreset(val preset: LightThemePreset) : SettingsEvent
    data class SetDarkThemePreset(val preset: DarkThemePreset) : SettingsEvent
    data class SetLockApp(val lockApp: Boolean) : SettingsEvent
    data class SetShowNotifications(val showNotifications: Boolean) : SettingsEvent
    data class SetHideCurrentBalance(val hideCurrentBalance: Boolean) : SettingsEvent
    data class SetHideIncome(val hideIncome: Boolean) : SettingsEvent
    data class SetTransfersAsIncomeExpense(val treatTransfersAsIncomeExpense: Boolean) :
        SettingsEvent

    data class SetStartDateOfMonth(val startDate: Int) : SettingsEvent
    data object DeleteCloudUserData : SettingsEvent
    data object DeleteAllUserData : SettingsEvent
    data object SwitchLanguage : SettingsEvent

    // M5: Supabase Cloud Sync
    data class CloudSignIn(val email: String, val password: String) : SettingsEvent
    data object CloudSignOut : SettingsEvent
    data object CloudSyncNow : SettingsEvent
    data object CloudPullFull : SettingsEvent
}
