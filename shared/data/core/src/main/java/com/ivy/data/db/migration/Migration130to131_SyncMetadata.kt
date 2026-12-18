package com.ivy.data.db.migration

import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

class Migration130to131_SyncMetadata : Migration(130, 131) {
    override fun migrate(db: SupportSQLiteDatabase) {
        val syncTables = listOf(
            "accounts",
            "categories",
            "transactions",
            "budgets",
            "planned_payment_rules",
            "loans",
            "loan_records",
            "tags",
            "tags_association",
            "exchange_rates",
        )

        syncTables.forEach { table ->
            db.execSQL("ALTER TABLE `$table` ADD COLUMN `updatedAt` INTEGER NOT NULL DEFAULT 0")
            db.execSQL("ALTER TABLE `$table` ADD COLUMN `deletedAt` INTEGER")
        }
    }
}
