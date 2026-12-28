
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
            "categorias": {
                  Row: {
                    "ativa": boolean,"conta_habitual_id": string | null,"id": string,"nome": string,"ordem": number,"pai_id": string | null,"sistema": boolean,"tipo": Database["public"]['Enums']["tipo_categoria"]
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"conta_habitual_id"?: string | null,"id"?: string,"nome": string,"ordem"?: number,"pai_id"?: string | null,"sistema"?: boolean,"tipo": Database["public"]['Enums']["tipo_categoria"]
                  }
                  Update: {
                    "ativa"?: boolean,"conta_habitual_id"?: string | null,"id"?: string,"nome"?: string,"ordem"?: number,"pai_id"?: string | null,"sistema"?: boolean,"tipo"?: Database["public"]['Enums']["tipo_categoria"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "categorias_conta_habitual_fk"
      columns: ["conta_habitual_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_pai_id_fkey"
      columns: ["pai_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"contas": {
                  Row: {
                    "ativa": boolean,"conta_pagamento_id": string | null,"criado_em": string,"dia_fechamento": number | null,"dia_vencimento": number | null,"id": string,"instituicao": string | null,"nome": string,"tipo": Database["public"]['Enums']["tipo_conta"],"tipo_aplicacao": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"conta_pagamento_id"?: string | null,"criado_em"?: string,"dia_fechamento"?: number | null,"dia_vencimento"?: number | null,"id"?: string,"instituicao"?: string | null,"nome": string,"tipo": Database["public"]['Enums']["tipo_conta"],"tipo_aplicacao"?: string | null
                  }
                  Update: {
                    "ativa"?: boolean,"conta_pagamento_id"?: string | null,"criado_em"?: string,"dia_fechamento"?: number | null,"dia_vencimento"?: number | null,"id"?: string,"instituicao"?: string | null,"nome"?: string,"tipo"?: Database["public"]['Enums']["tipo_conta"],"tipo_aplicacao"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contas_conta_pagamento_id_fkey"
      columns: ["conta_pagamento_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    }
                  ]
                },"faturas": {
                  Row: {
                    "cartao_id": string,"data_fechamento": string,"data_vencimento": string,"id": string,"mes_referencia": string,"total_arquivo_centavos": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cartao_id": string,"data_fechamento": string,"data_vencimento": string,"id"?: string,"mes_referencia": string,"total_arquivo_centavos"?: number | null
                  }
                  Update: {
                    "cartao_id"?: string,"data_fechamento"?: string,"data_vencimento"?: string,"id"?: string,"mes_referencia"?: string,"total_arquivo_centavos"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "faturas_cartao_id_fkey"
      columns: ["cartao_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    }
                  ]
                },"importacao_itens": {
                  Row: {
                    "categoria_id": string | null,"categoria_sugerida_id": string | null,"confianca": number | null,"data": string,"decisao": string | null,"descricao_original": string,"destino_conta_id": string | null,"duplicata_de_id": string | null,"estabelecimento": string | null,"id": string,"id_externo": string | null,"importacao_id": string,"lancamento_id": string | null,"ordem": number,"origem_sugestao": string | null,"parcela_numero": number | null,"parcela_total": number | null,"parcelamento_existente_id": string | null,"tipo": string | null,"tipo_sugerido": string | null,"valor_centavos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id"?: string | null,"categoria_sugerida_id"?: string | null,"confianca"?: number | null,"data": string,"decisao"?: string | null,"descricao_original": string,"destino_conta_id"?: string | null,"duplicata_de_id"?: string | null,"estabelecimento"?: string | null,"id"?: string,"id_externo"?: string | null,"importacao_id": string,"lancamento_id"?: string | null,"ordem"?: number,"origem_sugestao"?: string | null,"parcela_numero"?: number | null,"parcela_total"?: number | null,"parcelamento_existente_id"?: string | null,"tipo"?: string | null,"tipo_sugerido"?: string | null,"valor_centavos": number
                  }
                  Update: {
                    "categoria_id"?: string | null,"categoria_sugerida_id"?: string | null,"confianca"?: number | null,"data"?: string,"decisao"?: string | null,"descricao_original"?: string,"destino_conta_id"?: string | null,"duplicata_de_id"?: string | null,"estabelecimento"?: string | null,"id"?: string,"id_externo"?: string | null,"importacao_id"?: string,"lancamento_id"?: string | null,"ordem"?: number,"origem_sugestao"?: string | null,"parcela_numero"?: number | null,"parcela_total"?: number | null,"parcelamento_existente_id"?: string | null,"tipo"?: string | null,"tipo_sugerido"?: string | null,"valor_centavos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "importacao_itens_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacao_itens_categoria_sugerida_id_fkey"
      columns: ["categoria_sugerida_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacao_itens_destino_conta_id_fkey"
      columns: ["destino_conta_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacao_itens_duplicata_de_id_fkey"
      columns: ["duplicata_de_id"]
isOneToOne: false
      referencedRelation: "lancamentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacao_itens_importacao_id_fkey"
      columns: ["importacao_id"]
isOneToOne: false
      referencedRelation: "importacoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacao_itens_lancamento_id_fkey"
      columns: ["lancamento_id"]
isOneToOne: false
      referencedRelation: "lancamentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacao_itens_parcelamento_existente_id_fkey"
      columns: ["parcelamento_existente_id"]
isOneToOne: false
      referencedRelation: "parcelamentos"
      referencedColumns: ["id"]
    }
                  ]
                },"importacoes": {
                  Row: {
                    "arquivo_nome": string,"aviso": string | null,"conta_id": string,"criado_em": string,"fatura_id": string | null,"formato": string,"id": string,"instituicao": string,"status": string,"total_arquivo_centavos": number | null,"usou_llm": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "arquivo_nome": string,"aviso"?: string | null,"conta_id": string,"criado_em"?: string,"fatura_id"?: string | null,"formato": string,"id"?: string,"instituicao": string,"status"?: string,"total_arquivo_centavos"?: number | null,"usou_llm"?: boolean
                  }
                  Update: {
                    "arquivo_nome"?: string,"aviso"?: string | null,"conta_id"?: string,"criado_em"?: string,"fatura_id"?: string | null,"formato"?: string,"id"?: string,"instituicao"?: string,"status"?: string,"total_arquivo_centavos"?: number | null,"usou_llm"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "importacoes_conta_id_fkey"
      columns: ["conta_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importacoes_fatura_id_fkey"
      columns: ["fatura_id"]
isOneToOne: false
      referencedRelation: "faturas"
      referencedColumns: ["id"]
    }
                  ]
                },"lancamentos": {
                  Row: {
                    "atualizado_em": string,"categoria_id": string | null,"conta_id": string,"criado_em": string,"data": string,"descricao": string,"descricao_original": string | null,"editado_manualmente": boolean,"estabelecimento": string | null,"fatura_id": string | null,"id": string,"id_externo": string | null,"importacao_id": string | null,"natureza": Database["public"]['Enums']["natureza"],"parcela_numero": number | null,"parcelamento_id": string | null,"recorrencia_id": string | null,"recorrencia_mes": string | null,"status": Database["public"]['Enums']["status_lancamento"],"transferencia_id": string | null,"valor_centavos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"categoria_id"?: string | null,"conta_id": string,"criado_em"?: string,"data": string,"descricao": string,"descricao_original"?: string | null,"editado_manualmente"?: boolean,"estabelecimento"?: string | null,"fatura_id"?: string | null,"id"?: string,"id_externo"?: string | null,"importacao_id"?: string | null,"natureza": Database["public"]['Enums']["natureza"],"parcela_numero"?: number | null,"parcelamento_id"?: string | null,"recorrencia_id"?: string | null,"recorrencia_mes"?: string | null,"status"?: Database["public"]['Enums']["status_lancamento"],"transferencia_id"?: string | null,"valor_centavos": number
                  }
                  Update: {
                    "atualizado_em"?: string,"categoria_id"?: string | null,"conta_id"?: string,"criado_em"?: string,"data"?: string,"descricao"?: string,"descricao_original"?: string | null,"editado_manualmente"?: boolean,"estabelecimento"?: string | null,"fatura_id"?: string | null,"id"?: string,"id_externo"?: string | null,"importacao_id"?: string | null,"natureza"?: Database["public"]['Enums']["natureza"],"parcela_numero"?: number | null,"parcelamento_id"?: string | null,"recorrencia_id"?: string | null,"recorrencia_mes"?: string | null,"status"?: Database["public"]['Enums']["status_lancamento"],"transferencia_id"?: string | null,"valor_centavos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lancamentos_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lancamentos_conta_id_fkey"
      columns: ["conta_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lancamentos_fatura_id_fkey"
      columns: ["fatura_id"]
isOneToOne: false
      referencedRelation: "faturas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lancamentos_importacao_id_fkey"
      columns: ["importacao_id"]
isOneToOne: false
      referencedRelation: "importacoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lancamentos_parcelamento_id_fkey"
      columns: ["parcelamento_id"]
isOneToOne: false
      referencedRelation: "parcelamentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lancamentos_recorrencia_id_fkey"
      columns: ["recorrencia_id"]
isOneToOne: false
      referencedRelation: "recorrencias"
      referencedColumns: ["id"]
    }
                  ]
                },"orcamentos": {
                  Row: {
                    "a_partir_de": string,"categoria_id": string,"valor_centavos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "a_partir_de": string,"categoria_id": string,"valor_centavos": number
                  }
                  Update: {
                    "a_partir_de"?: string,"categoria_id"?: string,"valor_centavos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "orcamentos_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"parcelamentos": {
                  Row: {
                    "cartao_id": string,"categoria_id": string | null,"data_compra": string,"descricao": string,"id": string,"total_parcelas": number,"valor_total_centavos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cartao_id": string,"categoria_id"?: string | null,"data_compra": string,"descricao": string,"id"?: string,"total_parcelas": number,"valor_total_centavos": number
                  }
                  Update: {
                    "cartao_id"?: string,"categoria_id"?: string | null,"data_compra"?: string,"descricao"?: string,"id"?: string,"total_parcelas"?: number,"valor_total_centavos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "parcelamentos_cartao_id_fkey"
      columns: ["cartao_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parcelamentos_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"recorrencia_valores": {
                  Row: {
                    "a_partir_de": string,"recorrencia_id": string,"valor_centavos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "a_partir_de": string,"recorrencia_id": string,"valor_centavos": number
                  }
                  Update: {
                    "a_partir_de"?: string,"recorrencia_id"?: string,"valor_centavos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "recorrencia_valores_recorrencia_id_fkey"
      columns: ["recorrencia_id"]
isOneToOne: false
      referencedRelation: "recorrencias"
      referencedColumns: ["id"]
    }
                  ]
                },"recorrencias": {
                  Row: {
                    "categoria_id": string,"conta_id": string,"criado_em": string,"descricao": string,"dia_do_mes": number,"fim_mes": string | null,"id": string,"inicio_mes": string,"natureza": Database["public"]['Enums']["natureza"]
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id": string,"conta_id": string,"criado_em"?: string,"descricao": string,"dia_do_mes": number,"fim_mes"?: string | null,"id"?: string,"inicio_mes": string,"natureza": Database["public"]['Enums']["natureza"]
                  }
                  Update: {
                    "categoria_id"?: string,"conta_id"?: string,"criado_em"?: string,"descricao"?: string,"dia_do_mes"?: number,"fim_mes"?: string | null,"id"?: string,"inicio_mes"?: string,"natureza"?: Database["public"]['Enums']["natureza"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "recorrencias_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recorrencias_conta_id_fkey"
      columns: ["conta_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    }
                  ]
                },"regras_categorizacao": {
                  Row: {
                    "atualizado_em": string,"categoria_id": string,"estabelecimento": string,"usos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"categoria_id": string,"estabelecimento": string,"usos"?: number
                  }
                  Update: {
                    "atualizado_em"?: string,"categoria_id"?: string,"estabelecimento"?: string,"usos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "regras_categorizacao_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"saldos_informados": {
                  Row: {
                    "conta_id": string,"data": string,"id": string,"saldo_centavos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "conta_id": string,"data": string,"id"?: string,"saldo_centavos": number
                  }
                  Update: {
                    "conta_id"?: string,"data"?: string,"id"?: string,"saldo_centavos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "saldos_informados_conta_id_fkey"
      columns: ["conta_id"]
isOneToOne: false
      referencedRelation: "contas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "primeiro_dia":
{ Args: { "d": string }; Returns: boolean
                           }
          }
          Enums: {
            "natureza": "despesa"|"receita"|"transferencia","status_lancamento": "previsto"|"confirmado","tipo_categoria": "despesa"|"receita"|"investimento","tipo_conta": "corrente"|"cartao"|"investimento"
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
            "natureza": ["despesa", "receita", "transferencia"],"status_lancamento": ["previsto", "confirmado"],"tipo_categoria": ["despesa", "receita", "investimento"],"tipo_conta": ["corrente", "cartao", "investimento"]
          }
        }
} as const
