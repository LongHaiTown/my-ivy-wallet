package com.ivy.data.sync

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class AccountDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    val name: String,
    val currency: String? = null,
    val color: Int,
    val icon: String? = null,
    @SerialName("order_num") val orderNum: Double = 0.0,
    @SerialName("include_in_balance") val includeInBalance: Boolean = true,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class CategoryDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    val name: String,
    val color: Int,
    val icon: String? = null,
    @SerialName("order_num") val orderNum: Double = 0.0,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class TagDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    val name: String,
    val description: String? = null,
    val color: Int,
    val icon: String? = null,
    @SerialName("order_num") val orderNum: Double = 0.0,
    @SerialName("creation_time") val creationTime: String,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class ExchangeRateDto(
    @SerialName("user_id") val userId: String,
    @SerialName("base_currency") val baseCurrency: String,
    val currency: String,
    val rate: Double,
    @SerialName("manual_override") val manualOverride: Boolean = false,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class PlannedPaymentRuleDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("start_date") val startDate: String? = null,
    @SerialName("interval_n") val intervalN: Int? = null,
    @SerialName("interval_type") val intervalType: String? = null,
    @SerialName("one_time") val oneTime: Boolean = false,
    val type: String,
    @SerialName("account_id") val accountId: String,
    val amount: Double = 0.0,
    @SerialName("category_id") val categoryId: String? = null,
    val title: String? = null,
    val description: String? = null,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class LoanDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    val name: String,
    val amount: Double,
    val type: String,
    val color: Int = 0,
    val icon: String? = null,
    @SerialName("order_num") val orderNum: Double = 0.0,
    @SerialName("account_id") val accountId: String? = null,
    val note: String? = null,
    @SerialName("date_time") val dateTime: String? = null,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class LoanRecordDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("loan_id") val loanId: String,
    val amount: Double,
    val note: String? = null,
    @SerialName("date_time") val dateTime: String,
    val interest: Boolean = false,
    @SerialName("account_id") val accountId: String? = null,
    @SerialName("converted_amount") val convertedAmount: Double? = null,
    @SerialName("loan_record_type") val loanRecordType: String = "DECREASE",
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class BudgetDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    val name: String,
    val amount: Double,
    @SerialName("category_ids") val categoryIds: List<String> = emptyList(),
    @SerialName("account_ids") val accountIds: List<String> = emptyList(),
    @SerialName("order_id") val orderId: Double = 0.0,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class TransactionDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("account_id") val accountId: String,
    val type: String,
    val amount: Double,
    @SerialName("to_account_id") val toAccountId: String? = null,
    @SerialName("to_amount") val toAmount: Double? = null,
    val title: String? = null,
    val description: String? = null,
    @SerialName("date_time") val dateTime: String? = null,
    @SerialName("category_id") val categoryId: String? = null,
    @SerialName("due_date") val dueDate: String? = null,
    @SerialName("recurring_rule_id") val recurringRuleId: String? = null,
    @SerialName("paid_for_date_time") val paidForDateTime: String? = null,
    @SerialName("attachment_url") val attachmentUrl: String? = null,
    @SerialName("loan_id") val loanId: String? = null,
    @SerialName("loan_record_id") val loanRecordId: String? = null,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)

@Serializable
data class TagAssociationDto(
    @SerialName("user_id") val userId: String,
    @SerialName("tag_id") val tagId: String,
    @SerialName("associated_id") val associatedId: String,
    @SerialName("updated_at") val updatedAt: String,
    @SerialName("deleted_at") val deletedAt: String? = null,
)
