package com.ivy.data.sync

import com.ivy.base.model.TransactionType
import com.ivy.data.db.entity.AccountEntity
import com.ivy.data.db.entity.BudgetEntity
import com.ivy.data.db.entity.LoanEntity
import com.ivy.data.db.entity.TransactionEntity
import com.ivy.data.model.LoanType
import io.kotest.matchers.shouldBe
import org.junit.Test
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneOffset
import java.util.UUID

class SupabaseEntityMappersTest {

    private val userId = "9573f004-544a-45f0-b839-f23b1525ce20"
    private val now = Instant.parse("2026-12-16T05:00:00Z")

    @Test
    fun `maps BudgetEntity UUID list to UUID array and back`() {
        val c1 = UUID.randomUUID().toString()
        val c2 = UUID.randomUUID().toString()
        val entity = BudgetEntity(
            id = UUID.randomUUID(),
            name = "NEC",
            amount = 3_000_000.0,
            categoryIdsSerialized = "$c1,$c2",
            accountIdsSerialized = "",
            orderId = 0.0,
            updatedAt = Instant.EPOCH,
            deletedAt = null,
        )

        val dto = entity.toDto(userId, now)
        dto.categoryIds shouldBe listOf(c1, c2)
        dto.accountIds shouldBe emptyList()
        dto.updatedAt shouldBe now.toString()

        val roundTrip = dto.toEntity()
        roundTrip.categoryIdsSerialized shouldBe "$c1,$c2"
        roundTrip.accountIdsSerialized shouldBe null
        roundTrip.updatedAt shouldBe now
        roundTrip.isDeleted shouldBe false
    }

    @Test
    fun `maps LoanEntity LocalDateTime to UTC ISO and back`() {
        val ldt = LocalDateTime.of(2026, 11, 18, 10, 30, 0)
        val entity = LoanEntity(
            id = UUID.randomUUID(),
            name = "Test Loan",
            amount = 1_000_000.0,
            type = LoanType.LEND,
            dateTime = ldt,
            updatedAt = now,
        )

        val dto = entity.toDto(userId, now, ZoneOffset.UTC)
        dto.dateTime shouldBe "2026-11-18T10:30:00Z"

        val roundTrip = dto.toEntity(ZoneOffset.UTC)
        roundTrip.dateTime shouldBe ldt
    }

    @Test
    fun `maps soft-deleted TransactionDto to isDeleted true`() {
        val accId = UUID.randomUUID()
        val txId = UUID.randomUUID()
        val deletedAt = "2026-12-16T04:00:00+00:00"
        val dto = TransactionDto(
            id = txId.toString(),
            userId = userId,
            accountId = accId.toString(),
            type = TransactionType.EXPENSE.name,
            amount = 50_000.0,
            title = "Coffee",
            dateTime = "2026-12-16T03:00:00+00:00",
            updatedAt = "2026-12-16T04:00:00+00:00",
            deletedAt = deletedAt,
        )

        val entity: TransactionEntity = dto.toEntity()
        entity.id shouldBe txId
        entity.isDeleted shouldBe true
        entity.deletedAt shouldBe Instant.parse("2026-12-16T04:00:00Z")
        entity.updatedAt shouldBe Instant.parse("2026-12-16T04:00:00Z")
    }

    @Test
    fun `maps AccountEntity with EPOCH updatedAt using fallback now`() {
        val acc = AccountEntity(
            id = UUID.randomUUID(),
            name = "Tiền mặt",
            currency = "VND",
            color = -15414114,
            updatedAt = Instant.EPOCH,
        )

        val dto = acc.toDto(userId, now)
        dto.updatedAt shouldBe now.toString()
        dto.toEntity().name shouldBe "Tiền mặt"
    }
}
