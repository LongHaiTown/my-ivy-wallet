package com.ivy.data.sync

import arrow.core.Either
import com.ivy.base.TestDispatchersProvider
import com.ivy.data.DataObserver
import com.ivy.data.db.dao.sync.SyncDao
import com.ivy.data.db.entity.AccountEntity
import io.kotest.matchers.booleans.shouldBeTrue
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import io.kotest.matchers.shouldBe
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import io.mockk.slot
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.KSerializer
import org.junit.Before
import org.junit.Test
import java.time.Instant
import java.util.UUID

class SupabaseSyncEngineFirstSyncTest {

    private lateinit var authClient: SupabaseAuthClient
    private lateinit var restClient: SupabaseRestClient
    private lateinit var sessionStore: SyncSessionStore
    private lateinit var syncDao: SyncDao
    private lateinit var engine: SupabaseSyncEngine

    private val userId = "9573f004-544a-45f0-b839-f23b1525ce20"
    private val session = SyncSession(
        accessToken = "test-jwt",
        refreshToken = "test-refresh",
        expiresAtEpochSec = Instant.now().plusSeconds(3600).epochSecond,
        userId = userId,
        userEmail = "user@example.com",
    )

    @Before
    fun setup() {
        authClient = mockk()
        restClient = mockk()
        sessionStore = mockk(relaxed = true)
        syncDao = mockk(relaxed = true)

        coEvery { authClient.getValidSession() } returns Either.Right(session)
        coEvery { sessionStore.getLastSyncedAt() } returns Instant.EPOCH

        // Default empty pull responses for all tables
        coEvery {
            restClient.pullUpdated(any(), any(), any<KSerializer<Any>>(), any())
        } returns Either.Right(emptyList())

        // Default successful upsert responses
        coEvery {
            restClient.upsertBatch(any(), any<List<Any>>(), any<KSerializer<Any>>(), any(), any())
        } returns Either.Right(Unit)

        engine = SupabaseSyncEngine(
            authClient = authClient,
            restClient = restClient,
            sessionStore = sessionStore,
            syncDao = syncDao,
            dispatchers = TestDispatchersProvider,
            dataObserver = DataObserver(),
        )
    }

    @Test
    fun `first sync on fresh install pulls cloud data and cleans onboarding seeds without pushing`() = runTest {
        val seedAccId = UUID.randomUUID()
        val seedCatId1 = UUID.randomUUID()
        val seedCatId2 = UUID.randomUUID()
        val cloudAccId = UUID.randomUUID()
        val cloudCatId = UUID.randomUUID()

        coEvery { syncDao.countActiveTransactions() } returns 0
        coEvery { syncDao.countActiveLoans() } returns 0
        coEvery { syncDao.countActivePlannedPaymentRules() } returns 0
        coEvery { syncDao.countActiveBudgets() } returns 0
        coEvery { syncDao.findAllAccountIds() } returns listOf(seedAccId)
        coEvery { syncDao.findAllCategoryIds() } returns listOf(seedCatId1, seedCatId2)
        coEvery { syncDao.findAccountById(any()) } returns null
        coEvery { syncDao.findCategoryById(any()) } returns null

        coEvery {
            restClient.pullUpdated("accounts", null, AccountDto.serializer(), session.accessToken)
        } returns Either.Right(
            listOf(
                AccountDto(
                    id = cloudAccId.toString(),
                    userId = userId,
                    name = "Cloud Cash",
                    currency = "VND",
                    color = -1,
                    updatedAt = "2026-12-18T04:12:09Z",
                )
            )
        )
        coEvery {
            restClient.pullUpdated("categories", null, CategoryDto.serializer(), session.accessToken)
        } returns Either.Right(
            listOf(
                CategoryDto(
                    id = cloudCatId.toString(),
                    userId = userId,
                    name = "Cloud Food",
                    color = -1,
                    updatedAt = "2026-12-18T04:12:09Z",
                )
            )
        )

        val deletedAccountsSlot = slot<List<UUID>>()
        val deletedCategoriesSlot = slot<List<UUID>>()
        coEvery { syncDao.hardDeleteAccountsByIds(capture(deletedAccountsSlot)) } returns Unit
        coEvery { syncDao.hardDeleteCategoriesByIds(capture(deletedCategoriesSlot)) } returns Unit

        val result = engine.syncNow()

        result.isRight().shouldBeTrue()
        val report = (result as Either.Right).value
        report.pushedCount shouldBe 0
        report.pulledCount shouldBe 2

        deletedAccountsSlot.captured shouldContainExactlyInAnyOrder listOf(seedAccId)
        deletedCategoriesSlot.captured shouldContainExactlyInAnyOrder listOf(seedCatId1, seedCatId2)

        coVerify(exactly = 0) {
            restClient.upsertBatch(any(), any<List<Any>>(), any<KSerializer<Any>>(), any(), any())
        }
        coVerify(exactly = 1) { sessionStore.saveLastSyncedAt(any()) }
    }

    @Test
    fun `first sync on fresh install pushes local seeds when cloud is empty`() = runTest {
        val seedAcc = AccountEntity(
            id = UUID.randomUUID(),
            name = "Tiền mặt",
            currency = "VND",
            color = -1,
            updatedAt = Instant.now(),
        )

        coEvery { syncDao.countActiveTransactions() } returns 0
        coEvery { syncDao.countActiveLoans() } returns 0
        coEvery { syncDao.countActivePlannedPaymentRules() } returns 0
        coEvery { syncDao.countActiveBudgets() } returns 0
        coEvery { syncDao.findAllAccountIds() } returns listOf(seedAcc.id)
        coEvery { syncDao.findAllCategoryIds() } returns emptyList()
        coEvery { syncDao.findUpdatedAccounts(Instant.EPOCH) } returns listOf(seedAcc)

        val result = engine.syncNow()

        result.isRight().shouldBeTrue()
        val report = (result as Either.Right).value
        report.pushedCount shouldBe 1

        coVerify(exactly = 1) {
            restClient.upsertBatch("accounts", any(), AccountDto.serializer(), session.accessToken, any())
        }
        coVerify(exactly = 0) { syncDao.hardDeleteAccountsByIds(any()) }
        coVerify(exactly = 0) { syncDao.hardDeleteCategoriesByIds(any()) }
    }

    @Test
    fun `first sync on device with existing transactions pushes normally without deleting seeds`() = runTest {
        val localAcc = AccountEntity(
            id = UUID.randomUUID(),
            name = "Existing Wallet",
            currency = "VND",
            color = -1,
            updatedAt = Instant.now(),
        )

        coEvery { syncDao.countActiveTransactions() } returns 5
        coEvery { syncDao.findUpdatedAccounts(Instant.EPOCH) } returns listOf(localAcc)
        coEvery { syncDao.findAllAccountIds() } returns listOf(localAcc.id)

        val result = engine.syncNow()

        result.isRight().shouldBeTrue()
        val report = (result as Either.Right).value
        report.pushedCount shouldBe 1

        coVerify(exactly = 1) {
            restClient.upsertBatch("accounts", any(), AccountDto.serializer(), session.accessToken, any())
        }
        coVerify(exactly = 0) { syncDao.hardDeleteAccountsByIds(any()) }
        coVerify(exactly = 0) { syncDao.hardDeleteCategoriesByIds(any()) }
    }

    @Test
    fun `pullFullFromCloud on fresh install cleans onboarding seeds so next sync does not push duplicates`() = runTest {
        val seedAccId = UUID.randomUUID()
        val seedCatId = UUID.randomUUID()
        val cloudAccId = UUID.randomUUID()
        val cloudCatId = UUID.randomUUID()

        coEvery { syncDao.countActiveTransactions() } returns 0
        coEvery { syncDao.countActiveLoans() } returns 0
        coEvery { syncDao.countActivePlannedPaymentRules() } returns 0
        coEvery { syncDao.countActiveBudgets() } returns 0
        coEvery { syncDao.findAllAccountIds() } returns listOf(seedAccId)
        coEvery { syncDao.findAllCategoryIds() } returns listOf(seedCatId)
        coEvery { syncDao.findAccountById(any()) } returns null
        coEvery { syncDao.findCategoryById(any()) } returns null

        coEvery {
            restClient.pullUpdated("accounts", null, AccountDto.serializer(), session.accessToken)
        } returns Either.Right(
            listOf(
                AccountDto(
                    id = cloudAccId.toString(),
                    userId = userId,
                    name = "Cloud Cash",
                    currency = "VND",
                    color = -1,
                    updatedAt = "2026-12-18T04:12:09Z",
                )
            )
        )
        coEvery {
            restClient.pullUpdated("categories", null, CategoryDto.serializer(), session.accessToken)
        } returns Either.Right(
            listOf(
                CategoryDto(
                    id = cloudCatId.toString(),
                    userId = userId,
                    name = "Cloud Food",
                    color = -1,
                    updatedAt = "2026-12-18T04:12:09Z",
                )
            )
        )

        val deletedAccountsSlot = slot<List<UUID>>()
        val deletedCategoriesSlot = slot<List<UUID>>()
        coEvery { syncDao.hardDeleteAccountsByIds(capture(deletedAccountsSlot)) } returns Unit
        coEvery { syncDao.hardDeleteCategoriesByIds(capture(deletedCategoriesSlot)) } returns Unit

        val result = engine.pullFullFromCloud()

        result.isRight().shouldBeTrue()
        val report = (result as Either.Right).value
        report.pushedCount shouldBe 0
        report.pulledCount shouldBe 2

        deletedAccountsSlot.captured shouldContainExactlyInAnyOrder listOf(seedAccId)
        deletedCategoriesSlot.captured shouldContainExactlyInAnyOrder listOf(seedCatId)
        coVerify(exactly = 0) {
            restClient.upsertBatch(any(), any<List<Any>>(), any<KSerializer<Any>>(), any(), any())
        }
    }
}
