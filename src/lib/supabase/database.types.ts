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
      certificate_templates: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string | null
          id: string
          image_height: number
          image_width: number
          name_box: Json
          qr_box: Json
          serial_box: Json
          template_image_url: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          id?: string
          image_height?: number
          image_width?: number
          name_box?: Json
          qr_box?: Json
          serial_box?: Json
          template_image_url: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          id?: string
          image_height?: number
          image_width?: number
          name_box?: Json
          qr_box?: Json
          serial_box?: Json
          template_image_url?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      certificates: {
        Row: {
          downloaded_at: string | null
          event_id: string | null
          id: string
          issued_at: string
          issued_by: string | null
          recipient_name: string
          revoked_at: string | null
          serial: string
          template_id: string
          user_id: string
        }
        Insert: {
          downloaded_at?: string | null
          event_id?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          recipient_name: string
          revoked_at?: string | null
          serial: string
          template_id: string
          user_id: string
        }
        Update: {
          downloaded_at?: string | null
          event_id?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          recipient_name?: string
          revoked_at?: string | null
          serial?: string
          template_id?: string
          user_id?: string
        }
        Relationships: []
      }
      xp_ledger: {
        Row: {
          awarded_by: string | null
          created_at: string
          event_id: string | null
          id: string
          points: number
          reason: string
          source_type: string
          submission_id: string | null
          user_id: string
        }
        Insert: {
          awarded_by?: string | null
          created_at?: string
          event_id?: string | null
          id?: string
          points: number
          reason: string
          source_type: string
          submission_id?: string | null
          user_id: string
        }
        Update: {
          awarded_by?: string | null
          created_at?: string
          event_id?: string | null
          id?: string
          points?: number
          reason?: string
          source_type?: string
          submission_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          audience: string
          body: string
          created_at: string
          created_by: string | null
          id: string
          image_url: string | null
          link_url: string
          repeat_minutes: number
          style: string
          title: string
        }
        Insert: {
          audience?: string
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          link_url?: string
          repeat_minutes?: number
          style?: string
          title: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          link_url?: string
          repeat_minutes?: number
          style?: string
          title?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          body_md: string
          capacity: number
          category_track: string
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          difficulty_level: string
          dossier: NonNullable<Json>
          ends_at: string | null
          event_type: string
          external_platform_name: string
          external_registration_url: string | null
          id: string
          participation_mode: string
          previous_event_id: string | null
          published_at: string | null
          registration_deadline: string | null
          registration_mode: string
          slug: string
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          summary: string
          team_max_size: number
          team_min_size: number
          title: string
          track_options: NonNullable<Json>
          updated_at: string
          venue: string
          waitlist_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          body_md?: string
          capacity?: number
          category_track?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          difficulty_level?: string
          dossier?: NonNullable<Json>
          ends_at?: string | null
          event_type?: string
          external_platform_name?: string
          external_registration_url?: string | null
          id?: string
          participation_mode?: string
          previous_event_id?: string | null
          published_at?: string | null
          registration_deadline?: string | null
          registration_mode?: string
          slug: string
          starts_at: string
          status?: Database["public"]["Enums"]["event_status"]
          summary?: string
          team_max_size?: number
          team_min_size?: number
          title: string
          track_options?: NonNullable<Json>
          updated_at?: string
          venue?: string
          waitlist_enabled?: boolean
        }
        Update: {
          body_md?: string
          capacity?: number
          category_track?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          difficulty_level?: string
          dossier?: NonNullable<Json>
          ends_at?: string | null
          event_type?: string
          external_platform_name?: string
          external_registration_url?: string | null
          id?: string
          participation_mode?: string
          previous_event_id?: string | null
          published_at?: string | null
          registration_deadline?: string | null
          registration_mode?: string
          slug?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["event_status"]
          summary?: string
          team_max_size?: number
          team_min_size?: number
          title?: string
          track_options?: NonNullable<Json>
          updated_at?: string
          venue?: string
          waitlist_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_previous_event_id_fkey"
            columns: ["previous_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          alt_text: string
          bucket_path: string
          bytes: number | null
          created_at: string
          height: number | null
          id: string
          mime_type: string
          public_url: string
          uploaded_by: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string
          bucket_path: string
          bytes?: number | null
          created_at?: string
          height?: number | null
          id?: string
          mime_type?: string
          public_url: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          alt_text?: string
          bucket_path?: string
          bytes?: number | null
          created_at?: string
          height?: number | null
          id?: string
          mime_type?: string
          public_url?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          institution: string
          name: string
          name_locked: boolean
          name_locked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          year: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          institution?: string
          name?: string
          name_locked?: boolean
          name_locked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          year?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          institution?: string
          name?: string
          name_locked?: boolean
          name_locked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          year?: string
        }
        Relationships: []
      }
      progress: {
        Row: {
          completed_at: string
          id: string
          step_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id?: string
          step_id: string
          user_id?: string
        }
        Update: {
          completed_at?: string
          id?: string
          step_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      registrations: {
        Row: {
          cancelled_at: string | null
          event_id: string
          id: string
          note: string
          registered_at: string
          registration_payload: NonNullable<Json>
          status: Database["public"]["Enums"]["registration_status"]
          updated_at: string
          user_id: string
          waitlist_position: number | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          event_id: string
          id?: string
          note?: string
          registered_at?: string
          registration_payload?: NonNullable<Json>
          status?: Database["public"]["Enums"]["registration_status"]
          updated_at?: string
          user_id?: string
          waitlist_position?: number | null
        }
        Update: {
          cancelled_at?: string | null
          event_id?: string
          id?: string
          note?: string
          registered_at?: string
          registration_payload?: NonNullable<Json>
          status?: Database["public"]["Enums"]["registration_status"]
          updated_at?: string
          user_id?: string
          waitlist_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          decision: Database["public"]["Enums"]["submission_status"]
          feedback_md: string
          id: string
          reviewed_at: string
          reviewer_id: string | null
          rubric_notes: NonNullable<Json>
          score: number | null
          submission_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          decision: Database["public"]["Enums"]["submission_status"]
          feedback_md?: string
          id?: string
          reviewed_at?: string
          reviewer_id?: string | null
          rubric_notes?: NonNullable<Json>
          score?: number | null
          submission_id: string
          updated_at?: string
        }
        Update: {
          decision?: Database["public"]["Enums"]["submission_status"]
          feedback_md?: string
          id?: string
          reviewed_at?: string
          reviewer_id?: string | null
          rubric_notes?: NonNullable<Json>
          score?: number | null
          submission_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "site_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      steps: {
        Row: {
          body_md: string
          created_at: string
          id: string
          image_url: string | null
          position: number
          title: string
          updated_at: string
          workflow_id: string
        }
        ComputedFields: never
        Insert: {
          body_md?: string
          created_at?: string
          id?: string
          image_url?: string | null
          position: number
          title: string
          updated_at?: string
          workflow_id: string
        }
        Update: {
          body_md?: string
          created_at?: string
          id?: string
          image_url?: string | null
          position?: number
          title?: string
          updated_at?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "steps_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          bytes: number | null
          content_text: string
          content_url: string | null
          id: string
          mime_type: string | null
          status: Database["public"]["Enums"]["submission_status"]
          storage_path: string | null
          submitted_at: string
          task_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bytes?: number | null
          content_text?: string
          content_url?: string | null
          id?: string
          mime_type?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          storage_path?: string | null
          submitted_at?: string
          task_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          bytes?: number | null
          content_text?: string
          content_url?: string | null
          id?: string
          mime_type?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          storage_path?: string | null
          submitted_at?: string
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          created_at: string
          description_md: string
          due_at: string | null
          id: string
          required: boolean
          rubric_md: string
          task_type: Database["public"]["Enums"]["task_type"]
          title: string
          updated_at: string
          workflow_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description_md?: string
          due_at?: string | null
          id?: string
          required?: boolean
          rubric_md?: string
          task_type?: Database["public"]["Enums"]["task_type"]
          title: string
          updated_at?: string
          workflow_id: string
        }
        Update: {
          created_at?: string
          description_md?: string
          due_at?: string | null
          id?: string
          required?: boolean
          rubric_md?: string
          task_type?: Database["public"]["Enums"]["task_type"]
          title?: string
          updated_at?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      workflows: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string | null
          id: string
          published_at: string | null
          slug: string
          status: Database["public"]["Enums"]["event_status"]
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          id?: string
          published_at?: string | null
          slug: string
          status?: Database["public"]["Enums"]["event_status"]
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          id?: string
          published_at?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["event_status"]
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflows_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancel_registration: {
        Args: { p_event_id: string }
        Returns: {
          cancelled_at: string | null
          event_id: string
          id: string
          note: string
          registered_at: string
          registration_payload: NonNullable<Json>
          status: Database["public"]["Enums"]["registration_status"]
          updated_at: string
          user_id: string
          waitlist_position: number | null
        }
        SetofOptions: {
          from: "*"
          to: "registrations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_app_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_event_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          confirmed_count: number
          event_id: string
          waitlisted_count: number
        }[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      register_for_event: {
        Args: { p_event_id: string; p_note?: string; p_payload?: Json }
        Returns: {
          cancelled_at: string | null
          event_id: string
          id: string
          note: string
          registered_at: string
          registration_payload: NonNullable<Json>
          status: Database["public"]["Enums"]["registration_status"]
          updated_at: string
          user_id: string
          waitlist_position: number | null
        }
        SetofOptions: {
          from: "*"
          to: "registrations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_certificate_downloaded: {
        Args: { p_certificate_id: string }
        Returns: Json
      }
      verify_certificate: {
        Args: { p_serial: string }
        Returns: {
          event_date: string | null
          event_title: string
          found: boolean
          issued_at: string
          recipient_name: string
          revoked_at: string | null
          serial: string
          template_title: string
        }[]
      }
      review_submission: {
        Args: {
          p_decision: Database["public"]["Enums"]["submission_status"]
          p_feedback_md?: string
          p_rubric_notes?: Json
          p_score?: number
          p_submission_id: string
        }
        Returns: {
          decision: Database["public"]["Enums"]["submission_status"]
          feedback_md: string
          id: string
          reviewed_at: string
          reviewer_id: string | null
          rubric_notes: NonNullable<Json>
          score: number | null
          submission_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "candidate" | "mentor" | "admin"
      event_status: "draft" | "published" | "archived"
      registration_status: "confirmed" | "waitlisted" | "cancelled"
      submission_status:
        | "submitted"
        | "in_review"
        | "approved"
        | "changes_requested"
      task_type: "code" | "docs" | "screenshots" | "links"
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
      app_role: ["candidate", "mentor", "admin"],
      event_status: ["draft", "published", "archived"],
      registration_status: ["confirmed", "waitlisted", "cancelled"],
      submission_status: [
        "submitted",
        "in_review",
        "approved",
        "changes_requested",
      ],
      task_type: ["code", "docs", "screenshots", "links"],
    },
  },
} as const
