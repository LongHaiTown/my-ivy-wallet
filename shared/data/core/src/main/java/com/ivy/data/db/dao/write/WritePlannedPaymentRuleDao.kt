package com.ivy.data.db.dao.write

import androidx.room.Dao
import androidx.room.Query
import androidx.room.Upsert
import com.ivy.data.db.entity.PlannedPaymentRuleEntity
import java.util.UUID

@Dao
interface WritePlannedPaymentRuleDao {
    @Upsert
    suspend fun save(value: PlannedPaymentRuleEntity)

    @Upsert
    suspend fun saveMany(value: List<PlannedPaymentRuleEntity>)

    @Query("UPDATE planned_payment_rules SET isDeleted = 1, isSynced = 0 WHERE accountId = :accountId")
    suspend fun deletedByAccountId(accountId: UUID)

    @Query("UPDATE planned_payment_rules SET isDeleted = 1, deletedAt = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER), updatedAt = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) WHERE id = :id")
    suspend fun deleteById(id: UUID)

    @Query("DELETE FROM planned_payment_rules")
    suspend fun deleteAll()
}
