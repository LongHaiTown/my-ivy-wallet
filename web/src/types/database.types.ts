export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          color: number
          created_at: string
          currency: string | null
          deleted_at: string | null
          icon: string | null
          id: string
          include_in_balance: boolean
          name: string
          order_num: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: number
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          icon?: string | null
          id: string
          include_in_balance?: boolean
          name: string
          order_num?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: number
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          icon?: string | null
          id?: string
          include_in_balance?: boolean
          name?: string
          order_num?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          account_ids: string[]
          amount: number
          category_ids: string[]
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          order_id: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_ids?: string[]
          amount: number
          category_ids?: string[]
          created_at?: string
          deleted_at?: string | null
          id: string
          name: string
          order_id?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          account_ids?: string[]
          amount?: number
          category_ids?: string[]
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          order_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          color: number
          created_at: string
          deleted_at: string | null
          icon: string | null
          id: string
          name: string
          order_num: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: number
          created_at?: string
          deleted_at?: string | null
          icon?: string | null
          id: string
          name: string
          order_num?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: number
          created_at?: string
          deleted_at?: string | null
          icon?: string | null
          id?: string
          name?: string
          order_num?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exchange_rates: {
        Row: {
          base_currency: string
          created_at: string
          currency: string
          deleted_at: string | null
          manual_override: boolean
          rate: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_currency: string
          created_at?: string
          currency: string
          deleted_at?: string | null
          manual_override?: boolean
          rate: number
          updated_at?: string
          user_id: string
        }
        Update: {
          base_currency?: string
          created_at?: string
          currency?: string
          deleted_at?: string | null
          manual_override?: boolean
          rate?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      loan_records: {
        Row: {
          account_id: string | null
          amount: number
          converted_amount: number | null
          created_at: string
          date_time: string
          deleted_at: string | null
          id: string
          interest: boolean
          loan_id: string
          loan_record_type: string
          note: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          converted_amount?: number | null
          created_at?: string
          date_time: string
          deleted_at?: string | null
          id: string
          interest?: boolean
          loan_id: string
          loan_record_type?: string
          note?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          converted_amount?: number | null
          created_at?: string
          date_time?: string
          deleted_at?: string | null
          id?: string
          interest?: boolean
          loan_id?: string
          loan_record_type?: string
          note?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_records_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_records_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          account_id: string | null
          amount: number
          color: number
          created_at: string
          date_time: string | null
          deleted_at: string | null
          icon: string | null
          id: string
          name: string
          note: string | null
          order_num: number
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          color?: number
          created_at?: string
          date_time?: string | null
          deleted_at?: string | null
          icon?: string | null
          id: string
          name: string
          note?: string | null
          order_num?: number
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          color?: number
          created_at?: string
          date_time?: string | null
          deleted_at?: string | null
          icon?: string | null
          id?: string
          name?: string
          note?: string | null
          order_num?: number
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      planned_payment_rules: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          interval_n: number | null
          interval_type: string | null
          one_time: boolean
          start_date: string | null
          title: string | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount?: number
          category_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id: string
          interval_n?: number | null
          interval_type?: string | null
          one_time?: boolean
          start_date?: string | null
          title?: string | null
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          interval_n?: number | null
          interval_type?: string | null
          one_time?: boolean
          start_date?: string | null
          title?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planned_payment_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_payment_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          color: number
          created_at: string
          creation_time: string
          deleted_at: string | null
          description: string | null
          icon: string | null
          id: string
          name: string
          order_num: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: number
          created_at?: string
          creation_time?: string
          deleted_at?: string | null
          description?: string | null
          icon?: string | null
          id: string
          name: string
          order_num?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: number
          created_at?: string
          creation_time?: string
          deleted_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          order_num?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tags_association: {
        Row: {
          associated_id: string
          created_at: string
          deleted_at: string | null
          tag_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          associated_id: string
          created_at?: string
          deleted_at?: string | null
          tag_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          associated_id?: string
          created_at?: string
          deleted_at?: string | null
          tag_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_association_associated_id_fkey"
            columns: ["associated_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tags_association_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          attachment_url: string | null
          category_id: string | null
          created_at: string
          date_time: string | null
          deleted_at: string | null
          description: string | null
          due_date: string | null
          id: string
          loan_id: string | null
          loan_record_id: string | null
          paid_for_date_time: string | null
          recurring_rule_id: string | null
          title: string | null
          to_account_id: string | null
          to_amount: number | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          attachment_url?: string | null
          category_id?: string | null
          created_at?: string
          date_time?: string | null
          deleted_at?: string | null
          description?: string | null
          due_date?: string | null
          id: string
          loan_id?: string | null
          loan_record_id?: string | null
          paid_for_date_time?: string | null
          recurring_rule_id?: string | null
          title?: string | null
          to_account_id?: string | null
          to_amount?: number | null
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          attachment_url?: string | null
          category_id?: string | null
          created_at?: string
          date_time?: string | null
          deleted_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          loan_id?: string | null
          loan_record_id?: string | null
          paid_for_date_time?: string | null
          recurring_rule_id?: string | null
          title?: string | null
          to_account_id?: string | null
          to_amount?: number | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_loan_record_id_fkey"
            columns: ["loan_record_id"]
            isOneToOne: false
            referencedRelation: "loan_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recurring_rule_id_fkey"
            columns: ["recurring_rule_id"]
            isOneToOne: false
            referencedRelation: "planned_payment_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
