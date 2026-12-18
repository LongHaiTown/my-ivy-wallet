package com.ivy.data.sync

import com.ivy.base.model.TransactionType
import com.ivy.data.db.entity.AccountEntity
import com.ivy.data.db.entity.BudgetEntity
import com.ivy.data.db.entity.LoanEntity
import com.ivy.data.db.entity.TransactionEntity
import com.ivy.data.model.LoanType
import io.kotest.matchers.shouldBe
import io.ktor.client.HttpClient
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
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

    @Test
    fun `encodeBatch emits uniform keys and explicit nulls for PostgREST`() {
        val baseJson = Json {
            ignoreUnknownKeys = true
            isLenient = true
        }
        val restClient = SupabaseRestClient(
            ktorClient = dagger.Lazy<HttpClient> { error("unused") },
            json = baseJson,
        )

        val categoriesJson = restClient.encodeBatch(
            rows = listOf(
                CategoryDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    name = "Ăn uống",
                    color = -16711936,
                    icon = null,
                    orderNum = 0.0,
                    updatedAt = now.toString(),
                    deletedAt = null,
                ),
                CategoryDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    name = "Mua sắm",
                    color = -65536,
                    icon = "food",
                    orderNum = 2.0,
                    updatedAt = now.toString(),
                    deletedAt = "2026-12-18T00:00:00Z",
                ),
            ),
            itemSerializer = CategoryDto.serializer(),
        )
        val categoryArray = Json.parseToJsonElement(categoriesJson).jsonArray
        val expectedCategoryKeys = setOf(
            "id",
            "user_id",
            "name",
            "color",
            "icon",
            "order_num",
            "updated_at",
            "deleted_at",
        )
        categoryArray.size shouldBe 2
        categoryArray[0].jsonObject.keys shouldBe expectedCategoryKeys
        categoryArray[1].jsonObject.keys shouldBe expectedCategoryKeys
        categoryArray[0].jsonObject["icon"] shouldBe JsonNull
        categoryArray[0].jsonObject["deleted_at"] shouldBe JsonNull

        val accountsJson = restClient.encodeBatch(
            rows = listOf(
                AccountDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    name = "Default",
                    color = -1,
                    updatedAt = now.toString(),
                ),
                AccountDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    name = "Custom",
                    currency = "USD",
                    color = -2,
                    icon = "bank",
                    orderNum = 1.5,
                    includeInBalance = false,
                    updatedAt = now.toString(),
                    deletedAt = "2026-12-18T00:00:00Z",
                ),
            ),
            itemSerializer = AccountDto.serializer(),
        )
        val accountArray = Json.parseToJsonElement(accountsJson).jsonArray
        accountArray[0].jsonObject.keys shouldBe accountArray[1].jsonObject.keys

        val budgetsJson = restClient.encodeBatch(
            rows = listOf(
                BudgetDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    name = "Default",
                    amount = 100.0,
                    updatedAt = now.toString(),
                ),
                BudgetDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    name = "Custom",
                    amount = 200.0,
                    categoryIds = listOf(UUID.randomUUID().toString()),
                    accountIds = listOf(UUID.randomUUID().toString()),
                    orderId = 3.0,
                    updatedAt = now.toString(),
                    deletedAt = "2026-12-18T00:00:00Z",
                ),
            ),
            itemSerializer = BudgetDto.serializer(),
        )
        val budgetArray = Json.parseToJsonElement(budgetsJson).jsonArray
        budgetArray[0].jsonObject.keys shouldBe budgetArray[1].jsonObject.keys

        val transactionsJson = restClient.encodeBatch(
            rows = listOf(
                TransactionDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    accountId = UUID.randomUUID().toString(),
                    type = TransactionType.EXPENSE.name,
                    amount = 10.0,
                    updatedAt = now.toString(),
                ),
                TransactionDto(
                    id = UUID.randomUUID().toString(),
                    userId = userId,
                    accountId = UUID.randomUUID().toString(),
                    type = TransactionType.TRANSFER.name,
                    amount = 20.0,
                    toAccountId = UUID.randomUUID().toString(),
                    toAmount = 20.0,
                    title = "Transfer",
                    description = "Note",
                    dateTime = now.toString(),
                    categoryId = UUID.randomUUID().toString(),
                    dueDate = now.toString(),
                    recurringRuleId = UUID.randomUUID().toString(),
                    paidForDateTime = now.toString(),
                    attachmentUrl = "https://example.com",
                    loanId = UUID.randomUUID().toString(),
                    loanRecordId = UUID.randomUUID().toString(),
                    updatedAt = now.toString(),
                    deletedAt = "2026-12-18T00:00:00Z",
                ),
            ),
            itemSerializer = TransactionDto.serializer(),
        )
        val txArray = Json.parseToJsonElement(transactionsJson).jsonArray
        txArray[0].jsonObject.keys shouldBe txArray[1].jsonObject.keys

        val tagAssocJson = restClient.encodeBatch(
            rows = listOf(
                TagAssociationDto(
                    userId = userId,
                    tagId = UUID.randomUUID().toString(),
                    associatedId = UUID.randomUUID().toString(),
                    updatedAt = now.toString(),
                ),
                TagAssociationDto(
                    userId = userId,
                    tagId = UUID.randomUUID().toString(),
                    associatedId = UUID.randomUUID().toString(),
                    updatedAt = now.toString(),
                    deletedAt = "2026-12-18T00:00:00Z",
                ),
            ),
            itemSerializer = TagAssociationDto.serializer(),
        )
        val tagAssocArray = Json.parseToJsonElement(tagAssocJson).jsonArray
        tagAssocArray[0].jsonObject.keys shouldBe tagAssocArray[1].jsonObject.keys
    }
}
