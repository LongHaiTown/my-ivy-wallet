package com.ivy.data.sync

import arrow.core.Either
import arrow.core.raise.either
import com.ivy.base.model.TransactionType
import com.ivy.base.threading.DispatchersProvider
import com.ivy.data.DataObserver
import com.ivy.data.DataWriteEvent
import com.ivy.data.db.dao.sync.SyncDao
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import timber.log.Timber
import java.time.Instant
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

data class SyncReport(
    val pushedCount: Int,
    val pulledCount: Int,
    val syncedAt: Instant,
)

@Singleton
class SupabaseSyncEngine @Inject constructor(
    private val authClient: SupabaseAuthClient,
    private val restClient: SupabaseRestClient,
    private val sessionStore: SyncSessionStore,
    private val syncDao: SyncDao,
    private val dispatchers: DispatchersProvider,
    private val dataObserver: DataObserver,
) {
    private val syncMutex = Mutex()

    private data class PullResult(
        val savedCount: Int,
        val remoteAccountIds: Set<UUID>,
        val remoteCategoryIds: Set<UUID>,
    ) {
        val hasCloudData: Boolean
            get() = savedCount > 0 || remoteAccountIds.isNotEmpty() || remoteCategoryIds.isNotEmpty()
    }

    suspend fun syncNow(): Either<String, SyncReport> = withContext(dispatchers.io) {
        syncMutex.withLock {
            either {
                val session = authClient.getValidSession().bind()
                val lastSyncedAt = sessionStore.getLastSyncedAt()
                val syncStart = Instant.now()

                // First Sync guard: on a freshly installed device with only onboarding seed
                // accounts/categories (no transactions/loans/rules/budgets), pull from Cloud first.
                // If Cloud already has data, remove the un-synced local onboarding placeholders
                // instead of pushing them up as duplicates.
                if (lastSyncedAt <= Instant.EPOCH && isFreshOnboardingDevice()) {
                    val pullResult = pullFullAndCleanFreshSeeds(
                        accessToken = session.accessToken,
                        cleanSeedsIfCloudHasData = true,
                    ).bind()

                    if (pullResult.hasCloudData) {
                        val completedAt = Instant.now()
                        sessionStore.saveLastSyncedAt(completedAt)
                        dataObserver.post(DataWriteEvent.AllDataChange)
                        return@either SyncReport(
                            pushedCount = 0,
                            pulledCount = pullResult.savedCount,
                            syncedAt = completedAt,
                        )
                    }
                }

                val pushed = pushAllTables(
                    userId = session.userId,
                    accessToken = session.accessToken,
                    since = lastSyncedAt,
                    now = syncStart,
                ).bind()

                val pulled = pullAllTables(
                    accessToken = session.accessToken,
                    since = lastSyncedAt.takeIf { it > Instant.EPOCH },
                ).bind().savedCount

                val completedAt = Instant.now()
                sessionStore.saveLastSyncedAt(completedAt)
                if (pulled > 0) {
                    dataObserver.post(DataWriteEvent.AllDataChange)
                }
                SyncReport(
                    pushedCount = pushed,
                    pulledCount = pulled,
                    syncedAt = completedAt,
                )
            }
        }
    }

    private suspend fun isFreshOnboardingDevice(): Boolean =
        syncDao.countActiveTransactions() == 0 &&
            syncDao.countActiveLoans() == 0 &&
            syncDao.countActivePlannedPaymentRules() == 0 &&
            syncDao.countActiveBudgets() == 0

    suspend fun pullFullFromCloud(): Either<String, SyncReport> = withContext(dispatchers.io) {
        syncMutex.withLock {
            either {
                val session = authClient.getValidSession().bind()
                val shouldCleanFreshSeeds = isFreshOnboardingDevice()
                val pullResult = pullFullAndCleanFreshSeeds(
                    accessToken = session.accessToken,
                    cleanSeedsIfCloudHasData = shouldCleanFreshSeeds,
                ).bind()

                val completedAt = Instant.now()
                sessionStore.saveLastSyncedAt(completedAt)
                if (pullResult.hasCloudData) {
                    dataObserver.post(DataWriteEvent.AllDataChange)
                }
                SyncReport(
                    pushedCount = 0,
                    pulledCount = pullResult.savedCount,
                    syncedAt = completedAt,
                )
            }
        }
    }

    private suspend fun pullFullAndCleanFreshSeeds(
        accessToken: String,
        cleanSeedsIfCloudHasData: Boolean,
    ): Either<String, PullResult> = either {
        val localAccountIdsBeforePull = if (cleanSeedsIfCloudHasData) {
            syncDao.findAllAccountIds().toSet()
        } else {
            emptySet()
        }
        val localCategoryIdsBeforePull = if (cleanSeedsIfCloudHasData) {
            syncDao.findAllCategoryIds().toSet()
        } else {
            emptySet()
        }

        val pullResult = pullAllTables(
            accessToken = accessToken,
            since = null,
        ).bind()

        if (cleanSeedsIfCloudHasData && pullResult.hasCloudData) {
            val staleLocalAccounts = (localAccountIdsBeforePull - pullResult.remoteAccountIds).toList()
            val staleLocalCategories = (localCategoryIdsBeforePull - pullResult.remoteCategoryIds).toList()
            if (staleLocalAccounts.isNotEmpty()) {
                syncDao.hardDeleteAccountsByIds(staleLocalAccounts)
            }
            if (staleLocalCategories.isNotEmpty()) {
                syncDao.hardDeleteCategoriesByIds(staleLocalCategories)
            }
            Timber.i(
                "SupabaseSyncEngine: pulled ${pullResult.savedCount} rows and " +
                    "cleaned ${staleLocalAccounts.size} seed accounts, ${staleLocalCategories.size} seed categories"
            )
        }

        pullResult
    }

    private suspend fun pushAllTables(
        userId: String,
        accessToken: String,
        since: Instant,
        now: Instant,
    ): Either<String, Int> = either {
        var total = 0

        // Tier 1: Independent tables
        val accounts = syncDao.findUpdatedAccounts(since)
        if (accounts.isNotEmpty()) {
            restClient.upsertBatch(
                table = "accounts",
                rows = accounts.map { it.toDto(userId, now) },
                itemSerializer = AccountDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertAccounts(accounts.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += accounts.size
        }

        val categories = syncDao.findUpdatedCategories(since)
        if (categories.isNotEmpty()) {
            restClient.upsertBatch(
                table = "categories",
                rows = categories.map { it.toDto(userId, now) },
                itemSerializer = CategoryDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertCategories(categories.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += categories.size
        }

        val tags = syncDao.findUpdatedTags(since)
        if (tags.isNotEmpty()) {
            restClient.upsertBatch(
                table = "tags",
                rows = tags.map { it.toDto(userId, now) },
                itemSerializer = TagDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertTags(tags.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += tags.size
        }

        val rates = syncDao.findUpdatedExchangeRates(since)
        if (rates.isNotEmpty()) {
            restClient.upsertBatch(
                table = "exchange_rates",
                rows = rates.map { it.toDto(userId, now) },
                itemSerializer = ExchangeRateDto.serializer(),
                accessToken = accessToken,
                onConflict = "user_id,base_currency,currency",
            ).bind()
            syncDao.upsertExchangeRates(rates.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += rates.size
        }

        val validAccountIds = syncDao.findAllAccountIds().toHashSet()
        val validCategoryIds = syncDao.findAllCategoryIds().toHashSet()
        val validTagIds = syncDao.findAllTagIds().toHashSet()

        // Tier 2: Depend on Tier 1
        val rawRules = syncDao.findUpdatedPlannedPaymentRules(since)
        val rules = rawRules
            .filter { it.accountId in validAccountIds }
            .map { rule ->
                rule.copy(categoryId = rule.categoryId?.takeIf { it in validCategoryIds })
            }
        if (rules.isNotEmpty()) {
            restClient.upsertBatch(
                table = "planned_payment_rules",
                rows = rules.map { it.toDto(userId, now) },
                itemSerializer = PlannedPaymentRuleDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertPlannedPaymentRules(rules.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += rules.size
        }

        val rawLoans = syncDao.findUpdatedLoans(since)
        val loans = rawLoans.map { loan ->
            loan.copy(accountId = loan.accountId?.takeIf { it in validAccountIds })
        }
        if (loans.isNotEmpty()) {
            restClient.upsertBatch(
                table = "loans",
                rows = loans.map { it.toDto(userId, now) },
                itemSerializer = LoanDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertLoans(loans.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += loans.size
        }

        val rawBudgets = syncDao.findUpdatedBudgets(since)
        val budgets = rawBudgets.map { budget ->
            budget.copy(
                categoryIdsSerialized = filterSerializedIds(budget.categoryIdsSerialized, validCategoryIds),
                accountIdsSerialized = filterSerializedIds(budget.accountIdsSerialized, validAccountIds),
            )
        }
        if (budgets.isNotEmpty()) {
            restClient.upsertBatch(
                table = "budgets",
                rows = budgets.map { it.toDto(userId, now) },
                itemSerializer = BudgetDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertBudgets(budgets.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += budgets.size
        }

        val validRuleIds = syncDao.findAllPlannedPaymentRuleIds().toHashSet()
        val validLoanIds = syncDao.findAllLoanIds().toHashSet()

        // Tier 3: Depends on Tier 2
        val rawLoanRecords = syncDao.findUpdatedLoanRecords(since)
        val loanRecords = rawLoanRecords
            .filter { it.loanId in validLoanIds }
            .map { lr ->
                lr.copy(accountId = lr.accountId?.takeIf { it in validAccountIds })
            }
        if (loanRecords.isNotEmpty()) {
            restClient.upsertBatch(
                table = "loan_records",
                rows = loanRecords.map { it.toDto(userId, now) },
                itemSerializer = LoanRecordDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertLoanRecords(loanRecords.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += loanRecords.size
        }

        val validLoanRecordIds = syncDao.findAllLoanRecordIds().toHashSet()

        // Tier 4: Transactions & Tag Associations
        val rawTransactions = syncDao.findUpdatedTransactions(since)
        val skippedTxIds = hashSetOf<UUID>()
        val transactions = rawTransactions.mapNotNull { tx ->
            val accountOk = tx.accountId in validAccountIds
            val amountOk = tx.amount > 0.0
            val transferOk = tx.type != TransactionType.TRANSFER || (
                tx.toAccountId != null &&
                    tx.toAccountId != tx.accountId &&
                    tx.toAccountId in validAccountIds
                )
            if (!accountOk || !amountOk || !transferOk) {
                skippedTxIds.add(tx.id)
                null
            } else {
                tx.copy(
                    toAccountId = tx.toAccountId?.takeIf { it in validAccountIds },
                    categoryId = tx.categoryId?.takeIf { it in validCategoryIds },
                    recurringRuleId = tx.recurringRuleId?.takeIf { it in validRuleIds },
                    loanId = tx.loanId?.takeIf { it in validLoanIds },
                    loanRecordId = tx.loanRecordId?.takeIf { it in validLoanRecordIds },
                )
            }
        }
        if (skippedTxIds.isNotEmpty()) {
            Timber.w("SupabaseSyncEngine: skipped ${skippedTxIds.size} invalid/orphan transactions before push")
        }
        if (transactions.isNotEmpty()) {
            restClient.upsertBatch(
                table = "transactions",
                rows = transactions.map { it.toDto(userId, now) },
                itemSerializer = TransactionDto.serializer(),
                accessToken = accessToken,
            ).bind()
            syncDao.upsertTransactions(transactions.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += transactions.size
        }

        val validTxIds = syncDao.findAllTransactionIds().toHashSet()
        val rawTagAssoc = syncDao.findUpdatedTagAssociations(since)
        val tagAssoc = rawTagAssoc.filter { ta ->
            ta.tagId in validTagIds &&
                ta.associatedId in validTxIds &&
                ta.associatedId !in skippedTxIds
        }
        if (tagAssoc.isNotEmpty()) {
            restClient.upsertBatch(
                table = "tags_association",
                rows = tagAssoc.map { it.toDto(userId, now) },
                itemSerializer = TagAssociationDto.serializer(),
                accessToken = accessToken,
                onConflict = "user_id,tag_id,associated_id",
            ).bind()
            syncDao.upsertTagAssociations(tagAssoc.map { it.copy(updatedAt = effectiveUpdatedAt(it.updatedAt, now)) })
            total += tagAssoc.size
        }

        total
    }

    private fun filterSerializedIds(serialized: String?, validIds: Set<UUID>): String? =
        parseSerializedUuidList(serialized)
            .filter { idStr -> runCatching { UUID.fromString(idStr) }.getOrNull() in validIds }
            .let(::serializeUuidList)

    private suspend fun pullAllTables(
        accessToken: String,
        since: Instant?,
    ): Either<String, PullResult> = either {
        var total = 0

        // Tier 1
        val remoteAccounts = restClient.pullUpdated("accounts", since, AccountDto.serializer(), accessToken).bind()
        val remoteAccountEntities = remoteAccounts.map { it.toEntity() }
        val accountsToSave = remoteAccountEntities.filter { remote ->
            val local = syncDao.findAccountById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (accountsToSave.isNotEmpty()) {
            syncDao.upsertAccounts(accountsToSave)
            total += accountsToSave.size
        }

        val remoteCategories = restClient.pullUpdated("categories", since, CategoryDto.serializer(), accessToken).bind()
        val remoteCategoryEntities = remoteCategories.map { it.toEntity() }
        val categoriesToSave = remoteCategoryEntities.filter { remote ->
            val local = syncDao.findCategoryById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (categoriesToSave.isNotEmpty()) {
            syncDao.upsertCategories(categoriesToSave)
            total += categoriesToSave.size
        }

        val remoteTags = restClient.pullUpdated("tags", since, TagDto.serializer(), accessToken).bind()
        val tagsToSave = remoteTags.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findTagById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (tagsToSave.isNotEmpty()) {
            syncDao.upsertTags(tagsToSave)
            total += tagsToSave.size
        }

        val remoteRates = restClient.pullUpdated("exchange_rates", since, ExchangeRateDto.serializer(), accessToken).bind()
        val ratesToSave = remoteRates.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findExchangeRateByKey(remote.baseCurrency, remote.currency)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (ratesToSave.isNotEmpty()) {
            syncDao.upsertExchangeRates(ratesToSave)
            total += ratesToSave.size
        }

        // Tier 2
        val remoteRules = restClient.pullUpdated("planned_payment_rules", since, PlannedPaymentRuleDto.serializer(), accessToken).bind()
        val rulesToSave = remoteRules.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findPlannedPaymentRuleById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (rulesToSave.isNotEmpty()) {
            syncDao.upsertPlannedPaymentRules(rulesToSave)
            total += rulesToSave.size
        }

        val remoteLoans = restClient.pullUpdated("loans", since, LoanDto.serializer(), accessToken).bind()
        val loansToSave = remoteLoans.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findLoanById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (loansToSave.isNotEmpty()) {
            syncDao.upsertLoans(loansToSave)
            total += loansToSave.size
        }

        val remoteBudgets = restClient.pullUpdated("budgets", since, BudgetDto.serializer(), accessToken).bind()
        val budgetsToSave = remoteBudgets.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findBudgetById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (budgetsToSave.isNotEmpty()) {
            syncDao.upsertBudgets(budgetsToSave)
            total += budgetsToSave.size
        }

        // Tier 3
        val remoteLoanRecords = restClient.pullUpdated("loan_records", since, LoanRecordDto.serializer(), accessToken).bind()
        val loanRecordsToSave = remoteLoanRecords.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findLoanRecordById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (loanRecordsToSave.isNotEmpty()) {
            syncDao.upsertLoanRecords(loanRecordsToSave)
            total += loanRecordsToSave.size
        }

        // Tier 4
        val remoteTxns = restClient.pullUpdated("transactions", since, TransactionDto.serializer(), accessToken).bind()
        val txnsToSave = remoteTxns.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findTransactionById(remote.id)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (txnsToSave.isNotEmpty()) {
            syncDao.upsertTransactions(txnsToSave)
            total += txnsToSave.size
        }

        val remoteTagAssoc = restClient.pullUpdated("tags_association", since, TagAssociationDto.serializer(), accessToken).bind()
        val tagAssocToSave = remoteTagAssoc.map { it.toEntity() }.filter { remote ->
            val local = syncDao.findTagAssociationByKey(remote.tagId, remote.associatedId)
            local == null || remote.updatedAt >= local.updatedAt
        }
        if (tagAssocToSave.isNotEmpty()) {
            syncDao.upsertTagAssociations(tagAssocToSave)
            total += tagAssocToSave.size
        }

        PullResult(
            savedCount = total,
            remoteAccountIds = remoteAccountEntities.map { it.id }.toSet(),
            remoteCategoryIds = remoteCategoryEntities.map { it.id }.toSet(),
        )
    }
}
