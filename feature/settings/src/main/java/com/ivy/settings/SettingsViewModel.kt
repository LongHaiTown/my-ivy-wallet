package com.ivy.settings

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.viewModelScope
import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset
import com.ivy.base.legacy.SharedPrefs
import com.ivy.base.legacy.Theme
import com.ivy.base.legacy.UiStyle
import com.ivy.base.legacy.refreshWidget
import com.ivy.data.DataObserver
import com.ivy.data.DataWriteEvent
import com.ivy.data.backup.BackupDataUseCase
import com.ivy.data.sync.SupabaseAuthClient
import com.ivy.data.sync.SupabaseSyncEngine
import com.ivy.data.sync.SupabaseSyncScheduler
import com.ivy.data.sync.SyncSessionStore
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import com.ivy.data.db.dao.read.SettingsDao
import com.ivy.data.db.dao.write.WriteSettingsDao
import com.ivy.data.model.primitive.AssetCode
import com.ivy.domain.RootScreen
import com.ivy.domain.usecase.csv.ExportCsvUseCase
import com.ivy.domain.usecase.exchange.SyncExchangeRatesUseCase
import com.ivy.frp.monad.Res
import com.ivy.legacy.IvyWalletCtx
import com.ivy.legacy.LogoutLogic
import com.ivy.legacy.domain.action.settings.UpdateSettingsAct
import com.ivy.legacy.utils.getISOFormattedDateTime
import com.ivy.legacy.utils.ioThread
import com.ivy.legacy.utils.timeNowUTC
import com.ivy.legacy.utils.uiThread
import com.ivy.ui.ComposeViewModel
import com.ivy.wallet.domain.action.global.StartDayOfMonthAct
import com.ivy.wallet.domain.action.global.UpdateStartDayOfMonthAct
import com.ivy.wallet.domain.action.settings.SettingsAct
import com.ivy.widget.balance.WalletBalanceWidgetReceiver
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import javax.inject.Inject

@Stable
@SuppressLint("StaticFieldLeak")
@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val settingsDao: SettingsDao,
    private val ivyContext: IvyWalletCtx,
    private val logoutLogic: LogoutLogic,
    private val sharedPrefs: SharedPrefs,
    private val backupDataUseCase: BackupDataUseCase,
    private val startDayOfMonthAct: StartDayOfMonthAct,
    private val updateStartDayOfMonthAct: UpdateStartDayOfMonthAct,
    private val syncExchangeRatesUseCase: SyncExchangeRatesUseCase,
    private val settingsAct: SettingsAct,
    private val updateSettingsAct: UpdateSettingsAct,
    private val settingsWriter: WriteSettingsDao,
    private val exportCsvUseCase: ExportCsvUseCase,
    private val supabaseAuthClient: SupabaseAuthClient,
    private val supabaseSyncEngine: SupabaseSyncEngine,
    private val syncSessionStore: SyncSessionStore,
    private val syncScheduler: SupabaseSyncScheduler,
    private val dataObserver: DataObserver,
    @ApplicationContext private val context: Context
) : ComposeViewModel<SettingsState, SettingsEvent>() {

    private val currencyCode = mutableStateOf("")
    private val name = mutableStateOf("")
    private val currentTheme = mutableStateOf<Theme>(Theme.AUTO)
    private val uiStyle = mutableStateOf(UiStyle.LEGACY)
    private val lightThemePreset = mutableStateOf(LightThemePreset.IVY_CLASSIC)
    private val darkThemePreset = mutableStateOf(DarkThemePreset.SLATE_INDIGO)
    private val lockApp = mutableStateOf(false)
    private val showNotifications = mutableStateOf(true)
    private val hideCurrentBalance = mutableStateOf(false)
    private val hideIncome = mutableStateOf(false)
    private val treatTransfersAsIncomeExpense = mutableStateOf(false)
    private val startDateOfMonth = mutableIntStateOf(1)
    private val progressState = mutableStateOf(false)
    private val isCloudSyncing = mutableStateOf(false)
    private val cloudStatusMessage = mutableStateOf<String?>(null)
    private val cloudIsError = mutableStateOf(false)

    @Composable
    override fun uiState(): SettingsState {
        LaunchedEffect(Unit) {
            onStart()
        }

        return SettingsState(
            currencyCode = getCurrencyCode(),
            name = getName(),
            currentTheme = getCurrentTheme(),
            uiStyle = uiStyle.value,
            lightThemePreset = lightThemePreset.value,
            darkThemePreset = darkThemePreset.value,
            lockApp = getLockApp(),
            showNotifications = getShowNotifications(),
            hideCurrentBalance = getHideCurrentBalance(),
            treatTransfersAsIncomeExpense = getTreatTransfersAsIncomeExpense(),
            startDateOfMonth = getStartDateOfMonth(),
            progressState = getProgressState(),
            hideIncome = getHideIncome(),
            languageOptionVisible = isLanguageOptionVisible(),
            cloudSync = getCloudSyncState()
        )
    }

    private suspend fun onStart() {
        initializeCurrency()
        initializeName()
        initializeCurrentTheme()
        initializeAppearancePresets()
        initializeLockApp()
        initializeShowNotifications()
        initializeHideCurrentBalance()
        initializeHideIncome()
        initializeTransfersAsIncomeExpense()
        initializeStartDateOfMonth()
    }

    private suspend fun initializeCurrency() {
        val settings = ioThread {
            settingsDao.findFirst()
        }

        currencyCode.value = settings.currency
    }

    private suspend fun initializeName() {
        val settings = ioThread {
            settingsDao.findFirst()
        }

        name.value = settings.name
    }

    private suspend fun initializeCurrentTheme() {
        currentTheme.value = settingsAct(Unit).theme
    }

    private fun initializeAppearancePresets() {
        val loadedStyle = UiStyle.fromKey(sharedPrefs.getString(SharedPrefs.UI_STYLE, null))
        val loadedLight = LightThemePreset.fromKey(
            sharedPrefs.getString(SharedPrefs.LIGHT_THEME_PRESET, null)
        )
        val loadedDark = DarkThemePreset.fromKey(
            sharedPrefs.getString(SharedPrefs.DARK_THEME_PRESET, null)
        )
        uiStyle.value = loadedStyle
        lightThemePreset.value = loadedLight
        darkThemePreset.value = loadedDark
        ivyContext.switchUiStyle(loadedStyle)
        ivyContext.switchLightThemePreset(loadedLight)
        ivyContext.switchDarkThemePreset(loadedDark)
    }

    private fun initializeLockApp() {
        lockApp.value = sharedPrefs.getBoolean(SharedPrefs.APP_LOCK_ENABLED, false)
    }

    private fun initializeShowNotifications() {
        showNotifications.value = sharedPrefs.getBoolean(
            SharedPrefs.SHOW_NOTIFICATIONS, true
        )
    }

    private fun initializeHideCurrentBalance() {
        hideCurrentBalance.value =
            sharedPrefs.getBoolean(SharedPrefs.HIDE_CURRENT_BALANCE, false)
    }

    private fun initializeHideIncome() {
        hideIncome.value =
            sharedPrefs.getBoolean(SharedPrefs.HIDE_INCOME, false)
    }

    private fun initializeTransfersAsIncomeExpense() {
        treatTransfersAsIncomeExpense.value =
            sharedPrefs.getBoolean(SharedPrefs.TRANSFERS_AS_INCOME_EXPENSE, false)
    }

    private suspend fun initializeStartDateOfMonth() {
        startDateOfMonth.intValue = startDayOfMonthAct(Unit)
    }

    @Composable
    private fun getCurrencyCode(): String {
        return currencyCode.value
    }

    @Composable
    private fun getName(): String {
        return name.value
    }

    @Composable
    private fun getCurrentTheme(): Theme {
        return currentTheme.value
    }

    @Composable
    private fun getLockApp(): Boolean {
        return lockApp.value
    }

    @Composable
    private fun getShowNotifications(): Boolean {
        return showNotifications.value
    }

    @Composable
    private fun getHideCurrentBalance(): Boolean {
        return hideCurrentBalance.value
    }

    @Composable
    private fun getHideIncome(): Boolean {
        return hideIncome.value
    }

    @Composable
    private fun getTreatTransfersAsIncomeExpense(): Boolean {
        return treatTransfersAsIncomeExpense.value
    }

    @Composable
    private fun getStartDateOfMonth(): String {
        return startDateOfMonth.intValue.toString()
    }

    @Composable
    private fun getProgressState(): Boolean {
        return progressState.value
    }

    private fun isLanguageOptionVisible(): Boolean {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
    }

    override fun onEvent(event: SettingsEvent) {
        when (event) {
            is SettingsEvent.SetCurrency -> setCurrency(event.newCurrency)
            is SettingsEvent.SetName -> setName(event.newName)
            is SettingsEvent.ExportToCsv -> exportToCSV(event.rootScreen)
            is SettingsEvent.BackupData -> exportToZip(event.rootScreen)
            SettingsEvent.SwitchTheme -> switchTheme()
            is SettingsEvent.SetUiStyle -> setUiStyle(event.uiStyle)
            is SettingsEvent.SetLightThemePreset -> setLightThemePreset(event.preset)
            is SettingsEvent.SetDarkThemePreset -> setDarkThemePreset(event.preset)
            is SettingsEvent.SetLockApp -> setLockApp(event.lockApp)
            is SettingsEvent.SetShowNotifications -> setShowNotifications(event.showNotifications)
            is SettingsEvent.SetHideCurrentBalance -> setHideCurrentBalance(
                event.hideCurrentBalance
            )

            is SettingsEvent.SetHideIncome -> setHideIncome(
                event.hideIncome
            )

            is SettingsEvent.SetTransfersAsIncomeExpense -> setTransfersAsIncomeExpense(
                event.treatTransfersAsIncomeExpense
            )

            is SettingsEvent.SetStartDateOfMonth -> setStartDateOfMonth(event.startDate)

            SettingsEvent.DeleteCloudUserData -> deleteCloudUserData()
            SettingsEvent.DeleteAllUserData -> deleteAllUserData()
            SettingsEvent.SwitchLanguage -> switchLanguage()
            is SettingsEvent.CloudSignIn -> cloudSignIn(event.email, event.password)
            SettingsEvent.CloudSignOut -> cloudSignOut()
            SettingsEvent.CloudSyncNow -> cloudSyncNow()
            SettingsEvent.CloudPullFull -> cloudPullFull()
        }
    }

    private fun setCurrency(newCurrency: String) {
        currencyCode.value = newCurrency

        viewModelScope.launch {
            ioThread {
                settingsWriter.save(
                    settingsDao.findFirst().copy(
                        currency = newCurrency
                    )
                )
                AssetCode.from(newCurrency).onRight {
                    syncExchangeRatesUseCase.sync(it)
                }
            }
        }
    }

    private fun setName(newName: String) {
        name.value = newName

        viewModelScope.launch {
            ioThread {
                settingsWriter.save(
                    settingsDao.findFirst().copy(
                        name = newName
                    )
                )
            }
        }
    }

    private fun exportToCSV(rootScreen: RootScreen) {
        ivyContext.createNewFile(
            "IvyWalletExport_${
                timeNowUTC().getISOFormattedDateTime()
            }.csv"
        ) { fileUri ->
            viewModelScope.launch {
                exportCsvUseCase.exportToFile(
                    outputFile = fileUri
                )

                rootScreen.shareCSVFile(
                    fileUri = fileUri
                )
            }
        }
    }

    private fun exportToZip(rootScreen: RootScreen) {
        ivyContext.createNewFile(
            "IvyWalletBackup_${
                timeNowUTC().getISOFormattedDateTime()
            }.zip"
        ) { fileUri ->
            viewModelScope.launch(Dispatchers.IO) {
                progressState.value = true
                backupDataUseCase.exportToFile(zipFileUri = fileUri)
                progressState.value = false

                sharedPrefs.putBoolean(SharedPrefs.DATA_BACKUP_COMPLETED, true)
                ivyContext.dataBackupCompleted = true

                uiThread {
                    rootScreen.shareZipFile(
                        fileUri = fileUri
                    )
                }
            }
        }
    }

    private fun switchTheme() {
        viewModelScope.launch {
            settingsAct.getSettingsWithNextTheme().run {
                updateSettingsAct(this)
                ivyContext.switchTheme(this.theme)
                currentTheme.value = this.theme
            }
        }
    }

    private fun setUiStyle(style: UiStyle) {
        uiStyle.value = style
        ivyContext.switchUiStyle(style)
        sharedPrefs.putString(SharedPrefs.UI_STYLE, style.key)
    }

    private fun setLightThemePreset(preset: LightThemePreset) {
        lightThemePreset.value = preset
        ivyContext.switchLightThemePreset(preset)
        sharedPrefs.putString(SharedPrefs.LIGHT_THEME_PRESET, preset.key)
        if (currentTheme.value == Theme.DARK || currentTheme.value == Theme.AMOLED_DARK) {
            viewModelScope.launch {
                val updated = settingsAct.getSettings().copy(theme = Theme.LIGHT)
                updateSettingsAct(updated)
                ivyContext.switchTheme(Theme.LIGHT)
                currentTheme.value = Theme.LIGHT
            }
        }
    }

    private fun setDarkThemePreset(preset: DarkThemePreset) {
        darkThemePreset.value = preset
        ivyContext.switchDarkThemePreset(preset)
        sharedPrefs.putString(SharedPrefs.DARK_THEME_PRESET, preset.key)
        if (currentTheme.value == Theme.LIGHT) {
            viewModelScope.launch {
                val updated = settingsAct.getSettings().copy(theme = Theme.DARK)
                updateSettingsAct(updated)
                ivyContext.switchTheme(Theme.DARK)
                currentTheme.value = Theme.DARK
            }
        }
    }

    private fun setLockApp(lock: Boolean) {
        lockApp.value = lock

        viewModelScope.launch {
            sharedPrefs.putBoolean(SharedPrefs.APP_LOCK_ENABLED, lock)
            refreshWidget(WalletBalanceWidgetReceiver::class.java)
        }
    }

    private fun setShowNotifications(notificationsShow: Boolean) {
        showNotifications.value = notificationsShow

        viewModelScope.launch {
            sharedPrefs.putBoolean(SharedPrefs.SHOW_NOTIFICATIONS, notificationsShow)
        }
    }

    private fun setHideCurrentBalance(hideBalance: Boolean) {
        hideCurrentBalance.value = hideBalance

        viewModelScope.launch {
            sharedPrefs.putBoolean(SharedPrefs.HIDE_CURRENT_BALANCE, hideBalance)
        }
    }

    private fun setHideIncome(isHideIncome: Boolean) {
        hideIncome.value = isHideIncome

        viewModelScope.launch {
            sharedPrefs.putBoolean(SharedPrefs.HIDE_INCOME, isHideIncome)
        }
    }

    private fun setTransfersAsIncomeExpense(setTransfersAsIncomeExpense: Boolean) {
        treatTransfersAsIncomeExpense.value = setTransfersAsIncomeExpense

        viewModelScope.launch {
            sharedPrefs.putBoolean(
                SharedPrefs.TRANSFERS_AS_INCOME_EXPENSE,
                treatTransfersAsIncomeExpense.value
            )
        }
    }

    private fun setStartDateOfMonth(startDate: Int) {
        viewModelScope.launch {
            when (val res = updateStartDayOfMonthAct(startDate)) {
                is Res.Err -> {}
                is Res.Ok -> {
                    startDateOfMonth.intValue = res.data
                }
            }
        }
    }

    private fun deleteCloudUserData() {
        viewModelScope.launch {
            cloudLogout()
        }
    }

    private fun cloudLogout() {
        viewModelScope.launch {
            logoutLogic.cloudLogout()
        }
    }

    private fun deleteAllUserData() {
        viewModelScope.launch {
            logout()
        }
    }

    private fun logout() {
        viewModelScope.launch {
            syncScheduler.cancelSync()
            logoutLogic.logout()
        }
    }

    private fun switchLanguage() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val intent = Intent(Settings.ACTION_APP_LOCALE_SETTINGS)
            intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            intent.data = Uri.fromParts("package", context.packageName, null)
            context.applicationContext.startActivity(intent)
        }
    }

    @Composable
    private fun getCloudSyncState(): CloudSyncUiState {
        val session = syncSessionStore.sessionFlow.collectAsState(initial = null).value
        val lastSynced = syncSessionStore.lastSyncedAtFlow.collectAsState(initial = null).value
        val formattedTime = lastSynced?.let {
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")
                .withZone(ZoneId.systemDefault())
                .format(it)
        }
        return CloudSyncUiState(
            signedInEmail = session?.userEmail?.takeIf { it.isNotBlank() } ?: session?.userId,
            lastSyncedAtText = formattedTime,
            isSyncing = isCloudSyncing.value,
            statusMessage = cloudStatusMessage.value,
            isError = cloudIsError.value,
        )
    }

    private fun cloudSignIn(email: String, password: String) {
        viewModelScope.launch {
            isCloudSyncing.value = true
            cloudStatusMessage.value = null
            cloudIsError.value = false
            supabaseAuthClient.signIn(email, password).fold(
                ifLeft = { err ->
                    cloudIsError.value = true
                    cloudStatusMessage.value = err
                },
                ifRight = { session ->
                    syncScheduler.schedulePeriodicSync()
                    cloudIsError.value = false
                    cloudStatusMessage.value = "Đăng nhập thành công (${session.userEmail}). Đã bật đồng bộ định kỳ."
                }
            )
            isCloudSyncing.value = false
        }
    }

    private fun cloudSignOut() {
        viewModelScope.launch {
            isCloudSyncing.value = true
            syncScheduler.cancelSync()
            supabaseAuthClient.signOut()
            cloudIsError.value = false
            cloudStatusMessage.value = "Đã đăng xuất khỏi Supabase."
            isCloudSyncing.value = false
        }
    }

    private fun cloudSyncNow() {
        viewModelScope.launch {
            isCloudSyncing.value = true
            cloudStatusMessage.value = "Đang đồng bộ 2 chiều..."
            cloudIsError.value = false
            supabaseSyncEngine.syncNow().fold(
                ifLeft = { err ->
                    cloudIsError.value = true
                    cloudStatusMessage.value = err
                },
                ifRight = { report ->
                    dataObserver.post(DataWriteEvent.AllDataChange)
                    refreshWidget(WalletBalanceWidgetReceiver::class.java)
                    cloudIsError.value = false
                    cloudStatusMessage.value =
                        "Đồng bộ thành công: đẩy ${report.pushedCount}, kéo ${report.pulledCount} bản ghi."
                }
            )
            isCloudSyncing.value = false
        }
    }

    private fun cloudPullFull() {
        viewModelScope.launch {
            isCloudSyncing.value = true
            cloudStatusMessage.value = "Đang tải toàn bộ dữ liệu từ Supabase..."
            cloudIsError.value = false
            supabaseSyncEngine.pullFullFromCloud().fold(
                ifLeft = { err ->
                    cloudIsError.value = true
                    cloudStatusMessage.value = err
                },
                ifRight = { report ->
                    dataObserver.post(DataWriteEvent.AllDataChange)
                    refreshWidget(WalletBalanceWidgetReceiver::class.java)
                    cloudIsError.value = false
                    cloudStatusMessage.value =
                        "Đã khôi phục ${report.pulledCount} bản ghi từ Supabase về máy!"
                }
            )
            isCloudSyncing.value = false
        }
    }

}
