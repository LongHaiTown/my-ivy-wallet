package com.ivy.design

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset
import com.ivy.base.legacy.Theme
import com.ivy.base.legacy.UiStyle

@Deprecated("Legacy code. Don't use it, please.")
abstract class IvyContext {
    @Deprecated("Old design system. Use `:ivy-design` and Material3")
    var theme: Theme by mutableStateOf(Theme.LIGHT)
        private set

    var lightThemePreset: LightThemePreset? by mutableStateOf(null)
        private set

    var darkThemePreset: DarkThemePreset? by mutableStateOf(null)
        private set

    var uiStyle: UiStyle by mutableStateOf(UiStyle.LEGACY)
        private set

    @Deprecated("Old design system. Use `:ivy-design` and Material3")
    var screenWidth: Int = -1
        get() {
            return if (field > 0) field else throw IllegalStateException("screenWidth not initialized")
        }

    @Deprecated("Old design system. Use `:ivy-design` and Material3")
    var screenHeight: Int = -1
        get() {
            return if (field > 0) field else throw IllegalStateException("screenHeight not initialized")
        }

    @Deprecated("Old design system. Use `:ivy-design` and Material3")
    fun switchTheme(theme: Theme) {
        this.theme = theme
    }

    fun switchLightThemePreset(preset: LightThemePreset) {
        this.lightThemePreset = preset
    }

    fun switchDarkThemePreset(preset: DarkThemePreset) {
        this.darkThemePreset = preset
    }

    fun switchUiStyle(style: UiStyle) {
        this.uiStyle = style
    }
}
