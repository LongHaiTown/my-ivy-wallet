package com.ivy.data.db.dao.sync

import androidx.room.Dao
import androidx.room.Query
import androidx.room.Upsert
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
import java.time.Instant
import java.util.UUID

@Dao
interface SyncDao {
    // --- Delta queries (updatedAt > since) ---
    @Query("SELECT * FROM accounts WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedAccounts(since: Instant): List<AccountEntity>

    @Query("SELECT * FROM categories WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedCategories(since: Instant): List<CategoryEntity>

    @Query("SELECT * FROM tags WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedTags(since: Instant): List<TagEntity>

    @Query("SELECT * FROM exchange_rates WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedExchangeRates(since: Instant): List<ExchangeRateEntity>

    @Query("SELECT * FROM planned_payment_rules WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedPlannedPaymentRules(since: Instant): List<PlannedPaymentRuleEntity>

    @Query("SELECT * FROM loans WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedLoans(since: Instant): List<LoanEntity>

    @Query("SELECT * FROM loan_records WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedLoanRecords(since: Instant): List<LoanRecordEntity>

    @Query("SELECT * FROM budgets WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedBudgets(since: Instant): List<BudgetEntity>

    @Query("SELECT * FROM transactions WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedTransactions(since: Instant): List<TransactionEntity>

    @Query("SELECT * FROM tags_association WHERE updatedAt > :since OR updatedAt = 0")
    suspend fun findUpdatedTagAssociations(since: Instant): List<TagAssociationEntity>

    // --- Lookup by primary key for Last-Write-Wins conflict check ---
    @Query("SELECT * FROM accounts WHERE id = :id")
    suspend fun findAccountById(id: UUID): AccountEntity?

    @Query("SELECT * FROM categories WHERE id = :id")
    suspend fun findCategoryById(id: UUID): CategoryEntity?

    @Query("SELECT * FROM tags WHERE id = :id")
    suspend fun findTagById(id: UUID): TagEntity?

    @Query("SELECT * FROM exchange_rates WHERE baseCurrency = :baseCurrency AND currency = :currency")
    suspend fun findExchangeRateByKey(baseCurrency: String, currency: String): ExchangeRateEntity?

    @Query("SELECT * FROM planned_payment_rules WHERE id = :id")
    suspend fun findPlannedPaymentRuleById(id: UUID): PlannedPaymentRuleEntity?

    @Query("SELECT * FROM loans WHERE id = :id")
    suspend fun findLoanById(id: UUID): LoanEntity?

    @Query("SELECT * FROM loan_records WHERE id = :id")
    suspend fun findLoanRecordById(id: UUID): LoanRecordEntity?

    @Query("SELECT * FROM budgets WHERE id = :id")
    suspend fun findBudgetById(id: UUID): BudgetEntity?

    @Query("SELECT * FROM transactions WHERE id = :id")
    suspend fun findTransactionById(id: UUID): TransactionEntity?

    @Query("SELECT * FROM tags_association WHERE tagId = :tagId AND associatedId = :associatedId")
    suspend fun findTagAssociationByKey(tagId: UUID, associatedId: UUID): TagAssociationEntity?

    // --- ID lookups for FK integrity validation before Cloud Push ---
    @Query("SELECT id FROM accounts")
    suspend fun findAllAccountIds(): List<UUID>

    @Query("SELECT id FROM categories")
    suspend fun findAllCategoryIds(): List<UUID>

    @Query("SELECT id FROM tags")
    suspend fun findAllTagIds(): List<UUID>

    @Query("SELECT id FROM planned_payment_rules")
    suspend fun findAllPlannedPaymentRuleIds(): List<UUID>

    @Query("SELECT id FROM loans")
    suspend fun findAllLoanIds(): List<UUID>

    @Query("SELECT id FROM loan_records")
    suspend fun findAllLoanRecordIds(): List<UUID>

    @Query("SELECT id FROM transactions")
    suspend fun findAllTransactionIds(): List<UUID>

    // --- First-Sync fresh-device detection & onboarding placeholder cleanup ---
    @Query("SELECT COUNT(*) FROM transactions WHERE deletedAt IS NULL")
    suspend fun countActiveTransactions(): Int

    @Query("SELECT COUNT(*) FROM loans WHERE deletedAt IS NULL")
    suspend fun countActiveLoans(): Int

    @Query("SELECT COUNT(*) FROM planned_payment_rules WHERE deletedAt IS NULL")
    suspend fun countActivePlannedPaymentRules(): Int

    @Query("SELECT COUNT(*) FROM budgets WHERE deletedAt IS NULL")
    suspend fun countActiveBudgets(): Int

    @Query("DELETE FROM accounts WHERE id IN (:ids)")
    suspend fun hardDeleteAccountsByIds(ids: List<UUID>)

    @Query("DELETE FROM categories WHERE id IN (:ids)")
    suspend fun hardDeleteCategoriesByIds(ids: List<UUID>)

    // --- Batch Upserts for Pull / Cloud Restore ---
    @Upsert
    suspend fun upsertAccounts(items: List<AccountEntity>)

    @Upsert
    suspend fun upsertCategories(items: List<CategoryEntity>)

    @Upsert
    suspend fun upsertTags(items: List<TagEntity>)

    @Upsert
    suspend fun upsertExchangeRates(items: List<ExchangeRateEntity>)

    @Upsert
    suspend fun upsertPlannedPaymentRules(items: List<PlannedPaymentRuleEntity>)

    @Upsert
    suspend fun upsertLoans(items: List<LoanEntity>)

    @Upsert
    suspend fun upsertLoanRecords(items: List<LoanRecordEntity>)

    @Upsert
    suspend fun upsertBudgets(items: List<BudgetEntity>)

    @Upsert
    suspend fun upsertTransactions(items: List<TransactionEntity>)

    @Upsert
    suspend fun upsertTagAssociations(items: List<TagAssociationEntity>)
}
