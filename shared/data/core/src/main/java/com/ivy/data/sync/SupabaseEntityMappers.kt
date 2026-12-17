package com.ivy.data.sync

import com.ivy.base.model.LoanRecordType
import com.ivy.base.model.TransactionType
import com.ivy.data.db.entity.AccountEntity
import com.ivy.data.db.entity.BudgetEntity
import com.ivy.data.db.entity.CategoryEntity
import com.ivy.data.db.entity.ExchangeRateEntity
import com.ivy.data.db.entity.LoanEntity
import com.ivy.data.db.entity.LoanRecordEntity
import com.ivy.data.db.entity.PlannedPaymentRuleEntity
import com.ivy.data.db.entity.TagAssociationEntity
import com.ivy.data.db.entity.TagEntity
import com.ivy.data.db.entity.TransactionEntity
import com.ivy.data.model.IntervalType
import com.ivy.data.model.LoanType
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.util.UUID

internal fun parsePgTimestamp(iso: String): Instant =
    OffsetDateTime.parse(iso).toInstant()

internal fun parsePgTimestampOrNull(iso: String?): Instant? =
    iso?.takeIf { it.isNotBlank() }?.let(::parsePgTimestamp)

internal fun effectiveUpdatedAt(updatedAt: Instant, fallbackNow: Instant): Instant =
    if (updatedAt == Instant.EPOCH) fallbackNow else updatedAt

internal fun parseSerializedUuidList(serialized: String?): List<String> =
    serialized
        ?.split(",")
        ?.map { it.trim() }
        ?.filter { it.isNotEmpty() }
        ?: emptyList()

internal fun serializeUuidList(ids: List<String>): String? =
    ids.map { it.trim() }.filter { it.isNotEmpty() }.takeIf { it.isNotEmpty() }?.joinToString(",")

// --- Account ---
fun AccountEntity.toDto(userId: String, now: Instant): AccountDto = AccountDto(
    id = id.toString(),
    userId = userId,
    name = name,
    currency = currency,
    color = color,
    icon = icon,
    orderNum = orderNum,
    includeInBalance = includeInBalance,
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun AccountDto.toEntity(): AccountEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return AccountEntity(
        id = UUID.fromString(id),
        name = name,
        currency = currency,
        color = color,
        icon = icon,
        orderNum = orderNum,
        includeInBalance = includeInBalance,
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- Category ---
fun CategoryEntity.toDto(userId: String, now: Instant): CategoryDto = CategoryDto(
    id = id.toString(),
    userId = userId,
    name = name,
    color = color,
    icon = icon,
    orderNum = orderNum,
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun CategoryDto.toEntity(): CategoryEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return CategoryEntity(
        id = UUID.fromString(id),
        name = name,
        color = color,
        icon = icon,
        orderNum = orderNum,
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- Tag ---
fun TagEntity.toDto(userId: String, now: Instant): TagDto = TagDto(
    id = id.toString(),
    userId = userId,
    name = name,
    description = description,
    color = color,
    icon = icon,
    orderNum = orderNum,
    creationTime = dateTime.toString(),
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun TagDto.toEntity(): TagEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    val updated = parsePgTimestamp(updatedAt)
    return TagEntity(
        id = UUID.fromString(id),
        name = name,
        description = description,
        color = color,
        icon = icon,
        orderNum = orderNum,
        dateTime = parsePgTimestamp(creationTime),
        isDeleted = deleted != null,
        lastSyncedTime = updated,
        updatedAt = updated,
        deletedAt = deleted,
    )
}

// --- ExchangeRate ---
fun ExchangeRateEntity.toDto(userId: String, now: Instant): ExchangeRateDto = ExchangeRateDto(
    userId = userId,
    baseCurrency = baseCurrency,
    currency = currency,
    rate = rate,
    manualOverride = manualOverride,
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun ExchangeRateDto.toEntity(): ExchangeRateEntity = ExchangeRateEntity(
    baseCurrency = baseCurrency,
    currency = currency,
    rate = rate,
    manualOverride = manualOverride,
    updatedAt = parsePgTimestamp(updatedAt),
    deletedAt = parsePgTimestampOrNull(deletedAt),
)

// --- PlannedPaymentRule ---
fun PlannedPaymentRuleEntity.toDto(userId: String, now: Instant): PlannedPaymentRuleDto =
    PlannedPaymentRuleDto(
        id = id.toString(),
        userId = userId,
        startDate = startDate?.toString(),
        intervalN = intervalN,
        intervalType = intervalType?.name,
        oneTime = oneTime,
        type = type.name,
        accountId = accountId.toString(),
        amount = amount,
        categoryId = categoryId?.toString(),
        title = title,
        description = description,
        updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
        deletedAt = deletedAt?.toString(),
    )

fun PlannedPaymentRuleDto.toEntity(): PlannedPaymentRuleEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return PlannedPaymentRuleEntity(
        id = UUID.fromString(id),
        startDate = parsePgTimestampOrNull(startDate),
        intervalN = intervalN,
        intervalType = intervalType?.let(IntervalType::valueOf),
        oneTime = oneTime,
        type = TransactionType.valueOf(type),
        accountId = UUID.fromString(accountId),
        amount = amount,
        categoryId = categoryId?.let(UUID::fromString),
        title = title,
        description = description,
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- Loan (normalizes LocalDateTime <-> UTC Instant) ---
fun LoanEntity.toDto(
    userId: String,
    now: Instant,
    zoneId: ZoneId = ZoneId.systemDefault(),
): LoanDto = LoanDto(
    id = id.toString(),
    userId = userId,
    name = name,
    amount = amount,
    type = type.name,
    color = color,
    icon = icon,
    orderNum = orderNum,
    accountId = accountId?.toString(),
    note = note,
    dateTime = dateTime?.atZone(zoneId)?.toInstant()?.toString(),
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun LoanDto.toEntity(zoneId: ZoneId = ZoneId.systemDefault()): LoanEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return LoanEntity(
        id = UUID.fromString(id),
        name = name,
        amount = amount,
        type = LoanType.valueOf(type),
        color = color,
        icon = icon,
        orderNum = orderNum,
        accountId = accountId?.let(UUID::fromString),
        note = note,
        dateTime = parsePgTimestampOrNull(dateTime)?.atZone(zoneId)?.toLocalDateTime(),
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- LoanRecord ---
fun LoanRecordEntity.toDto(userId: String, now: Instant): LoanRecordDto = LoanRecordDto(
    id = id.toString(),
    userId = userId,
    loanId = loanId.toString(),
    amount = amount,
    note = note,
    dateTime = dateTime.toString(),
    interest = interest,
    accountId = accountId?.toString(),
    convertedAmount = convertedAmount,
    loanRecordType = loanRecordType.name,
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun LoanRecordDto.toEntity(): LoanRecordEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return LoanRecordEntity(
        id = UUID.fromString(id),
        loanId = UUID.fromString(loanId),
        amount = amount,
        note = note,
        dateTime = parsePgTimestamp(dateTime),
        interest = interest,
        accountId = accountId?.let(UUID::fromString),
        convertedAmount = convertedAmount,
        loanRecordType = LoanRecordType.valueOf(loanRecordType),
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- Budget (maps comma-separated UUIDs <-> UUID[]) ---
fun BudgetEntity.toDto(userId: String, now: Instant): BudgetDto = BudgetDto(
    id = id.toString(),
    userId = userId,
    name = name,
    amount = amount,
    categoryIds = parseSerializedUuidList(categoryIdsSerialized),
    accountIds = parseSerializedUuidList(accountIdsSerialized),
    orderId = orderId,
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun BudgetDto.toEntity(): BudgetEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return BudgetEntity(
        id = UUID.fromString(id),
        name = name,
        amount = amount,
        categoryIdsSerialized = serializeUuidList(categoryIds),
        accountIdsSerialized = serializeUuidList(accountIds),
        orderId = orderId,
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- Transaction ---
fun TransactionEntity.toDto(userId: String, now: Instant): TransactionDto = TransactionDto(
    id = id.toString(),
    userId = userId,
    accountId = accountId.toString(),
    type = type.name,
    amount = amount,
    toAccountId = toAccountId?.toString(),
    toAmount = toAmount,
    title = title,
    description = description,
    dateTime = dateTime?.toString(),
    categoryId = categoryId?.toString(),
    dueDate = dueDate?.toString(),
    recurringRuleId = recurringRuleId?.toString(),
    paidForDateTime = paidForDateTime?.toString(),
    attachmentUrl = attachmentUrl,
    loanId = loanId?.toString(),
    loanRecordId = loanRecordId?.toString(),
    updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
    deletedAt = deletedAt?.toString(),
)

fun TransactionDto.toEntity(): TransactionEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    return TransactionEntity(
        id = UUID.fromString(id),
        accountId = UUID.fromString(accountId),
        type = TransactionType.valueOf(type),
        amount = amount,
        toAccountId = toAccountId?.let(UUID::fromString),
        toAmount = toAmount,
        title = title,
        description = description,
        dateTime = parsePgTimestampOrNull(dateTime),
        categoryId = categoryId?.let(UUID::fromString),
        dueDate = parsePgTimestampOrNull(dueDate),
        recurringRuleId = recurringRuleId?.let(UUID::fromString),
        paidForDateTime = parsePgTimestampOrNull(paidForDateTime),
        attachmentUrl = attachmentUrl,
        loanId = loanId?.let(UUID::fromString),
        loanRecordId = loanRecordId?.let(UUID::fromString),
        isSynced = true,
        isDeleted = deleted != null,
        updatedAt = parsePgTimestamp(updatedAt),
        deletedAt = deleted,
    )
}

// --- TagAssociation ---
fun TagAssociationEntity.toDto(userId: String, now: Instant): TagAssociationDto =
    TagAssociationDto(
        userId = userId,
        tagId = tagId.toString(),
        associatedId = associatedId.toString(),
        updatedAt = effectiveUpdatedAt(updatedAt, now).toString(),
        deletedAt = deletedAt?.toString(),
    )

fun TagAssociationDto.toEntity(): TagAssociationEntity {
    val deleted = parsePgTimestampOrNull(deletedAt)
    val updated = parsePgTimestamp(updatedAt)
    return TagAssociationEntity(
        tagId = UUID.fromString(tagId),
        associatedId = UUID.fromString(associatedId),
        lastSyncedTime = updated,
        isDeleted = deleted != null,
        updatedAt = updated,
        deletedAt = deleted,
    )
}
