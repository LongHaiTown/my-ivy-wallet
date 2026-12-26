package com.ivy.base.legacy

import androidx.compose.runtime.Immutable

@Immutable
enum class LightThemePreset(val key: String) {
    IVY_CLASSIC("ivy-classic"),
    WARM_PAPER("warm-paper"),
    MINT_FINANCE("mint-finance"),
    OCEAN_CRISP("ocean-crisp");

    companion object {
        fun fromKey(key: String?): LightThemePreset =
            entries.firstOrNull { it.key == key } ?: IVY_CLASSIC
    }
}

@Immutable
enum class DarkThemePreset(val key: String) {
    SLATE_INDIGO("slate-indigo"),
    SOFT_GRAPHITE("soft-graphite"),
    MIDNIGHT_OCEAN("midnight-ocean"),
    IVY_OBSIDIAN("ivy-obsidian");

    companion object {
        fun fromKey(key: String?): DarkThemePreset =
            entries.firstOrNull { it.key == key } ?: SLATE_INDIGO
    }
}

@Immutable
enum class UiStyle(val key: String) {
    LEGACY("legacy"),
    MODERN("modern");

    companion object {
        fun fromKey(key: String?): UiStyle =
            entries.firstOrNull { it.key == key } ?: LEGACY
    }
}
