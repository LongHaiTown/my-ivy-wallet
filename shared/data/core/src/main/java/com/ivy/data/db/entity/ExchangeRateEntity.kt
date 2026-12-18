package com.ivy.data.db.entity

import androidx.annotation.Keep
import androidx.room.Entity
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import androidx.room.ColumnInfo
import com.ivy.base.kotlinxserilzation.KSerializerInstant
import java.time.Instant

@Suppress("DataClassDefaultValues")
@Keep
@Serializable
@Entity(tableName = "exchange_rates", primaryKeys = ["baseCurrency", "currency"])
data class ExchangeRateEntity(
    @SerialName("baseCurrency")
    val baseCurrency: String,
    @SerialName("currency")
    val currency: String,
    @SerialName("rate")
    val rate: Double,
    @SerialName("manualOverride")
    val manualOverride: Boolean = false,

    @ColumnInfo(defaultValue = "0")
    @SerialName("updatedAt")
    @Serializable(with = KSerializerInstant::class)
    val updatedAt: Instant = Instant.EPOCH,
    @SerialName("deletedAt")
    @Serializable(with = KSerializerInstant::class)
    val deletedAt: Instant? = null,
)
