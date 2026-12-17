package com.ivy.data.db.dao.write

import androidx.room.Dao
import androidx.room.Query
import androidx.room.Upsert
import com.ivy.data.db.entity.LoanEntity
import java.util.UUID

@Dao
interface WriteLoanDao {
    @Upsert
    suspend fun save(value: LoanEntity)

    @Upsert
    suspend fun saveMany(value: List<LoanEntity>)

    @Query("UPDATE loans SET isDeleted = 1, deletedAt = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER), updatedAt = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) WHERE id = :id")
    suspend fun deleteById(id: UUID)

    @Query("DELETE FROM loans")
    suspend fun deleteAll()
}
