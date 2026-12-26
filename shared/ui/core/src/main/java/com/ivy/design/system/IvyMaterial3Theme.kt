package com.ivy.design.system

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset
import com.ivy.design.system.colors.IvyColors
import com.ivy.design.system.colors.ThemePaletteSpec
import com.ivy.design.system.colors.darkPresetPalette
import com.ivy.design.system.colors.lightPresetPalette

@Composable
fun IvyMaterial3Theme(
    isTrueBlack: Boolean,
    dark: Boolean = isSystemInDarkTheme(),
    lightPreset: LightThemePreset? = null,
    darkPreset: DarkThemePreset? = null,
    content: @Composable () -> Unit
) {
    val colorScheme = when {
        dark && !isTrueBlack && darkPreset != null ->
            paletteToColorScheme(darkPresetPalette(darkPreset))

        !dark && lightPreset != null ->
            paletteToColorScheme(lightPresetPalette(lightPreset))

        dark -> ivyDarkColorScheme(isTrueBlack)
        else -> ivyLightColorScheme()
    }
    MaterialTheme(
        colorScheme = colorScheme,
        content = content,
    )
}

private fun paletteToColorScheme(palette: ThemePaletteSpec): ColorScheme = ColorScheme(
    primary = palette.primary,
    onPrimary = palette.onPrimary,
    primaryContainer = palette.primaryContainer,
    onPrimaryContainer = palette.onPrimary,
    inversePrimary = palette.heroTo,
    secondary = palette.income,
    onSecondary = IvyColors.White,
    secondaryContainer = if (palette.isLight) IvyColors.Green.light else IvyColors.Green.dark,
    onSecondaryContainer = IvyColors.White,
    tertiary = palette.income,
    onTertiary = IvyColors.White,
    tertiaryContainer = if (palette.isLight) IvyColors.Green.light else IvyColors.Green.dark,
    onTertiaryContainer = IvyColors.White,

    error = palette.expense,
    onError = IvyColors.White,
    errorContainer = if (palette.isLight) IvyColors.Red.light else IvyColors.Red.dark,
    onErrorContainer = IvyColors.White,

    background = palette.background,
    onBackground = palette.onBackground,
    surface = palette.surface,
    onSurface = palette.onBackground,
    surfaceVariant = palette.surfaceVariant,
    onSurfaceVariant = palette.onSurfaceVariant,
    surfaceTint = palette.primary,
    inverseSurface = if (palette.isLight) IvyColors.DarkGray else IvyColors.LightGray,
    inverseOnSurface = if (palette.isLight) IvyColors.White else palette.background,

    outline = palette.onSurfaceVariant,
    outlineVariant = palette.border,
    scrim = IvyColors.ExtraDarkGray.copy(alpha = 0.8f),
)

private fun ivyLightColorScheme(): ColorScheme = ColorScheme(
    primary = IvyColors.Purple.primary,
    onPrimary = IvyColors.White,
    primaryContainer = IvyColors.Purple.light,
    onPrimaryContainer = IvyColors.White,
    inversePrimary = IvyColors.Purple.dark,
    secondary = IvyColors.Green.primary,
    onSecondary = IvyColors.White,
    secondaryContainer = IvyColors.Green.light,
    onSecondaryContainer = IvyColors.White,
    tertiary = IvyColors.Green.primary,
    onTertiary = IvyColors.White,
    tertiaryContainer = IvyColors.Green.light,
    onTertiaryContainer = IvyColors.White,

    error = IvyColors.Red.primary,
    onError = IvyColors.White,
    errorContainer = IvyColors.Red.light,
    onErrorContainer = IvyColors.White,

    background = IvyColors.White,
    onBackground = IvyColors.Black,
    surface = IvyColors.White,
    onSurface = IvyColors.Black,
    surfaceVariant = IvyColors.ExtraLightGray,
    onSurfaceVariant = IvyColors.Black,
    surfaceTint = IvyColors.Black,
    inverseSurface = IvyColors.DarkGray,
    inverseOnSurface = IvyColors.White,

    outline = IvyColors.Gray,
    outlineVariant = IvyColors.DarkGray,
    scrim = IvyColors.ExtraDarkGray.copy(alpha = 0.8f)
)

private fun ivyDarkColorScheme(isTrueBlack: Boolean): ColorScheme = ColorScheme(
    primary = IvyColors.Purple.primary,
    onPrimary = IvyColors.White,
    primaryContainer = IvyColors.Purple.light,
    onPrimaryContainer = IvyColors.White,
    inversePrimary = IvyColors.Purple.dark,
    secondary = IvyColors.Green.primary,
    onSecondary = IvyColors.White,
    secondaryContainer = IvyColors.Green.light,
    onSecondaryContainer = IvyColors.White,
    tertiary = IvyColors.Green.primary,
    onTertiary = IvyColors.White,
    tertiaryContainer = IvyColors.Green.light,
    onTertiaryContainer = IvyColors.White,

    error = IvyColors.Red.primary,
    onError = IvyColors.White,
    errorContainer = IvyColors.Red.light,
    onErrorContainer = IvyColors.White,

    background = if (isTrueBlack) IvyColors.TrueBlack else IvyColors.Black,
    onBackground = IvyColors.White,
    surface = if (isTrueBlack) IvyColors.TrueBlack else IvyColors.Black,
    onSurface = IvyColors.White,
    surfaceVariant = IvyColors.ExtraDarkGray,
    onSurfaceVariant = IvyColors.White,
    surfaceTint = IvyColors.White,
    inverseSurface = IvyColors.LightGray,
    inverseOnSurface = if (isTrueBlack) IvyColors.TrueBlack else IvyColors.Black,

    outline = IvyColors.Gray,
    outlineVariant = IvyColors.LightGray,
    scrim = IvyColors.ExtraLightGray.copy(alpha = 0.8f)
)
