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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      whatsapp_clicks: {
        Row: {
          id: string
          business_id: string
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          created_at?: string
        }
        Relationships: [{
          foreignKeyName: "whatsapp_clicks_business_id_fkey"
          columns: ["business_id"]
          isOneToOne: false
          referencedRelation: "businesses"
          referencedColumns: ["id"]
        }]
      }
      business_gallery: {
        Row: {
          id: string
          business_id: string
          image_url: string
          caption: string | null
          display_order: number
          storage_path: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          business_id: string
          image_url: string
          caption?: string | null
          display_order: number
          storage_path: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          business_id?: string
          image_url?: string
          caption?: string | null
          display_order?: number
          storage_path?: string
          deleted_at?: string | null
        }
        Relationships: [{
          foreignKeyName: "business_gallery_business_id_fkey"
          columns: ["business_id"]
          isOneToOne: false
          referencedRelation: "businesses"
          referencedColumns: ["id"]
        }]
      }
      businesses: {
        Row: {
          address: string | null
          category_id: string
          cover_image: string | null
          created_at: string | null
          id: string
          instagram_url: string | null
          latitude: number | null
          location: unknown | null
          delivery_zones: string[]
          modality: "PHYSICAL" | "HYBRID" | "ONLINE"
          logo_image: string | null
          longitude: number | null
          name: string
          owner_id: string
          slug: string
          status: Database["public"]["Enums"]["business_status"] | null
          story: string
          tagline: string
          updated_at: string | null
          views_count: number | null
          whatsapp: string
        }
        Insert: {
          address?: string | null
          category_id: string
          cover_image?: string | null
          created_at?: string | null
          id?: string
          instagram_url?: string | null
          latitude?: number | null
          location?: unknown | null
          delivery_zones?: string[]
          modality?: "PHYSICAL" | "HYBRID" | "ONLINE"
          logo_image?: string | null
          longitude?: number | null
          name: string
          owner_id: string
          slug: string
          status?: Database["public"]["Enums"]["business_status"] | null
          story: string
          tagline: string
          updated_at?: string | null
          views_count?: number | null
          whatsapp: string
        }
        Update: {
          address?: string | null
          category_id?: string
          cover_image?: string | null
          created_at?: string | null
          id?: string
          instagram_url?: string | null
          latitude?: number | null
          location?: unknown | null
          delivery_zones?: string[]
          modality?: "PHYSICAL" | "HYBRID" | "ONLINE"
          logo_image?: string | null
          longitude?: number | null
          name?: string
          owner_id?: string
          slug?: string
          status?: Database["public"]["Enums"]["business_status"] | null
          story?: string
          tagline?: string
          updated_at?: string | null
          views_count?: number | null
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "businesses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "businesses_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      favorites: {
        Row: {
          business_id: string
          created_at: string | null
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string | null
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string | null
          email: string
          id: string
          name: string
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          id: string
          name: string
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          name?: string
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      search_businesses_spotlight: {
        Args: { p_query: string; p_limit: number }
        // Opaque transport rows; the deployed SQL projection is not locally available.
        Returns: Json[]
      }
      get_nearby_businesses: {
        Args: {
          user_lat: number
          user_lng: number
          radius_meters: number | null
          p_category_id: string | null
          p_search: string | null
        }
        // Only the supplied distance field is known; preserve the deployed projection.
        Returns: { distance_meters: number }[]
      }
      get_businesses_in_bounds: {
        Args: {
          min_lng: number
          min_lat: number
          max_lng: number
          max_lat: number
          p_category_id: string | null
          p_search: string | null
        }
        // Only supplied coordinate fields are known; the deployed projection is unverified.
        Returns: { lat: number; lng: number }[]
      }
      record_whatsapp_click: {
        Args: { target_business: string }
        Returns: boolean
      }
      public_business_gallery: {
        Args: { target_business: string }
        Returns: Json
      }
      add_business_gallery: {
        Args: {
          target_business: string
          target_owner: string
          image_id: string
          target_url: string
          target_path: string
          target_caption: string | null
        }
        Returns: Json
      }
    }
    Enums: {
      business_status: "PENDING" | "APPROVED" | "REJECTED"
      user_role: "USER" | "ENTERPRISE_OWNER" | "ADMIN"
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
    Enums: {
      business_status: ["PENDING", "APPROVED", "REJECTED"],
      user_role: ["USER", "ENTERPRISE_OWNER", "ADMIN"],
    },
  },
} as const
