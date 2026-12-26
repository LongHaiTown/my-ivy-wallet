package com.ivy.home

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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ivy.base.model.TransactionType
import com.ivy.design.l0_system.LocalActiveThemePalette
import com.ivy.design.l0_system.UI
import com.ivy.design.l0_system.style
import com.ivy.legacy.utils.clickableNoIndication
import com.ivy.legacy.utils.format
import com.ivy.legacy.utils.rememberInteractionSource
import com.ivy.navigation.PieChartStatisticScreen
import com.ivy.navigation.navigation
import com.ivy.ui.R
import com.ivy.wallet.ui.theme.components.IvyIcon
import kotlin.math.abs
import kotlin.math.roundToInt

private const val HIDDEN_MASK = "••••••"

@Composable
internal fun ModernCashFlowHero(
    currency: String,
    balance: Double,
    totalNetWorth: Double,
    savingBalance: Double,
    monthlyIncome: Double,
    monthlyExpenses: Double,
    incomeDeltaPercent: Int?,
    expenseDeltaPercent: Int?,
    hideBalance: Boolean,
    hideIncome: Boolean,
    onBalanceClick: () -> Unit,
    onHiddenBalanceClick: () -> Unit,
    onHiddenIncomeClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalActiveThemePalette.current
    val heroFrom = palette?.heroFrom ?: UI.colors.primary
    val heroVia = palette?.heroVia ?: UI.colors.primary
    val heroTo = palette?.heroTo ?: UI.colors.primary1
    val cardSurface = palette?.surface ?: UI.colors.medium
    val cardBorder = palette?.border ?: UI.colors.gray.copy(alpha = 0.22f)
    val incomeColor = palette?.income ?: UI.colors.green
    val expenseColor = palette?.expense ?: UI.colors.red
    val nav = navigation()

    val safeExpenses = abs(monthlyExpenses)
    val netCashflow = monthlyIncome - safeExpenses
    val savingsRate = if (monthlyIncome > 0.0) {
        ((netCashflow / monthlyIncome) * 100.0).roundToInt()
    } else {
        0
    }
    val totalFlow = monthlyIncome + safeExpenses
    val incomeWeight = if (totalFlow > 0.0) (monthlyIncome / totalFlow).toFloat() else 0.5f
    val expenseWeight = 1f - incomeWeight

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // 1. Mobile Hero Balance Bento Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(
                    Brush.linearGradient(
                        colors = listOf(heroFrom, heroVia, heroTo)
                    )
                )
                .border(
                    width = 1.dp,
                    color = Color.White.copy(alpha = 0.2f),
                    shape = RoundedCornerShape(24.dp),
                )
                .clickableNoIndication(rememberInteractionSource()) {
                    if (hideBalance) onHiddenBalanceClick() else onBalanceClick()
                }
                .padding(18.dp)
                .testTag("home_balance"),
        ) {
            Text(
                text = stringResource(R.string.available_balance),
                style = UI.typo.c.style(
                    color = Color.White.copy(alpha = 0.85f),
                    fontWeight = FontWeight.Bold,
                ),
            )

            Spacer(Modifier.height(6.dp))

            Text(
                text = if (hideBalance) {
                    HIDDEN_MASK
                } else {
                    "${balance.format(currency)} $currency"
                },
                style = UI.typo.nH2.style(
                    color = Color.White,
                    fontWeight = FontWeight.ExtraBold,
                ),
                fontSize = 30.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )

            Spacer(Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                FrostedBalanceChip(
                    modifier = Modifier.weight(1f),
                    label = stringResource(R.string.total_net_worth),
                    value = if (hideBalance) {
                        HIDDEN_MASK
                    } else {
                        "${totalNetWorth.format(currency)} $currency"
                    },
                )
                FrostedBalanceChip(
                    modifier = Modifier.weight(1f),
                    label = stringResource(R.string.savings_reserves),
                    value = if (hideBalance) {
                        HIDDEN_MASK
                    } else {
                        "${savingBalance.format(currency)} $currency"
                    },
                )
            }
        }

        // 2. Cashflow Pulse Cards (Income & Expense + MoM Delta)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            CashflowPulseCard(
                modifier = Modifier
                    .weight(1f)
                    .testTag("home_card_income"),
                surfaceColor = cardSurface,
                borderColor = cardBorder,
                accentColor = incomeColor,
                iconRes = R.drawable.ic_income,
                label = stringResource(R.string.income),
                amountText = if (hideBalance || hideIncome) {
                    HIDDEN_MASK
                } else {
                    "+${monthlyIncome.format(currency)} $currency"
                },
                deltaPercent = if (hideBalance || hideIncome) null else incomeDeltaPercent,
                isGoodWhenPositive = true,
                onClick = {
                    if (hideIncome) {
                        onHiddenIncomeClick()
                    } else {
                        nav.navigateTo(PieChartStatisticScreen(type = TransactionType.INCOME))
                    }
                },
            )

            CashflowPulseCard(
                modifier = Modifier
                    .weight(1f)
                    .testTag("home_card_expense"),
                surfaceColor = cardSurface,
                borderColor = cardBorder,
                accentColor = expenseColor,
                iconRes = R.drawable.ic_expense,
                label = stringResource(R.string.expenses),
                amountText = if (hideBalance) {
                    HIDDEN_MASK
                } else {
                    "-${safeExpenses.format(currency)} $currency"
                },
                deltaPercent = if (hideBalance) null else expenseDeltaPercent,
                isGoodWhenPositive = false,
                onClick = {
                    nav.navigateTo(PieChartStatisticScreen(type = TransactionType.EXPENSE))
                },
            )
        }

        // 3. Cashflow Ratio Bar Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(18.dp))
                .background(cardSurface)
                .border(1.dp, cardBorder, RoundedCornerShape(18.dp))
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f),
                ) {
                    Text(
                        text = stringResource(R.string.net_cashflow),
                        style = UI.typo.c.style(
                            color = UI.colors.gray,
                            fontWeight = FontWeight.Bold,
                        ),
                    )
                    Spacer(Modifier.width(6.dp))
                    val netColor = if (netCashflow >= 0) incomeColor else expenseColor
                    Text(
                        text = if (hideBalance || hideIncome) {
                            HIDDEN_MASK
                        } else {
                            "${if (netCashflow >= 0) "+" else ""}${netCashflow.format(currency)} $currency"
                        },
                        style = UI.typo.nC.style(
                            color = if (hideBalance || hideIncome) UI.colors.gray else netColor,
                            fontWeight = FontWeight.ExtraBold,
                        ),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                val pillColor = if (savingsRate >= 0) incomeColor else expenseColor
                Box(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(pillColor.copy(alpha = 0.14f))
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                ) {
                    Text(
                        text = if (hideIncome) HIDDEN_MASK else "$savingsRate%",
                        color = if (hideIncome) UI.colors.gray else pillColor,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(CircleShape)
                    .background(UI.colors.gray.copy(alpha = 0.2f)),
            ) {
                if (!hideBalance && !hideIncome && totalFlow > 0.0) {
                    if (incomeWeight > 0f) {
                        Box(
                            modifier = Modifier
                                .weight(incomeWeight)
                                .fillMaxHeight()
                                .background(incomeColor),
                        )
                    }
                    if (expenseWeight > 0f) {
                        Box(
                            modifier = Modifier
                                .weight(expenseWeight)
                                .fillMaxHeight()
                                .background(expenseColor),
                        )
                    }
                }
            }

            if (!hideBalance && !hideIncome && totalFlow > 0.0) {
                val incPct = (incomeWeight * 100f).roundToInt()
                val expPct = 100 - incPct
                Text(
                    text = stringResource(R.string.cashflow_ratio, incPct, expPct),
                    style = UI.typo.c.style(
                        color = UI.colors.gray,
                        fontWeight = FontWeight.Medium,
                    ),
                )
            }
        }
    }
}

@Composable
private fun FrostedBalanceChip(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(Color.White.copy(alpha = 0.14f))
            .border(1.dp, Color.White.copy(alpha = 0.16f), RoundedCornerShape(14.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Text(
            text = label,
            fontSize = 10.sp,
            color = Color.White.copy(alpha = 0.78f),
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = value,
            style = UI.typo.nC.style(
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun CashflowPulseCard(
    surfaceColor: Color,
    borderColor: Color,
    accentColor: Color,
    iconRes: Int,
    label: String,
    amountText: String,
    deltaPercent: Int?,
    isGoodWhenPositive: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalActiveThemePalette.current
    val incomeColor = palette?.income ?: UI.colors.green
    val expenseColor = palette?.expense ?: UI.colors.red

    Column(
        modifier = modifier
            .clip(RoundedCornerShape(20.dp))
            .background(surfaceColor)
            .border(1.dp, borderColor, RoundedCornerShape(20.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = label,
                style = UI.typo.c.style(
                    color = UI.colors.gray,
                    fontWeight = FontWeight.Bold,
                ),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(accentColor.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center,
            ) {
                IvyIcon(
                    modifier = Modifier.size(16.dp),
                    icon = iconRes,
                    tint = accentColor,
                )
            }
        }

        Spacer(Modifier.height(10.dp))

        Text(
            text = amountText,
            style = UI.typo.nB2.style(
                color = accentColor,
                fontWeight = FontWeight.ExtraBold,
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )

        if (deltaPercent != null) {
            Spacer(Modifier.height(6.dp))
            val isGood = if (isGoodWhenPositive) deltaPercent >= 0 else deltaPercent <= 0
            val deltaColor = if (isGood) incomeColor else expenseColor
            val sign = if (deltaPercent >= 0) "+" else ""
            Text(
                text = stringResource(R.string.vs_prev_period, "$sign$deltaPercent%"),
                color = deltaColor,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
