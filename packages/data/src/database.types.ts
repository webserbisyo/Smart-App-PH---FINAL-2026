
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ask_lines": {
                  Row: {
                    "ask_id": string,"item_id": string | null,"name": string,"qty": number,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ask_id": string,"item_id"?: string | null,"name": string,"qty": number,"sort": number,"tenant_id": string
                  }
                  Update: {
                    "ask_id"?: string,"item_id"?: string | null,"name"?: string,"qty"?: number,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ask_lines_tenant_id_ask_id_fkey"
      columns: ["tenant_id","ask_id"]
isOneToOne: false
      referencedRelation: "asks"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ask_lines_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ask_lines_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"asks": {
                  Row: {
                    "amount": number,"answered_at": string | null,"answered_by": string | null,"asked_at": string,"asked_by": string,"basket_total": number | null,"cause": string,"id": string,"member_id": string | null,"method": string | null,"order_id": string | null,"promised_at": string | null,"reason": string | null,"reply": string | null,"return_id": string | null,"send_to": string | null,"state": string,"tenant_id": string,"used_at": string | null,"way": string | null,"why": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"answered_at"?: string | null,"answered_by"?: string | null,"asked_at"?: string,"asked_by": string,"basket_total"?: number | null,"cause": string,"id"?: string,"member_id"?: string | null,"method"?: string | null,"order_id"?: string | null,"promised_at"?: string | null,"reason"?: string | null,"reply"?: string | null,"return_id"?: string | null,"send_to"?: string | null,"state"?: string,"tenant_id": string,"used_at"?: string | null,"way"?: string | null,"why"?: string | null
                  }
                  Update: {
                    "amount"?: number,"answered_at"?: string | null,"answered_by"?: string | null,"asked_at"?: string,"asked_by"?: string,"basket_total"?: number | null,"cause"?: string,"id"?: string,"member_id"?: string | null,"method"?: string | null,"order_id"?: string | null,"promised_at"?: string | null,"reason"?: string | null,"reply"?: string | null,"return_id"?: string | null,"send_to"?: string | null,"state"?: string,"tenant_id"?: string,"used_at"?: string | null,"way"?: string | null,"why"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asks_member_fk"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "asks_order_id_return_id_fkey"
      columns: ["order_id","return_id"]
isOneToOne: false
      referencedRelation: "order_returns"
      referencedColumns: ["order_id","id"]
    },{
      foreignKeyName: "asks_tenant_id_answered_by_fkey"
      columns: ["tenant_id","answered_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "asks_tenant_id_asked_by_fkey"
      columns: ["tenant_id","asked_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "asks_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asks_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_user_id": string | null,"at": string,"details": NonNullable<Json>,"id": number,"support_session_id": string | null,"target": string | null,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"id"?: never,"support_session_id"?: string | null,"target"?: string | null,"tenant_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"id"?: never,"support_session_id"?: string | null,"target"?: string | null,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_support_session_id_fkey"
      columns: ["support_session_id"]
isOneToOne: false
      referencedRelation: "support_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_messages": {
                  Row: {
                    "created_at": string,"days": number | null,"from": string,"id": string,"kind": string,"payment_id": string | null,"photo_media_id": string | null,"reason": string | null,"reference": string | null,"seen_at": string | null,"tenant_id": string,"text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"days"?: number | null,"from": string,"id"?: string,"kind": string,"payment_id"?: string | null,"photo_media_id"?: string | null,"reason"?: string | null,"reference"?: string | null,"seen_at"?: string | null,"tenant_id": string,"text"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"days"?: number | null,"from"?: string,"id"?: string,"kind"?: string,"payment_id"?: string | null,"photo_media_id"?: string | null,"reason"?: string | null,"reference"?: string | null,"seen_at"?: string | null,"tenant_id"?: string,"text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_messages_tenant_id_payment_id_fkey"
      columns: ["tenant_id","payment_id"]
isOneToOne: false
      referencedRelation: "plan_payments"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "billing_messages_tenant_id_photo_media_id_fkey"
      columns: ["tenant_id","photo_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"cash_moves": {
                  Row: {
                    "amount": number,"ask_id": string | null,"at": string,"id": string,"kind": string,"note": string | null,"shift_id": string,"staff_id": string,"tenant_id": string,"why": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"ask_id"?: string | null,"at"?: string,"id"?: string,"kind": string,"note"?: string | null,"shift_id": string,"staff_id": string,"tenant_id": string,"why": string
                  }
                  Update: {
                    "amount"?: number,"ask_id"?: string | null,"at"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"shift_id"?: string,"staff_id"?: string,"tenant_id"?: string,"why"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_moves_tenant_id_ask_id_fkey"
      columns: ["tenant_id","ask_id"]
isOneToOne: false
      referencedRelation: "asks"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "cash_moves_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_moves_tenant_id_shift_id_fkey"
      columns: ["tenant_id","shift_id"]
isOneToOne: false
      referencedRelation: "cash_shifts"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "cash_moves_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"cash_shifts": {
                  Row: {
                    "closed_at": string | null,"closed_by": string | null,"counted": number | null,"first_count": number | null,"id": string,"looked_at": string | null,"looked_by": string | null,"opened_at": string,"opened_by": string,"opening": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"counted"?: number | null,"first_count"?: number | null,"id"?: string,"looked_at"?: string | null,"looked_by"?: string | null,"opened_at"?: string,"opened_by": string,"opening": number,"tenant_id": string
                  }
                  Update: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"counted"?: number | null,"first_count"?: number | null,"id"?: string,"looked_at"?: string | null,"looked_by"?: string | null,"opened_at"?: string,"opened_by"?: string,"opening"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_shifts_tenant_id_closed_by_fkey"
      columns: ["tenant_id","closed_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "cash_shifts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_shifts_tenant_id_looked_by_fkey"
      columns: ["tenant_id","looked_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "cash_shifts_tenant_id_opened_by_fkey"
      columns: ["tenant_id","opened_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"icon": NonNullable<Json>,"icon_media_id": string | null,"id": string,"name": string,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"icon": NonNullable<Json>,"icon_media_id"?: string | null,"id"?: string,"name": string,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"icon"?: NonNullable<Json>,"icon_media_id"?: string | null,"id"?: string,"name"?: string,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categories_tenant_id_icon_media_id_fkey"
      columns: ["tenant_id","icon_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"closures": {
                  Row: {
                    "created_at": string,"date": string,"id": string,"reason": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"id"?: string,"reason"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"id"?: string,"reason"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "closures_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"consents": {
                  Row: {
                    "created_at": string,"given": boolean,"id": string,"kind": string,"member_id": string,"tenant_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"given"?: boolean,"id"?: string,"kind": string,"member_id": string,"tenant_id": string,"version": string
                  }
                  Update: {
                    "created_at"?: string,"given"?: boolean,"id"?: string,"kind"?: string,"member_id"?: string,"tenant_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"data_exports": {
                  Row: {
                    "bytes": number | null,"created_at": string,"expires_at": string | null,"file_name": string,"id": string,"order_rows": number,"part_orders": boolean,"part_payments": boolean,"part_proofs": boolean,"path": string | null,"proof_files": number,"range": string,"ready_at": string | null,"requested_by": string | null,"status": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes"?: number | null,"created_at"?: string,"expires_at"?: string | null,"file_name": string,"id"?: string,"order_rows"?: number,"part_orders"?: boolean,"part_payments"?: boolean,"part_proofs"?: boolean,"path"?: string | null,"proof_files"?: number,"range": string,"ready_at"?: string | null,"requested_by"?: string | null,"status"?: string,"tenant_id": string
                  }
                  Update: {
                    "bytes"?: number | null,"created_at"?: string,"expires_at"?: string | null,"file_name"?: string,"id"?: string,"order_rows"?: number,"part_orders"?: boolean,"part_payments"?: boolean,"part_proofs"?: boolean,"path"?: string | null,"proof_files"?: number,"range"?: string,"ready_at"?: string | null,"requested_by"?: string | null,"status"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_exports_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"deleted_sets": {
                  Row: {
                    "contents": NonNullable<Json>,"deleted_at": string,"id": string,"kind": string,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contents": NonNullable<Json>,"deleted_at"?: string,"id": string,"kind": string,"name": string,"tenant_id": string
                  }
                  Update: {
                    "contents"?: NonNullable<Json>,"deleted_at"?: string,"id"?: string,"kind"?: string,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deleted_sets_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_distance_rows": {
                  Row: {
                    "created_at": string,"eta_text": string,"fee": number,"from_m": number,"id": string,"min_order": number,"tenant_id": string,"to_m": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"eta_text": string,"fee": number,"from_m": number,"id"?: string,"min_order"?: number,"tenant_id": string,"to_m": number
                  }
                  Update: {
                    "created_at"?: string,"eta_text"?: string,"fee"?: number,"from_m"?: number,"id"?: string,"min_order"?: number,"tenant_id"?: string,"to_m"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_distance_rows_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_zones": {
                  Row: {
                    "created_at": string,"eta_text": string,"fee": number,"id": string,"name": string,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"eta_text": string,"fee": number,"id"?: string,"name": string,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"eta_text"?: string,"fee"?: number,"id"?: string,"name"?: string,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_zones_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"email_sends": {
                  Row: {
                    "day": string,"sent": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"sent"?: number,"updated_at"?: string
                  }
                  Update: {
                    "day"?: string,"sent"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"item_axes": {
                  Row: {
                    "id": string,"item_id": string,"name": string,"position": number,"template_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"item_id": string,"name": string,"position": number,"template_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "id"?: string,"item_id"?: string,"name"?: string,"position"?: number,"template_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_axes_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_axes_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "item_axes_tenant_id_template_id_fkey"
      columns: ["tenant_id","template_id"]
isOneToOne: false
      referencedRelation: "variant_templates"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_axis_values": {
                  Row: {
                    "axis_id": string,"id": string,"label": string,"media_id": string | null,"price_delta": number,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "axis_id": string,"id"?: string,"label": string,"media_id"?: string | null,"price_delta"?: number,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "axis_id"?: string,"id"?: string,"label"?: string,"media_id"?: string | null,"price_delta"?: number,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_axis_values_tenant_id_axis_id_fkey"
      columns: ["tenant_id","axis_id"]
isOneToOne: false
      referencedRelation: "item_axes"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "item_axis_values_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_axis_values_tenant_id_media_id_fkey"
      columns: ["tenant_id","media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_daily_counts": {
                  Row: {
                    "business_date": string,"item_id": string,"qty": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_date": string,"item_id": string,"qty"?: number,"tenant_id": string
                  }
                  Update: {
                    "business_date"?: string,"item_id"?: string,"qty"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_daily_counts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_daily_counts_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_option_groups": {
                  Row: {
                    "group_id": string,"item_id": string,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"item_id": string,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "group_id"?: string,"item_id"?: string,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_option_groups_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_option_groups_tenant_id_group_id_fkey"
      columns: ["tenant_id","group_id"]
isOneToOne: false
      referencedRelation: "option_groups"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "item_option_groups_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_pairings": {
                  Row: {
                    "item_id": string,"paired_item_id": string,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"paired_item_id": string,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "item_id"?: string,"paired_item_id"?: string,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_pairings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_pairings_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "item_pairings_tenant_id_paired_item_id_fkey"
      columns: ["tenant_id","paired_item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_photos": {
                  Row: {
                    "is_cover": boolean,"item_id": string,"media_id": string,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "is_cover"?: boolean,"item_id": string,"media_id": string,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "is_cover"?: boolean,"item_id"?: string,"media_id"?: string,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_photos_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_photos_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "item_photos_tenant_id_media_id_fkey"
      columns: ["tenant_id","media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_variant_values": {
                  Row: {
                    "axis_value_id": string,"tenant_id": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "axis_value_id": string,"tenant_id": string,"variant_id": string
                  }
                  Update: {
                    "axis_value_id"?: string,"tenant_id"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_variant_values_tenant_id_axis_value_id_fkey"
      columns: ["tenant_id","axis_value_id"]
isOneToOne: false
      referencedRelation: "item_axis_values"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "item_variant_values_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_variant_values_tenant_id_variant_id_fkey"
      columns: ["tenant_id","variant_id"]
isOneToOne: false
      referencedRelation: "item_variants"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"item_variants": {
                  Row: {
                    "availability": string,"combo_key": string,"cost": number | null,"id": string,"item_id": string,"price_override": number | null,"sold_out_until": string | null,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "availability"?: string,"combo_key": string,"cost"?: number | null,"id"?: string,"item_id": string,"price_override"?: number | null,"sold_out_until"?: string | null,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "availability"?: string,"combo_key"?: string,"cost"?: number | null,"id"?: string,"item_id"?: string,"price_override"?: number | null,"sold_out_until"?: string | null,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_variants_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_variants_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"items": {
                  Row: {
                    "base_price": number,"category_id": string,"created_at": string,"daily_limit": number | null,"description": string | null,"featured": boolean,"id": string,"is_new": boolean,"is_sample": boolean,"name": string,"notice_days": number,"sort": number,"status": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price": number,"category_id": string,"created_at"?: string,"daily_limit"?: number | null,"description"?: string | null,"featured"?: boolean,"id"?: string,"is_new"?: boolean,"is_sample"?: boolean,"name": string,"notice_days"?: number,"sort"?: number,"status"?: string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "base_price"?: number,"category_id"?: string,"created_at"?: string,"daily_limit"?: number | null,"description"?: string | null,"featured"?: boolean,"id"?: string,"is_new"?: boolean,"is_sample"?: boolean,"name"?: string,"notice_days"?: number,"sort"?: number,"status"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_tenant_id_category_id_fkey"
      columns: ["tenant_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"media_files": {
                  Row: {
                    "bucket": string,"bytes": number,"confirmed_at": string | null,"counts_toward_limit": boolean | null,"created_at": string,"deleted_at": string | null,"height": number | null,"id": string,"kind": string,"mime": string,"path": string,"tenant_id": string,"uploaded_by": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"bytes": number,"confirmed_at"?: string | null,"counts_toward_limit"?: never,"created_at"?: string,"deleted_at"?: string | null,"height"?: number | null,"id"?: string,"kind": string,"mime": string,"path": string,"tenant_id": string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "bucket"?: string,"bytes"?: number,"confirmed_at"?: string | null,"counts_toward_limit"?: never,"created_at"?: string,"deleted_at"?: string | null,"height"?: number | null,"id"?: string,"kind"?: string,"mime"?: string,"path"?: string,"tenant_id"?: string,"uploaded_by"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_files_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"member_addresses": {
                  Row: {
                    "address_line": string,"created_at": string,"floor": string | null,"house_no": string | null,"id": string,"is_default": boolean,"label": string,"landmark": string | null,"lat": number | null,"lng": number | null,"member_id": string,"tenant_id": string,"zone_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line": string,"created_at"?: string,"floor"?: string | null,"house_no"?: string | null,"id"?: string,"is_default"?: boolean,"label": string,"landmark"?: string | null,"lat"?: number | null,"lng"?: number | null,"member_id": string,"tenant_id": string,"zone_id"?: string | null
                  }
                  Update: {
                    "address_line"?: string,"created_at"?: string,"floor"?: string | null,"house_no"?: string | null,"id"?: string,"is_default"?: boolean,"label"?: string,"landmark"?: string | null,"lat"?: number | null,"lng"?: number | null,"member_id"?: string,"tenant_id"?: string,"zone_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_addresses_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_addresses_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "member_addresses_tenant_id_zone_id_fkey"
      columns: ["tenant_id","zone_id"]
isOneToOne: false
      referencedRelation: "delivery_zones"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"member_changes": {
                  Row: {
                    "by_kind": string,"by_user_id": string | null,"created_at": string,"id": string,"member_id": string,"staff_id": string | null,"tenant_id": string,"what": string
                  }
                  ComputedFields: never
                  Insert: {
                    "by_kind": string,"by_user_id"?: string | null,"created_at"?: string,"id"?: string,"member_id": string,"staff_id"?: string | null,"tenant_id": string,"what": string
                  }
                  Update: {
                    "by_kind"?: string,"by_user_id"?: string | null,"created_at"?: string,"id"?: string,"member_id"?: string,"staff_id"?: string | null,"tenant_id"?: string,"what"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_changes_staff_fk"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "member_changes_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_changes_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"member_pins": {
                  Row: {
                    "day_fails": number,"expires_at": string | null,"fails": number,"fails_on": string | null,"kind": string,"locked_until": string | null,"member_id": string,"off_at": string | null,"pin_hash": string,"set_at": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day_fails"?: number,"expires_at"?: string | null,"fails"?: number,"fails_on"?: string | null,"kind": string,"locked_until"?: string | null,"member_id": string,"off_at"?: string | null,"pin_hash": string,"set_at"?: string,"tenant_id": string
                  }
                  Update: {
                    "day_fails"?: number,"expires_at"?: string | null,"fails"?: number,"fails_on"?: string | null,"kind"?: string,"locked_until"?: string | null,"member_id"?: string,"off_at"?: string | null,"pin_hash"?: string,"set_at"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_pins_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_pins_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"member_sessions": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"kind": string,"member_id": string,"tenant_id": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"kind": string,"member_id": string,"tenant_id": string,"token_hash": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"kind"?: string,"member_id"?: string,"tenant_id"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_sessions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_sessions_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"members": {
                  Row: {
                    "avatar": Json | null,"avatar_media_id": string | null,"created_at": string,"email": string | null,"erased_at": string | null,"id": string,"joined_at": string,"member_code": string,"member_code_digits": string | null,"member_code_norm": string | null,"name": string,"note": string | null,"phone": string | null,"tenant_id": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar"?: Json | null,"avatar_media_id"?: string | null,"created_at"?: string,"email"?: string | null,"erased_at"?: string | null,"id"?: string,"joined_at"?: string,"member_code": string,"member_code_digits"?: never,"member_code_norm"?: never,"name": string,"note"?: string | null,"phone"?: string | null,"tenant_id": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "avatar"?: Json | null,"avatar_media_id"?: string | null,"created_at"?: string,"email"?: string | null,"erased_at"?: string | null,"id"?: string,"joined_at"?: string,"member_code"?: string,"member_code_digits"?: never,"member_code_norm"?: never,"name"?: string,"note"?: string | null,"phone"?: string | null,"tenant_id"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_tenant_id_avatar_media_id_fkey"
      columns: ["tenant_id","avatar_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "members_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string,"id": string,"kind": string,"payload": NonNullable<Json>,"send_after": string,"sent_at": string | null,"status": string,"tenant_id": string,"to_email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key": string,"id"?: string,"kind": string,"payload"?: NonNullable<Json>,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id": string,"to_email": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string,"to_email"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_outbox_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"offline_devices": {
                  Row: {
                    "armed_at": string,"build": string | null,"created_at": string,"expires_at": string,"id": string,"installed": boolean,"label": string,"last_needs_check": number,"last_oldest_at": string | null,"last_quarantined": number,"last_queued": number,"last_seen_at": string | null,"last_seq": number,"name": string,"persisted": boolean | null,"revoked_at": string | null,"tenant_id": string,"usage_bytes": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "armed_at"?: string,"build"?: string | null,"created_at"?: string,"expires_at": string,"id": string,"installed"?: boolean,"label": string,"last_needs_check"?: number,"last_oldest_at"?: string | null,"last_quarantined"?: number,"last_queued"?: number,"last_seen_at"?: string | null,"last_seq"?: number,"name"?: string,"persisted"?: boolean | null,"revoked_at"?: string | null,"tenant_id": string,"usage_bytes"?: number | null,"user_id": string
                  }
                  Update: {
                    "armed_at"?: string,"build"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"installed"?: boolean,"label"?: string,"last_needs_check"?: number,"last_oldest_at"?: string | null,"last_quarantined"?: number,"last_queued"?: number,"last_seen_at"?: string | null,"last_seq"?: number,"name"?: string,"persisted"?: boolean | null,"revoked_at"?: string | null,"tenant_id"?: string,"usage_bytes"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "offline_devices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"opening_hours": {
                  Row: {
                    "closes": string,"created_at": string,"id": string,"opens": string,"tenant_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closes": string,"created_at"?: string,"id"?: string,"opens": string,"tenant_id": string,"weekday": number
                  }
                  Update: {
                    "closes"?: string,"created_at"?: string,"id"?: string,"opens"?: string,"tenant_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "opening_hours_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"option_groups": {
                  Row: {
                    "created_at": string,"id": string,"max_pick": number,"min_pick": number,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"max_pick"?: number,"min_pick"?: number,"name": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"max_pick"?: number,"min_pick"?: number,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "option_groups_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"options": {
                  Row: {
                    "group_id": string,"id": string,"is_default": boolean,"name": string,"price_delta": number,"sold_out": boolean,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"id"?: string,"is_default"?: boolean,"name": string,"price_delta"?: number,"sold_out"?: boolean,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "group_id"?: string,"id"?: string,"is_default"?: boolean,"name"?: string,"price_delta"?: number,"sold_out"?: boolean,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "options_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "options_tenant_id_group_id_fkey"
      columns: ["tenant_id","group_id"]
isOneToOne: false
      referencedRelation: "option_groups"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_counters": {
                  Row: {
                    "business_date": string,"last_no": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_date": string,"last_no": number,"tenant_id": string
                  }
                  Update: {
                    "business_date"?: string,"last_no"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_counters_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_discount_cards": {
                  Row: {
                    "discount_id": string,"id_no": string,"kind": string,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "discount_id": string,"id_no": string,"kind": string,"name": string,"tenant_id": string
                  }
                  Update: {
                    "discount_id"?: string,"id_no"?: string,"kind"?: string,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_discount_cards_tenant_id_discount_id_fkey"
      columns: ["tenant_id","discount_id"]
isOneToOne: false
      referencedRelation: "order_discounts"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_discount_cards_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_discounts": {
                  Row: {
                    "amount": number,"ask_id": string | null,"at": string,"ended_at": string | null,"ended_by": string | null,"id": string,"kind": string,"order_id": string,"people": number | null,"percent": number | null,"staff_id": string,"tenant_id": string,"why": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"ask_id"?: string | null,"at"?: string,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"kind": string,"order_id": string,"people"?: number | null,"percent"?: number | null,"staff_id": string,"tenant_id": string,"why"?: string | null
                  }
                  Update: {
                    "amount"?: number,"ask_id"?: string | null,"at"?: string,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"kind"?: string,"order_id"?: string,"people"?: number | null,"percent"?: number | null,"staff_id"?: string,"tenant_id"?: string,"why"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_discounts_order_id_ask_id_fkey"
      columns: ["order_id","ask_id"]
isOneToOne: false
      referencedRelation: "asks"
      referencedColumns: ["order_id","id"]
    },{
      foreignKeyName: "order_discounts_tenant_id_ended_by_fkey"
      columns: ["tenant_id","ended_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_discounts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_discounts_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_discounts_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "at": string,"by": string,"id": string,"order_id": string,"staff_id": string | null,"status": string,"tenant_id": string,"undone_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"by": string,"id"?: string,"order_id": string,"staff_id"?: string | null,"status": string,"tenant_id": string,"undone_at"?: string | null
                  }
                  Update: {
                    "at"?: string,"by"?: string,"id"?: string,"order_id"?: string,"staff_id"?: string | null,"status"?: string,"tenant_id"?: string,"undone_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_events_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_line_options": {
                  Row: {
                    "id": string,"line_id": string,"name": string,"option_id": string | null,"price": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"line_id": string,"name": string,"option_id"?: string | null,"price": number,"tenant_id": string
                  }
                  Update: {
                    "id"?: string,"line_id"?: string,"name"?: string,"option_id"?: string | null,"price"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_line_options_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_line_options_tenant_id_line_id_fkey"
      columns: ["tenant_id","line_id"]
isOneToOne: false
      referencedRelation: "order_lines"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_line_options_tenant_id_option_id_fkey"
      columns: ["tenant_id","option_id"]
isOneToOne: false
      referencedRelation: "options"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_lines": {
                  Row: {
                    "id": string,"is_reward": boolean,"item_id": string,"line_total": number,"made_at": string | null,"made_by_staff": string | null,"name": string,"note": string,"order_id": string,"qty": number,"sort": number,"tenant_id": string,"unit_cost": number | null,"unit_price": number,"variant_id": string | null,"variant_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"is_reward"?: boolean,"item_id": string,"line_total": number,"made_at"?: string | null,"made_by_staff"?: string | null,"name": string,"note"?: string,"order_id": string,"qty": number,"sort"?: number,"tenant_id": string,"unit_cost"?: number | null,"unit_price": number,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Update: {
                    "id"?: string,"is_reward"?: boolean,"item_id"?: string,"line_total"?: number,"made_at"?: string | null,"made_by_staff"?: string | null,"name"?: string,"note"?: string,"order_id"?: string,"qty"?: number,"sort"?: number,"tenant_id"?: string,"unit_cost"?: number | null,"unit_price"?: number,"variant_id"?: string | null,"variant_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_lines_made_by_staff_fk"
      columns: ["tenant_id","made_by_staff"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_lines_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_lines_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_lines_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_lines_tenant_id_variant_id_fkey"
      columns: ["tenant_id","variant_id"]
isOneToOne: false
      referencedRelation: "item_variants"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_messages": {
                  Row: {
                    "created_at": string,"from": string,"id": string,"kind": string,"order_id": string,"seen_at": string | null,"tenant_id": string,"text": string | null,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from": string,"id"?: string,"kind": string,"order_id": string,"seen_at"?: string | null,"tenant_id": string,"text"?: string | null,"via"?: string
                  }
                  Update: {
                    "created_at"?: string,"from"?: string,"id"?: string,"kind"?: string,"order_id"?: string,"seen_at"?: string | null,"tenant_id"?: string,"text"?: string | null,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_messages_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_payments": {
                  Row: {
                    "account_id": string | null,"amount": number,"ask_id": string | null,"at": string,"by": string,"cause": string | null,"id": string,"kind": string,"method": string,"order_id": string,"proof_id": string | null,"return_id": string | null,"shift_id": string | null,"staff_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"amount": number,"ask_id"?: string | null,"at"?: string,"by": string,"cause"?: string | null,"id"?: string,"kind": string,"method": string,"order_id": string,"proof_id"?: string | null,"return_id"?: string | null,"shift_id"?: string | null,"staff_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "account_id"?: string | null,"amount"?: number,"ask_id"?: string | null,"at"?: string,"by"?: string,"cause"?: string | null,"id"?: string,"kind"?: string,"method"?: string,"order_id"?: string,"proof_id"?: string | null,"return_id"?: string | null,"shift_id"?: string | null,"staff_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_payments_ask_fk"
      columns: ["order_id","ask_id"]
isOneToOne: false
      referencedRelation: "asks"
      referencedColumns: ["order_id","id"]
    },{
      foreignKeyName: "order_payments_ask_return_fk"
      columns: ["ask_id","return_id"]
isOneToOne: false
      referencedRelation: "asks"
      referencedColumns: ["id","return_id"]
    },{
      foreignKeyName: "order_payments_return_fk"
      columns: ["order_id","return_id"]
isOneToOne: false
      referencedRelation: "order_returns"
      referencedColumns: ["order_id","id"]
    },{
      foreignKeyName: "order_payments_shift_fk"
      columns: ["tenant_id","shift_id"]
isOneToOne: false
      referencedRelation: "cash_shifts"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_payments_tenant_id_account_id_fkey"
      columns: ["tenant_id","account_id"]
isOneToOne: false
      referencedRelation: "payment_accounts"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_payments_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_payments_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_payments_tenant_id_proof_id_fkey"
      columns: ["tenant_id","proof_id"]
isOneToOne: false
      referencedRelation: "payment_proofs"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_payments_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_push": {
                  Row: {
                    "order_id": string,"subscription_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "order_id": string,"subscription_id": string,"tenant_id": string
                  }
                  Update: {
                    "order_id"?: string,"subscription_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_push_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_push_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_push_tenant_id_subscription_id_fkey"
      columns: ["tenant_id","subscription_id"]
isOneToOne: false
      referencedRelation: "push_subscriptions"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_ratings": {
                  Row: {
                    "comment": string | null,"created_at": string,"order_id": string,"stars": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"order_id": string,"stars": number,"tenant_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"order_id"?: string,"stars"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_ratings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_ratings_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_return_lines": {
                  Row: {
                    "line_id": string,"qty": number,"return_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "line_id": string,"qty": number,"return_id": string,"tenant_id": string
                  }
                  Update: {
                    "line_id"?: string,"qty"?: number,"return_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_return_lines_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_return_lines_tenant_id_line_id_fkey"
      columns: ["tenant_id","line_id"]
isOneToOne: false
      referencedRelation: "order_lines"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "order_return_lines_tenant_id_return_id_fkey"
      columns: ["tenant_id","return_id"]
isOneToOne: false
      referencedRelation: "order_returns"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_returns": {
                  Row: {
                    "created_at": string,"id": string,"order_id": string,"tenant_id": string,"why": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"order_id": string,"tenant_id": string,"why": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"order_id"?: string,"tenant_id"?: string,"why"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_returns_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_returns_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address_line": string | null,"balance_method": string | null,"business_date": string,"cancel_reason": string | null,"client_key": string | null,"client_placed_at": string | null,"created_at": string,"customer_email": string | null,"customer_name": string,"customer_phone": string | null,"delivery_fee": number,"device_id": string | null,"device_seq": number | null,"discount": number,"distance_m": number | null,"downpayment": number | null,"due_at": string,"edited_at": string | null,"floor": string | null,"house_no": string | null,"id": string,"landmark": string | null,"last_step_at": string,"lat": number | null,"lng": number | null,"member_id": string | null,"note": string | null,"offline_flags": (string)[],"offline_label": string | null,"order_no": number,"origin": string,"owner_note": string | null,"paid_amount": number,"pay_by": string | null,"payload_hash": string | null,"payment_account_id": string | null,"payment_method": string,"payment_status": string,"pickup_code": string,"placed_at": string,"prize_id": string | null,"refund_amount": number | null,"refund_reason": string | null,"refunded_at": string | null,"returned_amount": number,"reward_title": string | null,"rider_name": string | null,"rider_phone": string | null,"rider_provider": string | null,"scheduled_at": string | null,"seen_at": string | null,"source": string,"start_by": string,"status": string,"subtotal": number,"synced_at": string | null,"tenant_id": string,"token": string,"total": number,"tracking_url": string | null,"type": string,"version": number,"zone_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line"?: string | null,"balance_method"?: string | null,"business_date": string,"cancel_reason"?: string | null,"client_key"?: string | null,"client_placed_at"?: string | null,"created_at"?: string,"customer_email"?: string | null,"customer_name": string,"customer_phone"?: string | null,"delivery_fee"?: number,"device_id"?: string | null,"device_seq"?: number | null,"discount"?: number,"distance_m"?: number | null,"downpayment"?: number | null,"due_at": string,"edited_at"?: string | null,"floor"?: string | null,"house_no"?: string | null,"id"?: string,"landmark"?: string | null,"last_step_at"?: string,"lat"?: number | null,"lng"?: number | null,"member_id"?: string | null,"note"?: string | null,"offline_flags"?: (string)[],"offline_label"?: string | null,"order_no": number,"origin"?: string,"owner_note"?: string | null,"paid_amount"?: number,"pay_by"?: string | null,"payload_hash"?: string | null,"payment_account_id"?: string | null,"payment_method": string,"payment_status"?: string,"pickup_code": string,"placed_at"?: string,"prize_id"?: string | null,"refund_amount"?: number | null,"refund_reason"?: string | null,"refunded_at"?: string | null,"returned_amount"?: number,"reward_title"?: string | null,"rider_name"?: string | null,"rider_phone"?: string | null,"rider_provider"?: string | null,"scheduled_at"?: string | null,"seen_at"?: string | null,"source"?: string,"start_by": string,"status"?: string,"subtotal": number,"synced_at"?: string | null,"tenant_id": string,"token": string,"total": number,"tracking_url"?: string | null,"type": string,"version"?: number,"zone_id"?: string | null
                  }
                  Update: {
                    "address_line"?: string | null,"balance_method"?: string | null,"business_date"?: string,"cancel_reason"?: string | null,"client_key"?: string | null,"client_placed_at"?: string | null,"created_at"?: string,"customer_email"?: string | null,"customer_name"?: string,"customer_phone"?: string | null,"delivery_fee"?: number,"device_id"?: string | null,"device_seq"?: number | null,"discount"?: number,"distance_m"?: number | null,"downpayment"?: number | null,"due_at"?: string,"edited_at"?: string | null,"floor"?: string | null,"house_no"?: string | null,"id"?: string,"landmark"?: string | null,"last_step_at"?: string,"lat"?: number | null,"lng"?: number | null,"member_id"?: string | null,"note"?: string | null,"offline_flags"?: (string)[],"offline_label"?: string | null,"order_no"?: number,"origin"?: string,"owner_note"?: string | null,"paid_amount"?: number,"pay_by"?: string | null,"payload_hash"?: string | null,"payment_account_id"?: string | null,"payment_method"?: string,"payment_status"?: string,"pickup_code"?: string,"placed_at"?: string,"prize_id"?: string | null,"refund_amount"?: number | null,"refund_reason"?: string | null,"refunded_at"?: string | null,"returned_amount"?: number,"reward_title"?: string | null,"rider_name"?: string | null,"rider_phone"?: string | null,"rider_provider"?: string | null,"scheduled_at"?: string | null,"seen_at"?: string | null,"source"?: string,"start_by"?: string,"status"?: string,"subtotal"?: number,"synced_at"?: string | null,"tenant_id"?: string,"token"?: string,"total"?: number,"tracking_url"?: string | null,"type"?: string,"version"?: number,"zone_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_device_fk"
      columns: ["tenant_id","device_id"]
isOneToOne: false
      referencedRelation: "offline_devices"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "orders_prize_fk"
      columns: ["tenant_id","prize_id"]
isOneToOne: false
      referencedRelation: "point_prizes"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "orders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "orders_tenant_id_payment_account_id_fkey"
      columns: ["tenant_id","payment_account_id"]
isOneToOne: false
      referencedRelation: "payment_accounts"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "orders_tenant_id_zone_id_fkey"
      columns: ["tenant_id","zone_id"]
isOneToOne: false
      referencedRelation: "delivery_zones"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"payment_accounts": {
                  Row: {
                    "account_name": string | null,"account_number": string | null,"bank": string | null,"created_at": string,"id": string,"is_sample": boolean,"method": string,"qr_media_id": string | null,"removed_at": string | null,"sort": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name"?: string | null,"account_number"?: string | null,"bank"?: string | null,"created_at"?: string,"id"?: string,"is_sample"?: boolean,"method": string,"qr_media_id"?: string | null,"removed_at"?: string | null,"sort"?: number,"tenant_id": string
                  }
                  Update: {
                    "account_name"?: string | null,"account_number"?: string | null,"bank"?: string | null,"created_at"?: string,"id"?: string,"is_sample"?: boolean,"method"?: string,"qr_media_id"?: string | null,"removed_at"?: string | null,"sort"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_accounts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_accounts_tenant_id_qr_media_id_fkey"
      columns: ["tenant_id","qr_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"payment_proofs": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decided_by_staff": string | null,"id": string,"media_id": string | null,"order_id": string,"reference_no": string | null,"reference_norm": string | null,"reject_reason": string | null,"seen_at": string | null,"status": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decided_by_staff"?: string | null,"id"?: string,"media_id"?: string | null,"order_id": string,"reference_no"?: string | null,"reference_norm"?: never,"reject_reason"?: string | null,"seen_at"?: string | null,"status"?: string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decided_by_staff"?: string | null,"id"?: string,"media_id"?: string | null,"order_id"?: string,"reference_no"?: string | null,"reference_norm"?: never,"reject_reason"?: string | null,"seen_at"?: string | null,"status"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_proofs_decided_by_staff_fk"
      columns: ["tenant_id","decided_by_staff"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "payment_proofs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_proofs_tenant_id_media_id_fkey"
      columns: ["tenant_id","media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "payment_proofs_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"plan_payments": {
                  Row: {
                    "amount": number,"covers_from": string | null,"covers_until": string,"created_at": string,"credit": number,"decided_at": string | null,"decided_by": string | null,"id": string,"method": string,"months": number,"paid_until_after": string | null,"paid_until_before": string | null,"proof_media_id": string | null,"receipt_no": string | null,"recorded_by": string | null,"reference": string | null,"reference_norm": string | null,"reject_reason": string | null,"shop_name": string | null,"status": string,"tenant_id": string | null,"tier": string,"tier_before": string | null,"trial_ends_before": string | null,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"covers_from"?: string | null,"covers_until": string,"created_at"?: string,"credit"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"method": string,"months": number,"paid_until_after"?: string | null,"paid_until_before"?: string | null,"proof_media_id"?: string | null,"receipt_no"?: string | null,"recorded_by"?: string | null,"reference"?: string | null,"reference_norm"?: never,"reject_reason"?: string | null,"shop_name"?: string | null,"status"?: string,"tenant_id"?: string | null,"tier"?: string,"tier_before"?: string | null,"trial_ends_before"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"covers_from"?: string | null,"covers_until"?: string,"created_at"?: string,"credit"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"method"?: string,"months"?: number,"paid_until_after"?: string | null,"paid_until_before"?: string | null,"proof_media_id"?: string | null,"receipt_no"?: string | null,"recorded_by"?: string | null,"reference"?: string | null,"reference_norm"?: never,"reject_reason"?: string | null,"shop_name"?: string | null,"status"?: string,"tenant_id"?: string | null,"tier"?: string,"tier_before"?: string | null,"trial_ends_before"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_payments_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_payments_tenant_id_proof_media_id_fkey"
      columns: ["tenant_id","proof_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "id": boolean,"messenger_url": string | null,"pay_to_gcash": string,"pay_to_gcash_qr": string | null,"pay_to_maya": string,"pay_to_maya_qr": string | null,"pay_to_name": string,"price_monthly": number,"six_month_bonus": boolean,"tracking_sending": boolean,"tracking_test_mode": boolean,"trial_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"messenger_url"?: string | null,"pay_to_gcash"?: string,"pay_to_gcash_qr"?: string | null,"pay_to_maya"?: string,"pay_to_maya_qr"?: string | null,"pay_to_name"?: string,"price_monthly"?: number,"six_month_bonus"?: boolean,"tracking_sending"?: boolean,"tracking_test_mode"?: boolean,"trial_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"messenger_url"?: string | null,"pay_to_gcash"?: string,"pay_to_gcash_qr"?: string | null,"pay_to_maya"?: string,"pay_to_maya_qr"?: string | null,"pay_to_name"?: string,"price_monthly"?: number,"six_month_bonus"?: boolean,"tracking_sending"?: boolean,"tracking_test_mode"?: boolean,"trial_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"point_prizes": {
                  Row: {
                    "amount": number | null,"created_at": string,"id": string,"item_id": string | null,"kind": string,"off_at": string | null,"points": number,"tenant_id": string,"title": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"created_at"?: string,"id"?: string,"item_id"?: string | null,"kind": string,"off_at"?: string | null,"points": number,"tenant_id": string,"title": string,"variant_id"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"created_at"?: string,"id"?: string,"item_id"?: string | null,"kind"?: string,"off_at"?: string | null,"points"?: number,"tenant_id"?: string,"title"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "point_prizes_item_fk"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "point_prizes_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "point_prizes_variant_fk"
      columns: ["tenant_id","item_id","variant_id"]
isOneToOne: false
      referencedRelation: "item_variants"
      referencedColumns: ["tenant_id","item_id","id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar": Json | null,"created_at": string,"full_name": string | null,"id": string,"password_set_at": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar"?: Json | null,"created_at"?: string,"full_name"?: string | null,"id": string,"password_set_at"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar"?: Json | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"password_set_at"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_campaigns": {
                  Row: {
                    "audience": string,"body": string,"copied_from_id": string | null,"created_at": string,"created_by": string | null,"id": string,"image_media_id": string | null,"link_item_id": string | null,"link_kind": string,"phones": number,"removed_at": string | null,"removed_by": string | null,"send_at": string | null,"sent_at": string | null,"status": string,"tenant_id": string,"title": string,"updated_at": string,"wait_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"body": string,"copied_from_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_media_id"?: string | null,"link_item_id"?: string | null,"link_kind"?: string,"phones"?: number,"removed_at"?: string | null,"removed_by"?: string | null,"send_at"?: string | null,"sent_at"?: string | null,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"wait_reason"?: string | null
                  }
                  Update: {
                    "audience"?: string,"body"?: string,"copied_from_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_media_id"?: string | null,"link_item_id"?: string | null,"link_kind"?: string,"phones"?: number,"removed_at"?: string | null,"removed_by"?: string | null,"send_at"?: string | null,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"wait_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_campaigns_tenant_id_copied_from_id_fkey"
      columns: ["tenant_id","copied_from_id"]
isOneToOne: false
      referencedRelation: "push_campaigns"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "push_campaigns_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_campaigns_tenant_id_image_media_id_fkey"
      columns: ["tenant_id","image_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "push_campaigns_tenant_id_link_item_id_fkey"
      columns: ["tenant_id","link_item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"push_deliveries": {
                  Row: {
                    "attempts": number,"campaign_id": string,"created_at": string,"id": string,"member_id": string | null,"opened_at": string | null,"platform": string,"sent_at": string | null,"status": string,"stopped_at": string | null,"subscription_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"campaign_id": string,"created_at"?: string,"id"?: string,"member_id"?: string | null,"opened_at"?: string | null,"platform"?: string,"sent_at"?: string | null,"status"?: string,"stopped_at"?: string | null,"subscription_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "attempts"?: number,"campaign_id"?: string,"created_at"?: string,"id"?: string,"member_id"?: string | null,"opened_at"?: string | null,"platform"?: string,"sent_at"?: string | null,"status"?: string,"stopped_at"?: string | null,"subscription_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_deliveries_tenant_id_campaign_id_fkey"
      columns: ["tenant_id","campaign_id"]
isOneToOne: false
      referencedRelation: "push_campaigns"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "push_deliveries_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_deliveries_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "push_deliveries_tenant_id_subscription_id_fkey"
      columns: ["tenant_id","subscription_id"]
isOneToOne: false
      referencedRelation: "push_subscriptions"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"push_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string,"id": string,"kind": string,"payload": NonNullable<Json>,"send_after": string,"sent_at": string | null,"status": string,"subscription_id": string,"tenant_id": string,"topic": string | null,"ttl_seconds": number,"urgency": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key": string,"id"?: string,"kind": string,"payload": NonNullable<Json>,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"subscription_id": string,"tenant_id": string,"topic"?: string | null,"ttl_seconds"?: number,"urgency"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"subscription_id"?: string,"tenant_id"?: string,"topic"?: string | null,"ttl_seconds"?: number,"urgency"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_outbox_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_outbox_tenant_id_subscription_id_fkey"
      columns: ["tenant_id","subscription_id"]
isOneToOne: false
      referencedRelation: "push_subscriptions"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"device_id": string | null,"endpoint": string,"fail_count": number,"id": string,"last_ok_at": string | null,"member_id": string | null,"news": boolean,"news_changed_at": string | null,"p256dh": string,"platform": string,"tenant_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"device_id"?: string | null,"endpoint": string,"fail_count"?: number,"id"?: string,"last_ok_at"?: string | null,"member_id"?: string | null,"news"?: boolean,"news_changed_at"?: string | null,"p256dh": string,"platform"?: string,"tenant_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"device_id"?: string | null,"endpoint"?: string,"fail_count"?: number,"id"?: string,"last_ok_at"?: string | null,"member_id"?: string | null,"news"?: boolean,"news_changed_at"?: string | null,"p256dh"?: string,"platform"?: string,"tenant_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_device_fkey"
      columns: ["tenant_id","device_id"]
isOneToOne: false
      referencedRelation: "shop_devices"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "push_subscriptions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"receipt_settings": {
                  Row: {
                    "created_at": string,"last_line": string | null,"qr": string,"show_address": boolean,"show_logo": boolean,"show_server": boolean,"show_stamps": boolean,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_line"?: string | null,"qr"?: string,"show_address"?: boolean,"show_logo"?: boolean,"show_server"?: boolean,"show_stamps"?: boolean,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"last_line"?: string | null,"qr"?: string,"show_address"?: boolean,"show_logo"?: boolean,"show_server"?: boolean,"show_stamps"?: boolean,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipt_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"request_keys": {
                  Row: {
                    "created_at": string,"id": string,"key": string,"response": Json | null,"route": string,"staff_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"key": string,"response"?: Json | null,"route": string,"staff_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"key"?: string,"response"?: Json | null,"route"?: string,"staff_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_keys_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"reserved_slugs": {
                  Row: {
                    "slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "slug": string
                  }
                  Update: {
                    "slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reward_claims": {
                  Row: {
                    "cancel_reason": string | null,"code": string,"created_at": string,"given_at": string | null,"given_by": string | null,"given_by_staff": string | null,"id": string,"member_id": string,"status": string,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"code": string,"created_at"?: string,"given_at"?: string | null,"given_by"?: string | null,"given_by_staff"?: string | null,"id"?: string,"member_id": string,"status"?: string,"tenant_id": string,"title": string
                  }
                  Update: {
                    "cancel_reason"?: string | null,"code"?: string,"created_at"?: string,"given_at"?: string | null,"given_by"?: string | null,"given_by_staff"?: string | null,"id"?: string,"member_id"?: string,"status"?: string,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reward_claims_given_by_staff_fk"
      columns: ["tenant_id","given_by_staff"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "reward_claims_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reward_claims_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"shop_activity": {
                  Row: {
                    "amount": number | null,"at": string,"by": string,"days": number | null,"events": (string)[],"id": string,"kind": string,"minutes": number | null,"note": string | null,"reason": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"at"?: string,"by": string,"days"?: number | null,"events"?: (string)[],"id"?: string,"kind": string,"minutes"?: number | null,"note"?: string | null,"reason"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "amount"?: number | null,"at"?: string,"by"?: string,"days"?: number | null,"events"?: (string)[],"id"?: string,"kind"?: string,"minutes"?: number | null,"note"?: string | null,"reason"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_activity_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"shop_devices": {
                  Row: {
                    "code_hash": string | null,"created_at": string,"id": string,"kind": string,"last_seen_at": string | null,"link_expires_at": string | null,"link_hash": string | null,"name": string | null,"revoked_at": string | null,"staff_id": string | null,"tenant_id": string,"token_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"last_seen_at"?: string | null,"link_expires_at"?: string | null,"link_hash"?: string | null,"name"?: string | null,"revoked_at"?: string | null,"staff_id"?: string | null,"tenant_id": string,"token_hash"?: string | null
                  }
                  Update: {
                    "code_hash"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"last_seen_at"?: string | null,"link_expires_at"?: string | null,"link_hash"?: string | null,"name"?: string | null,"revoked_at"?: string | null,"staff_id"?: string | null,"tenant_id"?: string,"token_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_devices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shop_devices_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"shop_log": {
                  Row: {
                    "action": string,"amount_after": number | null,"amount_before": number | null,"at": string,"by": string,"id": string,"item_id": string | null,"order_id": string | null,"staff_id": string | null,"subject": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"amount_after"?: number | null,"amount_before"?: number | null,"at"?: string,"by": string,"id"?: string,"item_id"?: string | null,"order_id"?: string | null,"staff_id"?: string | null,"subject"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "action"?: string,"amount_after"?: number | null,"amount_before"?: number | null,"at"?: string,"by"?: string,"id"?: string,"item_id"?: string | null,"order_id"?: string | null,"staff_id"?: string | null,"subject"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_log_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shop_log_tenant_id_item_id_fkey"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "shop_log_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "shop_log_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"shop_settings": {
                  Row: {
                    "address": string | null,"busy_until": string | null,"cashier_limit": string,"cod_max_total": number | null,"days_ahead": number,"delivery_on": boolean,"downpayment_kind": string | null,"downpayment_value": number | null,"facebook_url": string | null,"free_delivery_from": number | null,"google_review_url": string | null,"member_pin_length": number,"messenger_username": string | null,"orders_per_slot": number | null,"paused": boolean,"phone": string | null,"pickup_note": string | null,"pickup_on": boolean,"pin_lat": number | null,"pin_lng": number | null,"prep_minutes": number,"push_reward_ready": boolean,"push_stamp_added": boolean,"show_address": boolean,"slot_minutes": number,"starter_pin": string | null,"take_orders_while_closed": boolean,"tenant_id": string,"updated_at": string,"walk_in_on": boolean,"week_goal": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"busy_until"?: string | null,"cashier_limit"?: string,"cod_max_total"?: number | null,"days_ahead"?: number,"delivery_on"?: boolean,"downpayment_kind"?: string | null,"downpayment_value"?: number | null,"facebook_url"?: string | null,"free_delivery_from"?: number | null,"google_review_url"?: string | null,"member_pin_length"?: number,"messenger_username"?: string | null,"orders_per_slot"?: number | null,"paused"?: boolean,"phone"?: string | null,"pickup_note"?: string | null,"pickup_on"?: boolean,"pin_lat"?: number | null,"pin_lng"?: number | null,"prep_minutes"?: number,"push_reward_ready"?: boolean,"push_stamp_added"?: boolean,"show_address"?: boolean,"slot_minutes"?: number,"starter_pin"?: string | null,"take_orders_while_closed"?: boolean,"tenant_id": string,"updated_at"?: string,"walk_in_on"?: boolean,"week_goal"?: number | null
                  }
                  Update: {
                    "address"?: string | null,"busy_until"?: string | null,"cashier_limit"?: string,"cod_max_total"?: number | null,"days_ahead"?: number,"delivery_on"?: boolean,"downpayment_kind"?: string | null,"downpayment_value"?: number | null,"facebook_url"?: string | null,"free_delivery_from"?: number | null,"google_review_url"?: string | null,"member_pin_length"?: number,"messenger_username"?: string | null,"orders_per_slot"?: number | null,"paused"?: boolean,"phone"?: string | null,"pickup_note"?: string | null,"pickup_on"?: boolean,"pin_lat"?: number | null,"pin_lng"?: number | null,"prep_minutes"?: number,"push_reward_ready"?: boolean,"push_stamp_added"?: boolean,"show_address"?: boolean,"slot_minutes"?: number,"starter_pin"?: string | null,"take_orders_while_closed"?: boolean,"tenant_id"?: string,"updated_at"?: string,"walk_in_on"?: boolean,"week_goal"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"signup_leads": {
                  Row: {
                    "campaign": string | null,"channel": string,"contacted_at": string | null,"created_at": string,"email": string,"fbc": string | null,"fbp": string | null,"full_name": string | null,"id": string,"phone": string,"shop_kind": string | null,"shop_name": string | null,"tenant_id": string | null,"terms_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign"?: string | null,"channel": string,"contacted_at"?: string | null,"created_at"?: string,"email": string,"fbc"?: string | null,"fbp"?: string | null,"full_name"?: string | null,"id"?: string,"phone": string,"shop_kind"?: string | null,"shop_name"?: string | null,"tenant_id"?: string | null,"terms_version": string
                  }
                  Update: {
                    "campaign"?: string | null,"channel"?: string,"contacted_at"?: string | null,"created_at"?: string,"email"?: string,"fbc"?: string | null,"fbp"?: string | null,"full_name"?: string | null,"id"?: string,"phone"?: string,"shop_kind"?: string | null,"shop_name"?: string | null,"tenant_id"?: string | null,"terms_version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "signup_leads_tenant_fk"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "avatar": Json | null,"created_at": string,"id": string,"name": string | null,"off_at": string | null,"role": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar"?: Json | null,"created_at"?: string,"id"?: string,"name"?: string | null,"off_at"?: string | null,"role"?: string,"tenant_id": string
                  }
                  Update: {
                    "avatar"?: Json | null,"created_at"?: string,"id"?: string,"name"?: string | null,"off_at"?: string | null,"role"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_pins": {
                  Row: {
                    "day_fails": number,"expires_at": string | null,"fails": number,"fails_on": string | null,"kind": string,"locked_until": string | null,"off_at": string | null,"pin_hash": string,"set_at": string,"staff_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day_fails"?: number,"expires_at"?: string | null,"fails"?: number,"fails_on"?: string | null,"kind": string,"locked_until"?: string | null,"off_at"?: string | null,"pin_hash": string,"set_at"?: string,"staff_id": string,"tenant_id": string
                  }
                  Update: {
                    "day_fails"?: number,"expires_at"?: string | null,"fails"?: number,"fails_on"?: string | null,"kind"?: string,"locked_until"?: string | null,"off_at"?: string | null,"pin_hash"?: string,"set_at"?: string,"staff_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_pins_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_pins_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"staff_sessions": {
                  Row: {
                    "created_at": string,"device_id": string,"ended_at": string | null,"expires_at": string,"id": string,"kind": string,"staff_id": string,"tenant_id": string,"token_hash": string,"used_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device_id": string,"ended_at"?: string | null,"expires_at": string,"id"?: string,"kind": string,"staff_id": string,"tenant_id": string,"token_hash": string,"used_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"device_id"?: string,"ended_at"?: string | null,"expires_at"?: string,"id"?: string,"kind"?: string,"staff_id"?: string,"tenant_id"?: string,"token_hash"?: string,"used_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_sessions_tenant_id_device_id_fkey"
      columns: ["tenant_id","device_id"]
isOneToOne: false
      referencedRelation: "shop_devices"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "staff_sessions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_sessions_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"stamp_cards": {
                  Row: {
                    "max_earned": number | null,"min_order_total": number,"one_per_customer": boolean,"period": string | null,"pesos_per_point": number | null,"points_per_stamp": number,"quantity_left": number | null,"quantity_total": number | null,"reward_amount": number | null,"reward_description": string | null,"reward_item_id": string | null,"reward_kind": string,"reward_media_id": string | null,"reward_title": string,"reward_variant_id": string | null,"stamps_needed": number,"status": string,"tenant_id": string,"unit": string,"updated_at": string,"welcome_stamps": number
                  }
                  ComputedFields: never
                  Insert: {
                    "max_earned"?: number | null,"min_order_total"?: number,"one_per_customer"?: boolean,"period"?: string | null,"pesos_per_point"?: number | null,"points_per_stamp"?: number,"quantity_left"?: number | null,"quantity_total"?: number | null,"reward_amount"?: number | null,"reward_description"?: string | null,"reward_item_id"?: string | null,"reward_kind": string,"reward_media_id"?: string | null,"reward_title": string,"reward_variant_id"?: string | null,"stamps_needed"?: number,"status"?: string,"tenant_id": string,"unit"?: string,"updated_at"?: string,"welcome_stamps"?: number
                  }
                  Update: {
                    "max_earned"?: number | null,"min_order_total"?: number,"one_per_customer"?: boolean,"period"?: string | null,"pesos_per_point"?: number | null,"points_per_stamp"?: number,"quantity_left"?: number | null,"quantity_total"?: number | null,"reward_amount"?: number | null,"reward_description"?: string | null,"reward_item_id"?: string | null,"reward_kind"?: string,"reward_media_id"?: string | null,"reward_title"?: string,"reward_variant_id"?: string | null,"stamps_needed"?: number,"status"?: string,"tenant_id"?: string,"unit"?: string,"updated_at"?: string,"welcome_stamps"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stamp_cards_reward_item_fk"
      columns: ["tenant_id","reward_item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stamp_cards_reward_variant_fk"
      columns: ["tenant_id","reward_item_id","reward_variant_id"]
isOneToOne: false
      referencedRelation: "item_variants"
      referencedColumns: ["tenant_id","item_id","id"]
    },{
      foreignKeyName: "stamp_cards_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stamp_cards_tenant_id_reward_media_id_fkey"
      columns: ["tenant_id","reward_media_id"]
isOneToOne: false
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"stamp_entries": {
                  Row: {
                    "by_user_id": string | null,"claim_id": string | null,"client_key": string | null,"created_at": string,"delta": number,"id": string,"kind": string,"member_id": string,"order_id": string | null,"private_note": string | null,"reason_category": string | null,"staff_id": string | null,"tenant_id": string,"undoes_id": string | null,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "by_user_id"?: string | null,"claim_id"?: string | null,"client_key"?: string | null,"created_at"?: string,"delta": number,"id"?: string,"kind": string,"member_id": string,"order_id"?: string | null,"private_note"?: string | null,"reason_category"?: string | null,"staff_id"?: string | null,"tenant_id": string,"undoes_id"?: string | null,"unit"?: string
                  }
                  Update: {
                    "by_user_id"?: string | null,"claim_id"?: string | null,"client_key"?: string | null,"created_at"?: string,"delta"?: number,"id"?: string,"kind"?: string,"member_id"?: string,"order_id"?: string | null,"private_note"?: string | null,"reason_category"?: string | null,"staff_id"?: string | null,"tenant_id"?: string,"undoes_id"?: string | null,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stamp_entries_staff_fk"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stamp_entries_tenant_id_claim_id_fkey"
      columns: ["tenant_id","claim_id"]
isOneToOne: false
      referencedRelation: "reward_claims"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stamp_entries_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stamp_entries_tenant_id_member_id_fkey"
      columns: ["tenant_id","member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stamp_entries_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stamp_entries_tenant_id_undoes_id_fkey"
      columns: ["tenant_id","undoes_id"]
isOneToOne: false
      referencedRelation: "stamp_entries"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"stock_moves": {
                  Row: {
                    "at": string,"available_after": number,"by": string | null,"delta": number,"id": string,"kind": string,"order_id": string | null,"staff_id": string | null,"tenant_id": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"available_after": number,"by"?: string | null,"delta": number,"id"?: string,"kind": string,"order_id"?: string | null,"staff_id"?: string | null,"tenant_id": string,"variant_id": string
                  }
                  Update: {
                    "at"?: string,"available_after"?: number,"by"?: string | null,"delta"?: number,"id"?: string,"kind"?: string,"order_id"?: string | null,"staff_id"?: string | null,"tenant_id"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_moves_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_moves_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stock_moves_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "stock_moves_tenant_id_variant_id_fkey"
      columns: ["tenant_id","variant_id"]
isOneToOne: false
      referencedRelation: "stock_units"
      referencedColumns: ["tenant_id","variant_id"]
    }
                  ]
                },"stock_units": {
                  Row: {
                    "available": number,"counting": boolean,"tenant_id": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "available"?: number,"counting"?: boolean,"tenant_id": string,"variant_id": string
                  }
                  Update: {
                    "available"?: number,"counting"?: boolean,"tenant_id"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_units_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_units_tenant_id_variant_id_fkey"
      columns: ["tenant_id","variant_id"]
isOneToOne: false
      referencedRelation: "item_variants"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"storefront_content": {
                  Row: {
                    "draft": NonNullable<Json>,"draft_version": number,"published": NonNullable<Json>,"published_at": string | null,"published_version": number,"saved_at": string | null,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "draft": NonNullable<Json>,"draft_version"?: number,"published": NonNullable<Json>,"published_at"?: string | null,"published_version"?: number,"saved_at"?: string | null,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "draft"?: NonNullable<Json>,"draft_version"?: number,"published"?: NonNullable<Json>,"published_at"?: string | null,"published_version"?: number,"saved_at"?: string | null,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "storefront_content_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"storefront_media": {
                  Row: {
                    "media_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "media_id": string,"tenant_id": string
                  }
                  Update: {
                    "media_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "storefront_media_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "storefront_media_tenant_id_media_id_fkey"
      columns: ["tenant_id","media_id"]
isOneToOne: true
      referencedRelation: "media_files"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"support_sessions": {
                  Row: {
                    "admin_user_id": string,"ended_at": string | null,"ends_at": string,"id": string,"reason": string,"started_at": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_user_id": string,"ended_at"?: string | null,"ends_at": string,"id"?: string,"reason": string,"started_at"?: string,"tenant_id": string
                  }
                  Update: {
                    "admin_user_id"?: string,"ended_at"?: string | null,"ends_at"?: string,"id"?: string,"reason"?: string,"started_at"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_sessions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"team_link_emails": {
                  Row: {
                    "id": string,"sent_at": string,"staff_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"sent_at"?: string,"staff_id": string,"tenant_id": string
                  }
                  Update: {
                    "id"?: string,"sent_at"?: string,"staff_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_link_emails_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_link_emails_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tenant_members": {
                  Row: {
                    "created_at": string,"notify_email": string | null,"notify_new_order": boolean,"notify_payment_to_check": boolean,"notify_plan_payment": boolean,"notify_storage": boolean,"role": string,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"notify_email"?: string | null,"notify_new_order"?: boolean,"notify_payment_to_check"?: boolean,"notify_plan_payment"?: boolean,"notify_storage"?: boolean,"role"?: string,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"notify_email"?: string | null,"notify_new_order"?: boolean,"notify_payment_to_check"?: boolean,"notify_plan_payment"?: boolean,"notify_storage"?: boolean,"role"?: string,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_members_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_old_slugs": {
                  Row: {
                    "replaced_at": string,"slug": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "replaced_at"?: string,"slug": string,"tenant_id": string
                  }
                  Update: {
                    "replaced_at"?: string,"slug"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_old_slugs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "asked_at": string | null,"campaign": string | null,"channel": string,"city": string,"close_reason": string | null,"closed_at": string | null,"closes_on": string | null,"created_at": string,"facebook_page": string | null,"id": string,"is_demo": boolean,"is_test": boolean,"kind": string,"live_at": string | null,"name": string,"next_tier": string | null,"next_tier_from": string | null,"offline_sales": boolean,"paid_until": string | null,"plan_tier": string,"price_monthly": number,"pro_price_monthly": number | null,"reminded_at": string | null,"slug": string,"slug_changed_at": string | null,"stage": string,"storage_limit_bytes": number,"trial_ends_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asked_at"?: string | null,"campaign"?: string | null,"channel"?: string,"city"?: string,"close_reason"?: string | null,"closed_at"?: string | null,"closes_on"?: string | null,"created_at"?: string,"facebook_page"?: string | null,"id"?: string,"is_demo"?: boolean,"is_test"?: boolean,"kind": string,"live_at"?: string | null,"name": string,"next_tier"?: string | null,"next_tier_from"?: string | null,"offline_sales"?: boolean,"paid_until"?: string | null,"plan_tier"?: string,"price_monthly": number,"pro_price_monthly"?: number | null,"reminded_at"?: string | null,"slug": string,"slug_changed_at"?: string | null,"stage"?: string,"storage_limit_bytes"?: number,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "asked_at"?: string | null,"campaign"?: string | null,"channel"?: string,"city"?: string,"close_reason"?: string | null,"closed_at"?: string | null,"closes_on"?: string | null,"created_at"?: string,"facebook_page"?: string | null,"id"?: string,"is_demo"?: boolean,"is_test"?: boolean,"kind"?: string,"live_at"?: string | null,"name"?: string,"next_tier"?: string | null,"next_tier_from"?: string | null,"offline_sales"?: boolean,"paid_until"?: string | null,"plan_tier"?: string,"price_monthly"?: number,"pro_price_monthly"?: number | null,"reminded_at"?: string | null,"slug"?: string,"slug_changed_at"?: string | null,"stage"?: string,"storage_limit_bytes"?: number,"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"track_events": {
                  Row: {
                    "action_source": string,"attempts": number,"caused_by": string,"client_ip": unknown,"client_ua": string | null,"created_at": string,"event_id": string,"event_time": string,"fbtrace_id": string | null,"id": string,"lead_id": string | null,"name": string,"page_url": string | null,"plan_payment_id": string | null,"problem": string | null,"send_after": string,"sent_at": string | null,"status": string,"tenant_id": string | null,"test": boolean,"user_data": NonNullable<Json>,"value": number | null,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_source"?: string,"attempts"?: number,"caused_by"?: string,"client_ip"?: unknown,"client_ua"?: string | null,"created_at"?: string,"event_id": string,"event_time"?: string,"fbtrace_id"?: string | null,"id"?: string,"lead_id"?: string | null,"name": string,"page_url"?: string | null,"plan_payment_id"?: string | null,"problem"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string | null,"test"?: boolean,"user_data"?: NonNullable<Json>,"value"?: number | null,"via": string
                  }
                  Update: {
                    "action_source"?: string,"attempts"?: number,"caused_by"?: string,"client_ip"?: unknown,"client_ua"?: string | null,"created_at"?: string,"event_id"?: string,"event_time"?: string,"fbtrace_id"?: string | null,"id"?: string,"lead_id"?: string | null,"name"?: string,"page_url"?: string | null,"plan_payment_id"?: string | null,"problem"?: string | null,"send_after"?: string,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string | null,"test"?: boolean,"user_data"?: NonNullable<Json>,"value"?: number | null,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "track_events_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "signup_leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "track_events_plan_payment_id_fkey"
      columns: ["plan_payment_id"]
isOneToOne: false
      referencedRelation: "plan_payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "track_events_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"variant_template_values": {
                  Row: {
                    "id": string,"label": string,"sort": number,"template_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"label": string,"sort"?: number,"template_id": string,"tenant_id": string
                  }
                  Update: {
                    "id"?: string,"label"?: string,"sort"?: number,"template_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "variant_template_values_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variant_template_values_tenant_id_template_id_fkey"
      columns: ["tenant_id","template_id"]
isOneToOne: false
      referencedRelation: "variant_templates"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"variant_templates": {
                  Row: {
                    "created_at": string,"id": string,"is_sample": boolean,"name": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_sample"?: boolean,"name": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_sample"?: boolean,"name"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "variant_templates_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"voucher_uses": {
                  Row: {
                    "amount": number,"at": string,"order_id": string,"tenant_id": string,"undone_at": string | null,"voucher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"at"?: string,"order_id": string,"tenant_id": string,"undone_at"?: string | null,"voucher_id": string
                  }
                  Update: {
                    "amount"?: number,"at"?: string,"order_id"?: string,"tenant_id"?: string,"undone_at"?: string | null,"voucher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voucher_uses_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voucher_uses_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "voucher_uses_tenant_id_voucher_id_fkey"
      columns: ["tenant_id","voucher_id"]
isOneToOne: false
      referencedRelation: "vouchers"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"vouchers": {
                  Row: {
                    "amount": number | null,"code": string,"created_at": string,"each_max": number | null,"id": string,"item_id": string | null,"kind": string,"last_day": string | null,"min_order": number,"most": number | null,"off_at": string | null,"percent": number | null,"removed_at": string | null,"tenant_id": string,"title": string,"total_max": number | null,"variant_id": string | null,"who": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"code": string,"created_at"?: string,"each_max"?: number | null,"id"?: string,"item_id"?: string | null,"kind": string,"last_day"?: string | null,"min_order"?: number,"most"?: number | null,"off_at"?: string | null,"percent"?: number | null,"removed_at"?: string | null,"tenant_id": string,"title": string,"total_max"?: number | null,"variant_id"?: string | null,"who"?: string
                  }
                  Update: {
                    "amount"?: number | null,"code"?: string,"created_at"?: string,"each_max"?: number | null,"id"?: string,"item_id"?: string | null,"kind"?: string,"last_day"?: string | null,"min_order"?: number,"most"?: number | null,"off_at"?: string | null,"percent"?: number | null,"removed_at"?: string | null,"tenant_id"?: string,"title"?: string,"total_max"?: number | null,"variant_id"?: string | null,"who"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vouchers_item_fk"
      columns: ["tenant_id","item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "vouchers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vouchers_variant_fk"
      columns: ["tenant_id","item_id","variant_id"]
isOneToOne: false
      referencedRelation: "item_variants"
      referencedColumns: ["tenant_id","item_id","id"]
    }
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
