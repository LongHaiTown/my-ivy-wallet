package com.ivy.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ivy.base.legacy.DarkThemePreset
import com.ivy.base.legacy.LightThemePreset
import com.ivy.base.legacy.UiStyle
import com.ivy.design.l0_system.UI
import com.ivy.design.l0_system.style
import com.ivy.design.system.colors.ThemePaletteSpec
import com.ivy.design.system.colors.darkPresetPalette
import com.ivy.design.system.colors.lightPresetPalette
import com.ivy.ui.R

@Composable
internal fun AppearanceSection(
    uiStyle: UiStyle,
    lightThemePreset: LightThemePreset,
    darkThemePreset: DarkThemePreset,
    onSetUiStyle: (UiStyle) -> Unit,
    onSetLightThemePreset: (LightThemePreset) -> Unit,
    onSetDarkThemePreset: (DarkThemePreset) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp),
    ) {
        // UI Style Switcher (Legacy vs Modern)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(UI.shapes.r4)
                .background(UI.colors.medium)
                .border(
                    width = 1.dp,
                    color = UI.colors.gray.copy(alpha = 0.18f),
                    shape = UI.shapes.r4,
                )
                .padding(16.dp),
        ) {
            Text(
                text = stringResource(R.string.ui_style),
                style = UI.typo.b2.style(
                    color = UI.colors.pureInverse,
                    fontWeight = FontWeight.ExtraBold,
                ),
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = stringResource(R.string.ui_style_modern_desc),
                style = UI.typo.c.style(
                    color = UI.colors.gray,
                    fontWeight = FontWeight.Medium,
                ),
            )
            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(UI.colors.pure.copy(alpha = 0.65f))
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                StyleOptionPill(
                    modifier = Modifier.weight(1f),
                    label = stringResource(R.string.ui_style_legacy),
                    selected = uiStyle == UiStyle.LEGACY,
                    onClick = { onSetUiStyle(UiStyle.LEGACY) },
                )
                StyleOptionPill(
                    modifier = Modifier.weight(1f),
                    label = stringResource(R.string.ui_style_modern),
                    selected = uiStyle == UiStyle.MODERN,
                    onClick = { onSetUiStyle(UiStyle.MODERN) },
                )
            }
        }

        Spacer(Modifier.height(14.dp))

        // Light Theme Presets (2x2 grid)
        Text(
            modifier = Modifier.padding(horizontal = 4.dp),
            text = stringResource(R.string.light_themes_section),
            style = UI.typo.c.style(
                color = UI.colors.gray,
                fontWeight = FontWeight.ExtraBold,
            ),
        )
        Spacer(Modifier.height(8.dp))
        ThemePresetGrid(
            items = LightThemePreset.entries.map { preset ->
                ThemePresetCardItem(
                    label = stringResource(lightPresetLabelRes(preset)),
                    palette = lightPresetPalette(preset),
                    selected = lightThemePreset == preset,
                    onClick = { onSetLightThemePreset(preset) },
                )
            }
        )

        Spacer(Modifier.height(14.dp))

        // Dark Theme Presets (2x2 grid)
        Text(
            modifier = Modifier.padding(horizontal = 4.dp),
            text = stringResource(R.string.dark_themes_section),
            style = UI.typo.c.style(
                color = UI.colors.gray,
                fontWeight = FontWeight.ExtraBold,
            ),
        )
        Spacer(Modifier.height(8.dp))
        ThemePresetGrid(
            items = DarkThemePreset.entries.map { preset ->
                ThemePresetCardItem(
                    label = stringResource(darkPresetLabelRes(preset)),
                    palette = darkPresetPalette(preset),
                    selected = darkThemePreset == preset,
                    onClick = { onSetDarkThemePreset(preset) },
                )
            }
        )
    }
}

private data class ThemePresetCardItem(
    val label: String,
    val palette: ThemePaletteSpec,
    val selected: Boolean,
    val onClick: () -> Unit,
)

@Composable
private fun StyleOptionPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) UI.colors.primary else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = UI.typo.b2.style(
                color = if (selected) Color.White else UI.colors.pureInverse,
                fontWeight = FontWeight.Bold,
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun ThemePresetGrid(items: List<ThemePresetCardItem>) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items.chunked(2).forEach { rowItems ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                rowItems.forEach { item ->
                    ThemePresetCard(
                        item = item,
                        modifier = Modifier.weight(1f),
                    )
                }
                if (rowItems.size == 1) {
                    Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun ThemePresetCard(
    item: ThemePresetCardItem,
    modifier: Modifier = Modifier,
) {
    val p = item.palette
    val borderColor = if (item.selected) UI.colors.primary else UI.colors.gray.copy(alpha = 0.22f)
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(UI.colors.medium)
            .border(
                width = if (item.selected) 2.dp else 1.dp,
                color = borderColor,
                shape = RoundedCornerShape(16.dp),
            )
            .clickable(onClick = item.onClick)
            .padding(8.dp),
    ) {
        // Miniature preview rendered strictly from the preset's ThemePaletteSpec
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(p.background)
                .border(1.dp, p.border, RoundedCornerShape(10.dp))
                .padding(6.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(20.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(p.heroFrom, p.heroVia, p.heroTo)
                        )
                    ),
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .clip(RoundedCornerShape(5.dp))
                        .background(p.surface)
                        .border(0.5.dp, p.border, RoundedCornerShape(5.dp))
                        .padding(horizontal = 5.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.65f)
                            .height(4.dp)
                            .clip(CircleShape)
                            .background(p.income),
                    )
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .clip(RoundedCornerShape(5.dp))
                        .background(p.surface)
                        .border(0.5.dp, p.border, RoundedCornerShape(5.dp))
                        .padding(horizontal = 5.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.5f)
                            .height(4.dp)
                            .clip(CircleShape)
                            .background(p.expense),
                    )
                }
            }
        }

        Spacer(Modifier.height(7.dp))

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                modifier = Modifier.weight(1f),
                text = item.label,
                style = UI.typo.c.style(
                    color = UI.colors.pureInverse,
                    fontWeight = FontWeight.Bold,
                ),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (item.selected) {
                Spacer(Modifier.width(4.dp))
                Box(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(UI.colors.primary.copy(alpha = 0.16f))
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    Text(
                        text = stringResource(R.string.theme_active),
                        color = UI.colors.primary,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

private fun lightPresetLabelRes(preset: LightThemePreset): Int = when (preset) {
    LightThemePreset.IVY_CLASSIC -> R.string.theme_light_ivy_classic
    LightThemePreset.WARM_PAPER -> R.string.theme_light_warm_paper
    LightThemePreset.MINT_FINANCE -> R.string.theme_light_mint_finance
    LightThemePreset.OCEAN_CRISP -> R.string.theme_light_ocean_crisp
}

private fun darkPresetLabelRes(preset: DarkThemePreset): Int = when (preset) {
    DarkThemePreset.SLATE_INDIGO -> R.string.theme_dark_slate_indigo
    DarkThemePreset.SOFT_GRAPHITE -> R.string.theme_dark_soft_graphite
    DarkThemePreset.MIDNIGHT_OCEAN -> R.string.theme_dark_midnight_ocean
    DarkThemePreset.IVY_OBSIDIAN -> R.string.theme_dark_ivy_obsidian
}
