package com.ivy.design.system.colors

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset

@Immutable
data class ThemePaletteSpec(
    val background: Color,
    val surface: Color,
    val surfaceVariant: Color,
    val onBackground: Color,
    val onSurfaceVariant: Color,
    val border: Color,
    val primary: Color,
    val primaryContainer: Color,
    val onPrimary: Color,
    val income: Color,
    val expense: Color,
    val warning: Color,
    val heroFrom: Color,
    val heroVia: Color,
    val heroTo: Color,
    val isLight: Boolean,
)

fun lightPresetPalette(preset: LightThemePreset): ThemePaletteSpec = when (preset) {
    LightThemePreset.IVY_CLASSIC -> ThemePaletteSpec(
        background = Color(0xFFF4F4F9),
        surface = Color(0xFFFFFFFF),
        surfaceVariant = Color(0xFFEBEBF0),
        onBackground = Color(0xFF09090A),
        onSurfaceVariant = Color(0xFF74747A),
        border = Color(0xFFE0E0EA),
        primary = Color(0xFF5C3DF5),
        primaryContainer = Color(0xFF9987F5),
        onPrimary = Color(0xFFFAFAFC),
        income = Color(0xFF12B880),
        expense = Color(0xFFF53D3D),
        warning = Color(0xFFF57A3D),
        heroFrom = Color(0xFF5C3DF5),
        heroVia = Color(0xFF4B30D6),
        heroTo = Color(0xFF311F8C),
        isLight = true,
    )

    LightThemePreset.WARM_PAPER -> ThemePaletteSpec(
        background = Color(0xFFF6F3EC),
        surface = Color(0xFFFFFEFA),
        surfaceVariant = Color(0xFFEDE8DC),
        onBackground = Color(0xFF1C1917),
        onSurfaceVariant = Color(0xFF6E675F),
        border = Color(0xFFE4DDD0),
        primary = Color(0xFF5C3DF5),
        primaryContainer = Color(0xFF9987F5),
        onPrimary = Color(0xFFFAFAFC),
        income = Color(0xFF12B880),
        expense = Color(0xFFF53D3D),
        warning = Color(0xFFF57A3D),
        heroFrom = Color(0xFF5B3EE8),
        heroVia = Color(0xFF4A32C2),
        heroTo = Color(0xFF33218C),
        isLight = true,
    )

    LightThemePreset.MINT_FINANCE -> ThemePaletteSpec(
        background = Color(0xFFF1F7F4),
        surface = Color(0xFFFFFFFF),
        surfaceVariant = Color(0xFFE4F0EA),
        onBackground = Color(0xFF0D1F18),
        onSurfaceVariant = Color(0xFF546B60),
        border = Color(0xFFD5E6DD),
        primary = Color(0xFF0F9D6E),
        primaryContainer = Color(0xFF5AE0B4),
        onPrimary = Color(0xFFFAFAFC),
        income = Color(0xFF12B880),
        expense = Color(0xFFF53D3D),
        warning = Color(0xFFF57A3D),
        heroFrom = Color(0xFF10A372),
        heroVia = Color(0xFF0C825B),
        heroTo = Color(0xFF07593E),
        isLight = true,
    )

    LightThemePreset.OCEAN_CRISP -> ThemePaletteSpec(
        background = Color(0xFFF1F5FA),
        surface = Color(0xFFFFFFFF),
        surfaceVariant = Color(0xFFE5ECF6),
        onBackground = Color(0xFF0F172A),
        onSurfaceVariant = Color(0xFF52637A),
        border = Color(0xFFD6E0EE),
        primary = Color(0xFF2563EB),
        primaryContainer = Color(0xFF93C5FD),
        onPrimary = Color(0xFFFAFAFC),
        income = Color(0xFF12B880),
        expense = Color(0xFFF53D3D),
        warning = Color(0xFFF57A3D),
        heroFrom = Color(0xFF2563EB),
        heroVia = Color(0xFF1D4ED8),
        heroTo = Color(0xFF1E3A8A),
        isLight = true,
    )
}

fun darkPresetPalette(preset: DarkThemePreset): ThemePaletteSpec = when (preset) {
    DarkThemePreset.SLATE_INDIGO -> ThemePaletteSpec(
        background = Color(0xFF14161D),
        surface = Color(0xFF1D202B),
        surfaceVariant = Color(0xFF262A38),
        onBackground = Color(0xFFE8EAF2),
        onSurfaceVariant = Color(0xFF9AA0B4),
        border = Color(0xFF2E3345),
        primary = Color(0xFF7B63F9),
        primaryContainer = Color(0xFF9987F5),
        onPrimary = Color(0xFFF5F6FB),
        income = Color(0xFF22C993),
        expense = Color(0xFFF66B6B),
        warning = Color(0xFFF58D56),
        heroFrom = Color(0xFF5C42EA),
        heroVia = Color(0xFF4630BD),
        heroTo = Color(0xFF2E1F82),
        isLight = false,
    )

    DarkThemePreset.SOFT_GRAPHITE -> ThemePaletteSpec(
        background = Color(0xFF1D1F24),
        surface = Color(0xFF272A32),
        surfaceVariant = Color(0xFF313540),
        onBackground = Color(0xFFECEEF4),
        onSurfaceVariant = Color(0xFFA6ACBC),
        border = Color(0xFF3B404E),
        primary = Color(0xFF826BF9),
        primaryContainer = Color(0xFFA896FB),
        onPrimary = Color(0xFFF5F6FB),
        income = Color(0xFF2ACFA0),
        expense = Color(0xFFF77878),
        warning = Color(0xFFF59663),
        heroFrom = Color(0xFF6047EB),
        heroVia = Color(0xFF4B35C2),
        heroTo = Color(0xFF34248C),
        isLight = false,
    )

    DarkThemePreset.MIDNIGHT_OCEAN -> ThemePaletteSpec(
        background = Color(0xFF101826),
        surface = Color(0xFF19263B),
        surfaceVariant = Color(0xFF1F2E46),
        onBackground = Color(0xFFE8EFFA),
        onSurfaceVariant = Color(0xFF93A6C4),
        border = Color(0xFF2B3F5E),
        primary = Color(0xFF4F8CF7),
        primaryContainer = Color(0xFF6BA0FA),
        onPrimary = Color(0xFFF5F8FE),
        income = Color(0xFF22C993),
        expense = Color(0xFFF66B6B),
        warning = Color(0xFFF58D56),
        heroFrom = Color(0xFF2563EB),
        heroVia = Color(0xFF1D49B8),
        heroTo = Color(0xFF162E75),
        isLight = false,
    )

    DarkThemePreset.IVY_OBSIDIAN -> ThemePaletteSpec(
        background = Color(0xFF09090C),
        surface = Color(0xFF131318),
        surfaceVariant = Color(0xFF1D1D24),
        onBackground = Color(0xFFF4F4FA),
        onSurfaceVariant = Color(0xFF8F8F9D),
        border = Color(0xFF26262F),
        primary = Color(0xFF7B63F9),
        primaryContainer = Color(0xFF9987F5),
        onPrimary = Color(0xFFFAFAFC),
        income = Color(0xFF12B880),
        expense = Color(0xFFF56262),
        warning = Color(0xFFF57A3D),
        heroFrom = Color(0xFF5637EB),
        heroVia = Color(0xFF3B24AD),
        heroTo = Color(0xFF221466),
        isLight = false,
    )
}
