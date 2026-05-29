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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      animais: {
        Row: {
          brinco: string
          categoria: string | null
          created_at: string
          dados_extra: Json
          data_nascimento: string | null
          fazenda_id: string
          foto_url: string | null
          id: string
          lote_id: string | null
          observacao: string | null
          peso_atual: number | null
          peso_nascimento: number | null
          raca: string | null
          rfid_brinco: string | null
          sexo: Database["public"]["Enums"]["animal_sexo"]
          status: Database["public"]["Enums"]["animal_status"]
          updated_at: string
        }
        Insert: {
          brinco: string
          categoria?: string | null
          created_at?: string
          dados_extra?: Json
          data_nascimento?: string | null
          fazenda_id: string
          foto_url?: string | null
          id?: string
          lote_id?: string | null
          observacao?: string | null
          peso_atual?: number | null
          peso_nascimento?: number | null
          raca?: string | null
          rfid_brinco?: string | null
          sexo?: Database["public"]["Enums"]["animal_sexo"]
          status?: Database["public"]["Enums"]["animal_status"]
          updated_at?: string
        }
        Update: {
          brinco?: string
          categoria?: string | null
          created_at?: string
          dados_extra?: Json
          data_nascimento?: string | null
          fazenda_id?: string
          foto_url?: string | null
          id?: string
          lote_id?: string | null
          observacao?: string | null
          peso_atual?: number | null
          peso_nascimento?: number | null
          raca?: string | null
          rfid_brinco?: string | null
          sexo?: Database["public"]["Enums"]["animal_sexo"]
          status?: Database["public"]["Enums"]["animal_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "animais_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "animais_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
        ]
      }
      aplicacoes_sanitarias: {
        Row: {
          animais_ids: string[]
          brincos_resumo: string | null
          carencia_dias: number
          categoria: string | null
          created_at: string
          created_by: string | null
          custo_por_animal: number
          custo_total: number
          custo_unitario: number
          data: string
          dose_por_animal: number
          fazenda_id: string
          id: string
          observacao: string | null
          produto_id: string | null
          produto_nome: string
          proxima_aplicacao: string | null
          qtd_animais: number
          ref_custo_id: string | null
          status: string
          total_consumido: number
          unidade: Database["public"]["Enums"]["unidade_sanitaria"]
          updated_at: string
        }
        Insert: {
          animais_ids?: string[]
          brincos_resumo?: string | null
          carencia_dias?: number
          categoria?: string | null
          created_at?: string
          created_by?: string | null
          custo_por_animal?: number
          custo_total?: number
          custo_unitario?: number
          data?: string
          dose_por_animal?: number
          fazenda_id: string
          id?: string
          observacao?: string | null
          produto_id?: string | null
          produto_nome: string
          proxima_aplicacao?: string | null
          qtd_animais?: number
          ref_custo_id?: string | null
          status?: string
          total_consumido?: number
          unidade?: Database["public"]["Enums"]["unidade_sanitaria"]
          updated_at?: string
        }
        Update: {
          animais_ids?: string[]
          brincos_resumo?: string | null
          carencia_dias?: number
          categoria?: string | null
          created_at?: string
          created_by?: string | null
          custo_por_animal?: number
          custo_total?: number
          custo_unitario?: number
          data?: string
          dose_por_animal?: number
          fazenda_id?: string
          id?: string
          observacao?: string | null
          produto_id?: string | null
          produto_nome?: string
          proxima_aplicacao?: string | null
          qtd_animais?: number
          ref_custo_id?: string | null
          status?: string
          total_consumido?: number
          unidade?: Database["public"]["Enums"]["unidade_sanitaria"]
          updated_at?: string
        }
        Relationships: []
      }
      categorias: {
        Row: {
          cor: string | null
          created_at: string
          fazenda_id: string
          icone: string | null
          id: string
          is_padrao: boolean
          nome: string
          tipo: Database["public"]["Enums"]["categoria_tipo"]
        }
        Insert: {
          cor?: string | null
          created_at?: string
          fazenda_id: string
          icone?: string | null
          id?: string
          is_padrao?: boolean
          nome: string
          tipo: Database["public"]["Enums"]["categoria_tipo"]
        }
        Update: {
          cor?: string | null
          created_at?: string
          fazenda_id?: string
          icone?: string | null
          id?: string
          is_padrao?: boolean
          nome?: string
          tipo?: Database["public"]["Enums"]["categoria_tipo"]
        }
        Relationships: [
          {
            foreignKeyName: "categorias_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      coberturas: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          data_diagnostico: string | null
          data_prevista_parto: string | null
          fazenda_id: string
          id: string
          matriz_id: string
          observacao: string | null
          status: Database["public"]["Enums"]["cobertura_status"]
          tipo: Database["public"]["Enums"]["cobertura_tipo"]
          touro_identificacao: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          data_diagnostico?: string | null
          data_prevista_parto?: string | null
          fazenda_id: string
          id?: string
          matriz_id: string
          observacao?: string | null
          status?: Database["public"]["Enums"]["cobertura_status"]
          tipo?: Database["public"]["Enums"]["cobertura_tipo"]
          touro_identificacao?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          data_diagnostico?: string | null
          data_prevista_parto?: string | null
          fazenda_id?: string
          id?: string
          matriz_id?: string
          observacao?: string | null
          status?: Database["public"]["Enums"]["cobertura_status"]
          tipo?: Database["public"]["Enums"]["cobertura_tipo"]
          touro_identificacao?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      compra_insumo_itens: {
        Row: {
          categoria: string | null
          compra_id: string
          id: string
          preco_total: number
          preco_unitario: number
          produto_id: string
          produto_nome: string
          quantidade: number
          unidade: Database["public"]["Enums"]["unidade_insumo"]
        }
        Insert: {
          categoria?: string | null
          compra_id: string
          id?: string
          preco_total?: number
          preco_unitario?: number
          produto_id: string
          produto_nome: string
          quantidade: number
          unidade: Database["public"]["Enums"]["unidade_insumo"]
        }
        Update: {
          categoria?: string | null
          compra_id?: string
          id?: string
          preco_total?: number
          preco_unitario?: number
          produto_id?: string
          produto_nome?: string
          quantidade?: number
          unidade?: Database["public"]["Enums"]["unidade_insumo"]
        }
        Relationships: [
          {
            foreignKeyName: "compra_insumo_itens_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras_insumo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compra_insumo_itens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos_insumo"
            referencedColumns: ["id"]
          },
        ]
      }
      compras_insumo: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          fazenda_id: string
          fornecedor_id: string | null
          fornecedor_nome: string | null
          id: string
          numero_nf: string | null
          observacao: string | null
          ref_custo_id: string | null
          valor_total: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          fazenda_id: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          numero_nf?: string | null
          observacao?: string | null
          ref_custo_id?: string | null
          valor_total?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          fazenda_id?: string
          fornecedor_id?: string | null
          fornecedor_nome?: string | null
          id?: string
          numero_nf?: string | null
          observacao?: string | null
          ref_custo_id?: string | null
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "compras_insumo_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      custos: {
        Row: {
          categoria_id: string | null
          categoria_nome: string | null
          created_at: string
          data: string
          descricao: string
          fazenda_id: string
          fornecedor: string | null
          fornecedor_id: string | null
          id: string
          lote_id: string | null
          observacao: string | null
          ref_compra_insumo_id: string | null
          updated_at: string
          valor: number
        }
        Insert: {
          categoria_id?: string | null
          categoria_nome?: string | null
          created_at?: string
          data?: string
          descricao: string
          fazenda_id: string
          fornecedor?: string | null
          fornecedor_id?: string | null
          id?: string
          lote_id?: string | null
          observacao?: string | null
          ref_compra_insumo_id?: string | null
          updated_at?: string
          valor?: number
        }
        Update: {
          categoria_id?: string | null
          categoria_nome?: string | null
          created_at?: string
          data?: string
          descricao?: string
          fazenda_id?: string
          fornecedor?: string | null
          fornecedor_id?: string | null
          id?: string
          lote_id?: string | null
          observacao?: string | null
          ref_compra_insumo_id?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "custos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custos_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custos_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custos_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custos_ref_compra_insumo_id_fkey"
            columns: ["ref_compra_insumo_id"]
            isOneToOne: false
            referencedRelation: "compras_insumo"
            referencedColumns: ["id"]
          },
        ]
      }
      fazenda_membros: {
        Row: {
          created_at: string
          fazenda_id: string
          id: string
          role: Database["public"]["Enums"]["fazenda_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          fazenda_id: string
          id?: string
          role?: Database["public"]["Enums"]["fazenda_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          fazenda_id?: string
          id?: string
          role?: Database["public"]["Enums"]["fazenda_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fazenda_membros_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      fazendas: {
        Row: {
          area_ha: number | null
          created_at: string
          id: string
          municipio: string | null
          nome: string
          observacao: string | null
          owner_id: string
          uf: string | null
          updated_at: string
        }
        Insert: {
          area_ha?: number | null
          created_at?: string
          id?: string
          municipio?: string | null
          nome: string
          observacao?: string | null
          owner_id: string
          uf?: string | null
          updated_at?: string
        }
        Update: {
          area_ha?: number | null
          created_at?: string
          id?: string
          municipio?: string | null
          nome?: string
          observacao?: string | null
          owner_id?: string
          uf?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fornecedores: {
        Row: {
          ativo: boolean
          cidade: string | null
          created_at: string
          documento: string | null
          email: string | null
          fazenda_id: string
          id: string
          nome: string
          observacao: string | null
          telefone: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          cidade?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          fazenda_id: string
          id?: string
          nome: string
          observacao?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cidade?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          fazenda_id?: string
          id?: string
          nome?: string
          observacao?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      lotes: {
        Row: {
          ativo: boolean
          cor: string | null
          created_at: string
          descricao: string | null
          fazenda_id: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          created_at?: string
          descricao?: string | null
          fazenda_id: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          created_at?: string
          descricao?: string | null
          fazenda_id?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lotes_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      movimentacoes_estoque: {
        Row: {
          created_at: string
          created_by: string | null
          custo_total: number
          data: string
          dose_por_animal: number | null
          fazenda_id: string
          id: string
          observacao: string | null
          produto_id: string
          qtd_animais: number | null
          quantidade: number
          ref_aplicacao_id: string | null
          ref_custo_id: string | null
          tipo: Database["public"]["Enums"]["tipo_movimentacao_estoque"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          custo_total?: number
          data?: string
          dose_por_animal?: number | null
          fazenda_id: string
          id?: string
          observacao?: string | null
          produto_id: string
          qtd_animais?: number | null
          quantidade: number
          ref_aplicacao_id?: string | null
          ref_custo_id?: string | null
          tipo: Database["public"]["Enums"]["tipo_movimentacao_estoque"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          custo_total?: number
          data?: string
          dose_por_animal?: number | null
          fazenda_id?: string
          id?: string
          observacao?: string | null
          produto_id?: string
          qtd_animais?: number | null
          quantidade?: number
          ref_aplicacao_id?: string | null
          ref_custo_id?: string | null
          tipo?: Database["public"]["Enums"]["tipo_movimentacao_estoque"]
        }
        Relationships: []
      }
      movimentacoes_insumo: {
        Row: {
          created_at: string
          created_by: string | null
          custo_total: number
          data: string
          fazenda_id: string
          id: string
          observacao: string | null
          produto_id: string
          quantidade: number
          ref_compra_id: string | null
          ref_custo_id: string | null
          tipo: Database["public"]["Enums"]["tipo_movimentacao_insumo"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          custo_total?: number
          data?: string
          fazenda_id: string
          id?: string
          observacao?: string | null
          produto_id: string
          quantidade: number
          ref_compra_id?: string | null
          ref_custo_id?: string | null
          tipo: Database["public"]["Enums"]["tipo_movimentacao_insumo"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          custo_total?: number
          data?: string
          fazenda_id?: string
          id?: string
          observacao?: string | null
          produto_id?: string
          quantidade?: number
          ref_compra_id?: string | null
          ref_custo_id?: string | null
          tipo?: Database["public"]["Enums"]["tipo_movimentacao_insumo"]
        }
        Relationships: [
          {
            foreignKeyName: "movimentacoes_insumo_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos_insumo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_insumo_ref_compra_id_fkey"
            columns: ["ref_compra_id"]
            isOneToOne: false
            referencedRelation: "compras_insumo"
            referencedColumns: ["id"]
          },
        ]
      }
      notificacoes: {
        Row: {
          aviso_key: string
          categoria: string
          created_at: string
          descricao: string | null
          dia: string
          fazenda_id: string
          id: string
          lida_por: string[]
          link: string | null
          qtd: number | null
          severidade: string
          titulo: string
        }
        Insert: {
          aviso_key: string
          categoria: string
          created_at?: string
          descricao?: string | null
          dia?: string
          fazenda_id: string
          id?: string
          lida_por?: string[]
          link?: string | null
          qtd?: number | null
          severidade: string
          titulo: string
        }
        Update: {
          aviso_key?: string
          categoria?: string
          created_at?: string
          descricao?: string | null
          dia?: string
          fazenda_id?: string
          id?: string
          lida_por?: string[]
          link?: string | null
          qtd?: number | null
          severidade?: string
          titulo?: string
        }
        Relationships: []
      }
      pesagens: {
        Row: {
          animal_id: string
          created_at: string
          data: string
          fazenda_id: string
          id: string
          observacao: string | null
          peso: number
        }
        Insert: {
          animal_id: string
          created_at?: string
          data?: string
          fazenda_id: string
          id?: string
          observacao?: string | null
          peso: number
        }
        Update: {
          animal_id?: string
          created_at?: string
          data?: string
          fazenda_id?: string
          id?: string
          observacao?: string | null
          peso?: number
        }
        Relationships: [
          {
            foreignKeyName: "pesagens_animal_id_fkey"
            columns: ["animal_id"]
            isOneToOne: false
            referencedRelation: "animais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pesagens_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
      produtos_insumo: {
        Row: {
          ativo: boolean
          categoria: string
          codigo: string | null
          created_at: string
          estoque_minimo: number
          fazenda_id: string
          id: string
          nome: string
          observacao: string | null
          saldo_atual: number
          unidade: Database["public"]["Enums"]["unidade_insumo"]
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          categoria?: string
          codigo?: string | null
          created_at?: string
          estoque_minimo?: number
          fazenda_id: string
          id?: string
          nome: string
          observacao?: string | null
          saldo_atual?: number
          unidade?: Database["public"]["Enums"]["unidade_insumo"]
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          categoria?: string
          codigo?: string | null
          created_at?: string
          estoque_minimo?: number
          fazenda_id?: string
          id?: string
          nome?: string
          observacao?: string | null
          saldo_atual?: number
          unidade?: Database["public"]["Enums"]["unidade_insumo"]
          updated_at?: string
        }
        Relationships: []
      }
      produtos_sanitarios: {
        Row: {
          ativo: boolean
          categoria: string
          created_at: string
          custo_unitario: number | null
          data_compra: string | null
          fazenda_id: string
          fornecedor: string | null
          id: string
          lote_fabricante: string | null
          nome: string
          observacao: string | null
          preco_embalagem: number
          saldo_atual: number
          unidade: Database["public"]["Enums"]["unidade_sanitaria"]
          updated_at: string
          validade: string | null
          volume_embalagem: number
        }
        Insert: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          custo_unitario?: number | null
          data_compra?: string | null
          fazenda_id: string
          fornecedor?: string | null
          id?: string
          lote_fabricante?: string | null
          nome: string
          observacao?: string | null
          preco_embalagem?: number
          saldo_atual?: number
          unidade?: Database["public"]["Enums"]["unidade_sanitaria"]
          updated_at?: string
          validade?: string | null
          volume_embalagem: number
        }
        Update: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          custo_unitario?: number | null
          data_compra?: string | null
          fazenda_id?: string
          fornecedor?: string | null
          id?: string
          lote_fabricante?: string | null
          nome?: string
          observacao?: string | null
          preco_embalagem?: number
          saldo_atual?: number
          unidade?: Database["public"]["Enums"]["unidade_sanitaria"]
          updated_at?: string
          validade?: string | null
          volume_embalagem?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          fazenda: string | null
          fazenda_atual_id: string | null
          id: string
          nome: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          fazenda?: string | null
          fazenda_atual_id?: string | null
          id: string
          nome?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          fazenda?: string | null
          fazenda_atual_id?: string | null
          id?: string
          nome?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rfid_leituras: {
        Row: {
          animal_id: string | null
          created_at: string
          created_by: string | null
          dados_json: Json
          fazenda_id: string
          gps_lat: number | null
          gps_long: number | null
          id: string
          rfid_brinco: string
          tipo_acao: string
          updated_at: string
        }
        Insert: {
          animal_id?: string | null
          created_at?: string
          created_by?: string | null
          dados_json?: Json
          fazenda_id: string
          gps_lat?: number | null
          gps_long?: number | null
          id?: string
          rfid_brinco: string
          tipo_acao?: string
          updated_at?: string
        }
        Update: {
          animal_id?: string | null
          created_at?: string
          created_by?: string | null
          dados_json?: Json
          fazenda_id?: string
          gps_lat?: number | null
          gps_long?: number | null
          id?: string
          rfid_brinco?: string
          tipo_acao?: string
          updated_at?: string
        }
        Relationships: []
      }
      vacinas: {
        Row: {
          animal_id: string
          carencia_dias: number
          created_at: string
          created_by: string | null
          data: string
          dose: string | null
          fazenda_id: string
          id: string
          lote_produto: string | null
          observacao: string | null
          produto: string
          updated_at: string
        }
        Insert: {
          animal_id: string
          carencia_dias?: number
          created_at?: string
          created_by?: string | null
          data?: string
          dose?: string | null
          fazenda_id: string
          id?: string
          lote_produto?: string | null
          observacao?: string | null
          produto: string
          updated_at?: string
        }
        Update: {
          animal_id?: string
          carencia_dias?: number
          created_at?: string
          created_by?: string | null
          data?: string
          dose?: string | null
          fazenda_id?: string
          id?: string
          lote_produto?: string | null
          observacao?: string | null
          produto?: string
          updated_at?: string
        }
        Relationships: []
      }
      vendas: {
        Row: {
          comprador: string
          created_at: string
          data: string
          fazenda_id: string
          id: string
          observacao: string | null
          peso_total_kg: number
          preco_arroba: number
          qtd_cabecas: number
          updated_at: string
          valor_total: number
        }
        Insert: {
          comprador: string
          created_at?: string
          data?: string
          fazenda_id: string
          id?: string
          observacao?: string | null
          peso_total_kg?: number
          preco_arroba?: number
          qtd_cabecas?: number
          updated_at?: string
          valor_total?: number
        }
        Update: {
          comprador?: string
          created_at?: string
          data?: string
          fazenda_id?: string
          id?: string
          observacao?: string | null
          peso_total_kg?: number
          preco_arroba?: number
          qtd_cabecas?: number
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "vendas_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_fazenda_role: {
        Args: {
          _fazenda_id: string
          _role: Database["public"]["Enums"]["fazenda_role"]
        }
        Returns: boolean
      }
      has_fazenda_role_min: {
        Args: {
          _fazenda_id: string
          _min_role: Database["public"]["Enums"]["fazenda_role"]
        }
        Returns: boolean
      }
      is_fazenda_member: { Args: { _fazenda_id: string }; Returns: boolean }
      popular_fazenda_demo: { Args: { p_user_id: string }; Returns: string }
      registrar_aplicacao_sanitaria: {
        Args: {
          p_animais_ids: string[]
          p_carencia_dias?: number
          p_data?: string
          p_dose_por_animal: number
          p_observacao?: string
          p_produto_id: string
          p_proxima_aplicacao?: string
          p_status?: string
        }
        Returns: string
      }
      registrar_compra_insumo: {
        Args: {
          p_data?: string
          p_fornecedor_id: string
          p_itens?: Json
          p_numero_nf?: string
          p_observacao?: string
        }
        Returns: string
      }
      registrar_compra_sanitaria: {
        Args: {
          p_data?: string
          p_fornecedor?: string
          p_lote?: string
          p_observacao?: string
          p_preco_total: number
          p_produto_id: string
          p_quantidade: number
          p_validade?: string
        }
        Returns: string
      }
      reverter_aplicacao_sanitaria: {
        Args: { p_aplicacao_id: string }
        Returns: undefined
      }
    }
    Enums: {
      animal_sexo: "macho" | "femea"
      animal_status: "ativo" | "vendido" | "morto" | "transferido"
      categoria_tipo: "receita" | "custo"
      cobertura_status: "vazia" | "prenhe" | "parida" | "perdida"
      cobertura_tipo: "monta_natural" | "inseminacao" | "transferencia"
      fazenda_role: "owner" | "gerente" | "vaqueiro" | "leitor"
      tipo_movimentacao_estoque: "entrada" | "saida" | "ajuste" | "descarte"
      tipo_movimentacao_insumo: "entrada" | "saida" | "ajuste"
      unidade_insumo: "kg" | "saco" | "un" | "L" | "ton" | "ml" | "dose"
      unidade_sanitaria: "ml" | "dose"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      animal_sexo: ["macho", "femea"],
      animal_status: ["ativo", "vendido", "morto", "transferido"],
      categoria_tipo: ["receita", "custo"],
      cobertura_status: ["vazia", "prenhe", "parida", "perdida"],
      cobertura_tipo: ["monta_natural", "inseminacao", "transferencia"],
      fazenda_role: ["owner", "gerente", "vaqueiro", "leitor"],
      tipo_movimentacao_estoque: ["entrada", "saida", "ajuste", "descarte"],
      tipo_movimentacao_insumo: ["entrada", "saida", "ajuste"],
      unidade_insumo: ["kg", "saco", "un", "L", "ton", "ml", "dose"],
      unidade_sanitaria: ["ml", "dose"],
    },
  },
} as const
