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
      admin_bootstrap_settings: {
        Row: {
          allowed_email: string | null
          claimed_at: string | null
          created_at: string
          id: number
        }
        ComputedFields: never
        Insert: {
          allowed_email?: string | null
          claimed_at?: string | null
          created_at?: string
          id?: number
        }
        Update: {
          allowed_email?: string | null
          claimed_at?: string | null
          created_at?: string
          id?: number
        }
        Relationships: []
      }
      admin_registration_approvals: {
        Row: {
          approved_by: string
          created_at: string
          email: string
          id: string
          invited_at: string | null
          invited_by: string | null
          registered_at: string | null
          registered_user_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_by: string
          created_at?: string
          email: string
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          registered_at?: string | null
          registered_user_id?: string | null
          status?: string
        }
        Update: {
          approved_by?: string
          created_at?: string
          email?: string
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          registered_at?: string | null
          registered_user_id?: string | null
          status?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          is_published: boolean
          starts_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_published?: boolean
          starts_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          is_published?: boolean
          starts_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          id: number
          settings: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      chatbot_conversations: {
        Row: {
          client_conversation_key: string | null
          conversation_key: string
          created_at: string
          id: string
          language: string
          last_activity_at: string
          study_mode: string
          subject_id: string | null
          subject_key: string
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_conversation_key?: string | null
          conversation_key: string
          created_at?: string
          id?: string
          language?: string
          last_activity_at?: string
          study_mode?: string
          subject_id?: string | null
          subject_key?: string
          title?: string
          user_id?: string | null
        }
        Update: {
          client_conversation_key?: string | null
          conversation_key?: string
          created_at?: string
          id?: string
          language?: string
          last_activity_at?: string
          study_mode?: string
          subject_id?: string | null
          subject_key?: string
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_conversations_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chatbot_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_knowledge: {
        Row: {
          content: string
          created_at: string
          file_path: string | null
          id: string
          is_published: boolean
          source_name: string | null
          subject_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          file_path?: string | null
          id?: string
          is_published?: boolean
          source_name?: string | null
          subject_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          file_path?: string | null
          id?: string
          is_published?: boolean
          source_name?: string | null
          subject_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_knowledge_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_answered: boolean
          message_key: string
          metadata: NonNullable<Json>
          position: number
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_answered?: boolean
          message_key: string
          metadata?: NonNullable<Json>
          position: number
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_answered?: boolean
          message_key?: string
          metadata?: NonNullable<Json>
          position?: number
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chatbot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_settings: {
        Row: {
          id: number
          is_enabled: boolean
          retain_until_deleted: boolean
          retention_days: number
          system_prompt: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          is_enabled?: boolean
          retain_until_deleted?: boolean
          retention_days?: number
          system_prompt?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: number
          is_enabled?: boolean
          retain_until_deleted?: boolean
          retention_days?: number
          system_prompt?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      chatbot_suggested_questions: {
        Row: {
          created_at: string
          id: string
          is_published: boolean
          question: string
          subject_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_published?: boolean
          question: string
          subject_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_published?: boolean
          question?: string
          subject_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_suggested_questions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_usage_events: {
        Row: {
          conversation_key: string
          event_type: string
          id: string
          occurred_at: string
          subject_id: string | null
          subject_key: string
        }
        ComputedFields: never
        Insert: {
          conversation_key: string
          event_type?: string
          id?: string
          occurred_at?: string
          subject_id?: string | null
          subject_key?: string
        }
        Update: {
          conversation_key?: string
          event_type?: string
          id?: string
          occurred_at?: string
          subject_id?: string | null
          subject_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_usage_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      college_directory: {
        Row: {
          aishe_code: string | null
          created_at: string
          created_by: string | null
          district: string
          id: string
          institution_type: string | null
          is_admin_corrected: boolean
          is_verified: boolean
          last_verified_at: string | null
          name: string
          source_name: string
          source_url: string | null
          state: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aishe_code?: string | null
          created_at?: string
          created_by?: string | null
          district: string
          id?: string
          institution_type?: string | null
          is_admin_corrected?: boolean
          is_verified?: boolean
          last_verified_at?: string | null
          name: string
          source_name: string
          source_url?: string | null
          state: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aishe_code?: string | null
          created_at?: string
          created_by?: string | null
          district?: string
          id?: string
          institution_type?: string | null
          is_admin_corrected?: boolean
          is_verified?: boolean
          last_verified_at?: string | null
          name?: string
          source_name?: string
          source_url?: string | null
          state?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      college_directory_requests: {
        Row: {
          created_at: string
          district: string
          id: string
          proposed_name: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          state: string
          status: string
          submitted_by: string
          supporting_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          district: string
          id?: string
          proposed_name: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          state: string
          status?: string
          submitted_by: string
          supporting_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          district?: string
          id?: string
          proposed_name?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string
          status?: string
          submitted_by?: string
          supporting_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "college_directory_requests_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          category: string
          conversation_id: string | null
          created_at: string
          id: string
          message: string
          message_id: string | null
          rating: number | null
          resolution_note: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          message?: string
          message_id?: string | null
          rating?: number | null
          resolution_note?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          category?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          message?: string
          message_id?: string | null
          rating?: number | null
          resolution_note?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chatbot_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chatbot_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      job_applications: {
        Row: {
          applied_at: string | null
          created_at: string
          id: string
          interview_at: string | null
          job_listing_id: string
          notes: string
          profile_id: string
          resume_id: string | null
          share_contact: boolean
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          id?: string
          interview_at?: string | null
          job_listing_id: string
          notes?: string
          profile_id: string
          resume_id?: string | null
          share_contact?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          id?: string
          interview_at?: string | null
          job_listing_id?: string
          notes?: string
          profile_id?: string
          resume_id?: string | null
          share_contact?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_job_listing_id_fkey"
            columns: ["job_listing_id"]
            isOneToOne: false
            referencedRelation: "job_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_resume_id_fkey"
            columns: ["resume_id"]
            isOneToOne: false
            referencedRelation: "student_resumes"
            referencedColumns: ["id"]
          },
        ]
      }
      job_feed_refresh_state: {
        Row: {
          id: number
          last_attempt_at: string | null
          last_error: string | null
          last_success_at: string | null
          next_refresh_after: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          last_attempt_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          next_refresh_after?: string
        }
        Update: {
          id?: number
          last_attempt_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          next_refresh_after?: string
        }
        Relationships: []
      }
      job_listings: {
        Row: {
          application_url: string
          approval_note: string | null
          approval_status: string
          company_logo: string | null
          company_name: string
          country: string | null
          created_at: string
          description: string
          external_id: string
          id: string
          is_active: boolean
          is_remote: boolean
          job_type: string | null
          last_seen_at: string
          location: string | null
          minimum_experience: string | null
          published_at: string | null
          qualification: string | null
          recruiter_owner_id: string | null
          relocation_available: boolean | null
          required_skills: string[]
          reviewed_at: string | null
          reviewed_by: string | null
          salary_text: string | null
          source: string
          source_updated_at: string | null
          source_url: string
          title: string
          updated_at: string
          visa_sponsorship: string | null
          work_authorization: string | null
        }
        ComputedFields: never
        Insert: {
          application_url: string
          approval_note?: string | null
          approval_status?: string
          company_logo?: string | null
          company_name: string
          country?: string | null
          created_at?: string
          description: string
          external_id: string
          id?: string
          is_active?: boolean
          is_remote?: boolean
          job_type?: string | null
          last_seen_at?: string
          location?: string | null
          minimum_experience?: string | null
          published_at?: string | null
          qualification?: string | null
          recruiter_owner_id?: string | null
          relocation_available?: boolean | null
          required_skills?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          salary_text?: string | null
          source: string
          source_updated_at?: string | null
          source_url: string
          title: string
          updated_at?: string
          visa_sponsorship?: string | null
          work_authorization?: string | null
        }
        Update: {
          application_url?: string
          approval_note?: string | null
          approval_status?: string
          company_logo?: string | null
          company_name?: string
          country?: string | null
          created_at?: string
          description?: string
          external_id?: string
          id?: string
          is_active?: boolean
          is_remote?: boolean
          job_type?: string | null
          last_seen_at?: string
          location?: string | null
          minimum_experience?: string | null
          published_at?: string | null
          qualification?: string | null
          recruiter_owner_id?: string | null
          relocation_available?: boolean | null
          required_skills?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          salary_text?: string | null
          source?: string
          source_updated_at?: string | null
          source_url?: string
          title?: string
          updated_at?: string
          visa_sponsorship?: string | null
          work_authorization?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_listings_recruiter_owner_id_fkey"
            columns: ["recruiter_owner_id"]
            isOneToOne: false
            referencedRelation: "recruiter_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_listings_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          age: number | null
          avatar_url: string | null
          backlogs: number | null
          career_interests: string[]
          career_objective: string | null
          college_id: string | null
          college_name: string | null
          created_at: string
          current_academic_year: number | null
          current_location: string | null
          current_location_details: Json | null
          current_semester: number | null
          current_semester_label: string | null
          date_of_birth: string | null
          degree: string | null
          department: string | null
          display_name: string
          gender: string | null
          github_url: string | null
          gpa_scale: number | null
          gpa_value: number | null
          graduation_year: number | null
          id: string
          linkedin_url: string | null
          location_recommendations_enabled: boolean
          percentage: number | null
          phone_number: string | null
          portfolio_url: string | null
          preferences: NonNullable<Json>
          preferred_location_details: Json | null
          preferred_locations: string[]
          recruiter_discoverable: boolean
          recruiter_resume_discoverable: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          avatar_url?: string | null
          backlogs?: number | null
          career_interests?: string[]
          career_objective?: string | null
          college_id?: string | null
          college_name?: string | null
          created_at?: string
          current_academic_year?: number | null
          current_location?: string | null
          current_location_details?: Json | null
          current_semester?: number | null
          current_semester_label?: string | null
          date_of_birth?: string | null
          degree?: string | null
          department?: string | null
          display_name?: string
          gender?: string | null
          github_url?: string | null
          gpa_scale?: number | null
          gpa_value?: number | null
          graduation_year?: number | null
          id: string
          linkedin_url?: string | null
          location_recommendations_enabled?: boolean
          percentage?: number | null
          phone_number?: string | null
          portfolio_url?: string | null
          preferences?: NonNullable<Json>
          preferred_location_details?: Json | null
          preferred_locations?: string[]
          recruiter_discoverable?: boolean
          recruiter_resume_discoverable?: boolean
          updated_at?: string
        }
        Update: {
          age?: number | null
          avatar_url?: string | null
          backlogs?: number | null
          career_interests?: string[]
          career_objective?: string | null
          college_id?: string | null
          college_name?: string | null
          created_at?: string
          current_academic_year?: number | null
          current_location?: string | null
          current_location_details?: Json | null
          current_semester?: number | null
          current_semester_label?: string | null
          date_of_birth?: string | null
          degree?: string | null
          department?: string | null
          display_name?: string
          gender?: string | null
          github_url?: string | null
          gpa_scale?: number | null
          gpa_value?: number | null
          graduation_year?: number | null
          id?: string
          linkedin_url?: string | null
          location_recommendations_enabled?: boolean
          percentage?: number | null
          phone_number?: string | null
          portfolio_url?: string | null
          preferences?: NonNullable<Json>
          preferred_location_details?: Json | null
          preferred_locations?: string[]
          recruiter_discoverable?: boolean
          recruiter_resume_discoverable?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "college_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      project_catalog_entries: {
        Row: {
          backend_technology: string
          category: string
          created_at: string
          database_technology: string
          difficulty_level: string
          expected_output: string
          frontend_technology: string
          id: string
          implementation_guide: string[]
          is_published: boolean
          main_features: string[]
          problem_statement: string
          project_description: string
          project_key: string
          real_world_application: string
          technologies: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          backend_technology: string
          category: string
          created_at?: string
          database_technology: string
          difficulty_level: string
          expected_output: string
          frontend_technology: string
          id?: string
          implementation_guide?: string[]
          is_published?: boolean
          main_features?: string[]
          problem_statement: string
          project_description: string
          project_key: string
          real_world_application: string
          technologies?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          backend_technology?: string
          category?: string
          created_at?: string
          database_technology?: string
          difficulty_level?: string
          expected_output?: string
          frontend_technology?: string
          id?: string
          implementation_guide?: string[]
          is_published?: boolean
          main_features?: string[]
          problem_statement?: string
          project_description?: string
          project_key?: string
          real_world_application?: string
          technologies?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      recruiter_accounts: {
        Row: {
          company_description: string
          company_location: string
          company_name: string
          company_website: string | null
          created_at: string
          id: string
          identity_updated_at: string
          official_email: string
          phone_number: string
          recruiter_name: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          verification_document_path: string | null
          verification_document_submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_description?: string
          company_location?: string
          company_name: string
          company_website?: string | null
          created_at?: string
          id: string
          identity_updated_at?: string
          official_email: string
          phone_number: string
          recruiter_name: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          verification_document_path?: string | null
          verification_document_submitted_at?: string | null
        }
        Update: {
          company_description?: string
          company_location?: string
          company_name?: string
          company_website?: string | null
          created_at?: string
          id?: string
          identity_updated_at?: string
          official_email?: string
          phone_number?: string
          recruiter_name?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          verification_document_path?: string | null
          verification_document_submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_accounts_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruiter_accounts_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_jobs: {
        Row: {
          created_at: string
          id: string
          job_listing_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_listing_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_listing_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_jobs_job_listing_id_fkey"
            columns: ["job_listing_id"]
            isOneToOne: false
            referencedRelation: "job_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_jobs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_activity_events: {
        Row: {
          activity_type: string
          id: string
          occurred_at: string
          profile_id: string
          subject_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          id?: string
          occurred_at?: string
          profile_id: string
          subject_id?: string | null
        }
        Update: {
          activity_type?: string
          id?: string
          occurred_at?: string
          profile_id?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_activity_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_activity_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      student_career_practice_sessions: {
        Row: {
          completed_at: string
          created_at: string
          feedback: NonNullable<Json>
          id: string
          language: string
          practice_type: string
          profile_id: string
          score_percent: number
          track: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          created_at?: string
          feedback: NonNullable<Json>
          id?: string
          language?: string
          practice_type: string
          profile_id: string
          score_percent: number
          track: string
        }
        Update: {
          completed_at?: string
          created_at?: string
          feedback?: NonNullable<Json>
          id?: string
          language?: string
          practice_type?: string
          profile_id?: string
          score_percent?: number
          track?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_career_practice_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_certifications: {
        Row: {
          created_at: string
          credential_url: string | null
          expires_on: string | null
          id: string
          issued_on: string | null
          issuing_organization: string
          profile_id: string
          related_skills: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_url?: string | null
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          issuing_organization: string
          profile_id: string
          related_skills?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          credential_url?: string | null
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          issuing_organization?: string
          profile_id?: string
          related_skills?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_certifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_documents: {
        Row: {
          created_at: string
          document_type: string
          file_size_bytes: number
          id: string
          mime_type: string
          original_filename: string
          profile_id: string
          storage_path: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type: string
          file_size_bytes: number
          id?: string
          mime_type: string
          original_filename: string
          profile_id: string
          storage_path: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_type?: string
          file_size_bytes?: number
          id?: string
          mime_type?: string
          original_filename?: string
          profile_id?: string
          storage_path?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_documents_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_feedback: {
        Row: {
          admin_reply: string
          attachment_mime_type: string | null
          attachment_path: string | null
          attachment_size_bytes: number | null
          created_at: string
          id: string
          message: string
          rating: number
          status: string
          student_class: string
          student_id: string
          student_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_reply?: string
          attachment_mime_type?: string | null
          attachment_path?: string | null
          attachment_size_bytes?: number | null
          created_at?: string
          id?: string
          message: string
          rating: number
          status?: string
          student_class: string
          student_id: string
          student_name: string
          updated_at?: string
        }
        Update: {
          admin_reply?: string
          attachment_mime_type?: string | null
          attachment_path?: string | null
          attachment_size_bytes?: number | null
          created_at?: string
          id?: string
          message?: string
          rating?: number
          status?: string
          student_class?: string
          student_id?: string
          student_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_feedback_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_learning_roadmap_steps: {
        Row: {
          created_at: string
          id: string
          position: number
          practice_project: string
          profile_id: string
          resource_title: string | null
          resource_url: string | null
          roadmap_id: string
          skill_name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          position: number
          practice_project?: string
          profile_id: string
          resource_title?: string | null
          resource_url?: string | null
          roadmap_id: string
          skill_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          practice_project?: string
          profile_id?: string
          resource_title?: string | null
          resource_url?: string | null
          roadmap_id?: string
          skill_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_learning_roadmap_steps_owner_fk"
            columns: ["roadmap_id", "profile_id"]
            isOneToOne: false
            referencedRelation: "student_learning_roadmaps"
            referencedColumns: ["id", "profile_id"]
          },
        ]
      }
      student_learning_roadmaps: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          target_company_name: string
          target_job_listing_id: string | null
          target_job_source_url: string | null
          target_job_title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          target_company_name?: string
          target_job_listing_id?: string | null
          target_job_source_url?: string | null
          target_job_title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          target_company_name?: string
          target_job_listing_id?: string | null
          target_job_source_url?: string | null
          target_job_title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_learning_roadmaps_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_learning_roadmaps_target_job_listing_id_fkey"
            columns: ["target_job_listing_id"]
            isOneToOne: false
            referencedRelation: "job_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      student_notifications: {
        Row: {
          body: string
          created_at: string
          href: string
          id: string
          notification_type: string
          profile_id: string
          read_at: string | null
          related_job_application_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          href: string
          id?: string
          notification_type: string
          profile_id: string
          read_at?: string | null
          related_job_application_id?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          href?: string
          id?: string
          notification_type?: string
          profile_id?: string
          read_at?: string | null
          related_job_application_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_notifications_related_job_application_id_fkey"
            columns: ["related_job_application_id"]
            isOneToOne: false
            referencedRelation: "job_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      student_projects: {
        Row: {
          completed_on: string | null
          created_at: string
          demo_url: string | null
          description: string
          id: string
          profile_id: string
          repository_url: string | null
          role: string | null
          started_on: string | null
          technologies: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_on?: string | null
          created_at?: string
          demo_url?: string | null
          description?: string
          id?: string
          profile_id: string
          repository_url?: string | null
          role?: string | null
          started_on?: string | null
          technologies?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          completed_on?: string | null
          created_at?: string
          demo_url?: string | null
          description?: string
          id?: string
          profile_id?: string
          repository_url?: string | null
          role?: string | null
          started_on?: string | null
          technologies?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_projects_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_resumes: {
        Row: {
          analysis: Json | null
          content: NonNullable<Json>
          created_at: string
          id: string
          profile_id: string
          target_role: string
          template_key: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis?: Json | null
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          profile_id: string
          target_role?: string
          template_key?: string
          title: string
          updated_at?: string
        }
        Update: {
          analysis?: Json | null
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          profile_id?: string
          target_role?: string
          template_key?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_resumes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_saved_project_ideas: {
        Row: {
          created_at: string
          id: string
          idea_key: string
          is_favorite: boolean
          is_selected: boolean
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idea_key: string
          is_favorite?: boolean
          is_selected?: boolean
          profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idea_key?: string
          is_favorite?: boolean
          is_selected?: boolean
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_saved_project_ideas_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_skill_assessment_answers: {
        Row: {
          assessment_id: string
          correct_answer: string
          correct_index: number
          created_at: string
          id: string
          is_correct: boolean
          profile_id: string
          question_id: string
          question_prompt: string
          selected_answer: string
          selected_index: number
          topic: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          correct_answer?: string
          correct_index: number
          created_at?: string
          id?: string
          is_correct: boolean
          profile_id: string
          question_id: string
          question_prompt?: string
          selected_answer?: string
          selected_index: number
          topic: string
        }
        Update: {
          assessment_id?: string
          correct_answer?: string
          correct_index?: number
          created_at?: string
          id?: string
          is_correct?: boolean
          profile_id?: string
          question_id?: string
          question_prompt?: string
          selected_answer?: string
          selected_index?: number
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_skill_assessment_answers_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "student_skill_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_skill_assessment_answers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_skill_assessments: {
        Row: {
          assessment_type: string
          completed_at: string
          correct_count: number
          created_at: string
          id: string
          improvement_areas: string[]
          profile_id: string
          question_count: number
          score_percent: number
          strengths: string[]
        }
        ComputedFields: never
        Insert: {
          assessment_type: string
          completed_at?: string
          correct_count: number
          created_at?: string
          id?: string
          improvement_areas?: string[]
          profile_id: string
          question_count: number
          score_percent: number
          strengths?: string[]
        }
        Update: {
          assessment_type?: string
          completed_at?: string
          correct_count?: number
          created_at?: string
          id?: string
          improvement_areas?: string[]
          profile_id?: string
          question_count?: number
          score_percent?: number
          strengths?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "student_skill_assessments_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_skill_progress: {
        Row: {
          current_percentage: number
          id: string
          previous_percentage: number | null
          profile_id: string
          recorded_at: string
          skill_id: string
        }
        ComputedFields: never
        Insert: {
          current_percentage: number
          id?: string
          previous_percentage?: number | null
          profile_id: string
          recorded_at?: string
          skill_id: string
        }
        Update: {
          current_percentage?: number
          id?: string
          previous_percentage?: number | null
          profile_id?: string
          recorded_at?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_skill_progress_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_skill_progress_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "student_skills"
            referencedColumns: ["id"]
          },
        ]
      }
      student_skills: {
        Row: {
          category: string
          created_at: string
          id: string
          profile_id: string
          self_assessed_percentage: number
          self_rating: number
          skill_name: string
          target_percentage: number | null
          updated_at: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          profile_id: string
          self_assessed_percentage?: number
          self_rating?: number
          skill_name: string
          target_percentage?: number | null
          updated_at?: string
          years_experience?: number | null
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          profile_id?: string
          self_assessed_percentage?: number
          self_rating?: number
          skill_name?: string
          target_percentage?: number | null
          updated_at?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "student_skills_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_materials: {
        Row: {
          chapter: string
          created_at: string
          description: string
          file_path: string
          id: string
          is_published: boolean
          mime_type: string
          pdf_resource_url: string | null
          resource_search_mode: string
          subject_id: string
          title: string
          updated_at: string
          youtube_video_url: string | null
        }
        ComputedFields: never
        Insert: {
          chapter?: string
          created_at?: string
          description?: string
          file_path: string
          id?: string
          is_published?: boolean
          mime_type?: string
          pdf_resource_url?: string | null
          resource_search_mode?: string
          subject_id: string
          title: string
          updated_at?: string
          youtube_video_url?: string | null
        }
        Update: {
          chapter?: string
          created_at?: string
          description?: string
          file_path?: string
          id?: string
          is_published?: boolean
          mime_type?: string
          pdf_resource_url?: string | null
          resource_search_mode?: string
          subject_id?: string
          title?: string
          updated_at?: string
          youtube_video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "study_materials_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          created_at: string
          description: string
          id: string
          image_path: string | null
          is_published: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          image_path?: string | null
          is_published?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          image_path?: string | null
          is_published?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_first_admin_role: {
        Args: { p_email: string; p_user_id: string }
        Returns: boolean
      }
      complete_invited_admin_registration: {
        Args: {
          p_email: string
          p_full_name: string
          p_phone_number: string
          p_user_id: string
        }
        Returns: boolean
      }
      get_recruiter_candidate_resume: {
        Args: { p_profile_id: string }
        Returns: {
          content: Json
          resume_id: string
          target_role: string
          template_key: string
          title: string
          updated_at: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_college_directory_batch: {
        Args: { p_rows: Json }
        Returns: number
      }
      is_current_user_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      list_college_directory_districts: {
        Args: { p_state: string }
        Returns: {
          district_name: string
        }[]
      }
      list_college_directory_states: {
        Args: Record<PropertyKey, never>
        Returns: {
          state_name: string
        }[]
      }
      list_recruiter_applicants: {
        Args: { p_job_listing_id: string }
        Returns: {
          application_id: string
          applied_at: string
          college_name: string
          current_location: string
          degree: string
          department: string
          interview_at: string
          profile_id: string
          resume_shared: boolean
          status: string
          student_email: string
          student_name: string
        }[]
      }
      mark_student_notification_read: {
        Args: { p_notification_id: string }
        Returns: boolean
      }
      review_college_directory_request: {
        Args: {
          p_decision: string
          p_request_id: string
          p_review_note?: string
        }
        Returns: undefined
      }
      review_recruiter_account: {
        Args: {
          p_decision: string
          p_recruiter_id: string
          p_review_note?: string
        }
        Returns: boolean
      }
      search_college_directory: {
        Args: {
          p_district?: string
          p_limit?: number
          p_query: string
          p_state?: string
        }
        Returns: {
          aishe_code: string
          district: string
          id: string
          institution_type: string
          is_verified: boolean
          name: string
          source_name: string
          source_url: string
          state: string
        }[]
      }
      search_recruiter_candidates: {
        Args: {
          p_limit?: number
          p_location?: string
          p_query?: string
          p_skill?: string
        }
        Returns: {
          career_interests: string[]
          career_objective: string
          college_name: string
          current_location: string
          degree: string
          department: string
          display_name: string
          email: string
          graduation_year: number
          profile_id: string
          resume_available: boolean
          skills: string[]
        }[]
      }
      student_feedback_admin_metrics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      try_assign_bootstrap_admin: {
        Args: { _user_id: string }
        Returns: undefined
      }
      update_recruiter_application_status: {
        Args: {
          p_application_id: string
          p_interview_at?: string
          p_status: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "recruiter"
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
      app_role: ["admin", "moderator", "recruiter"],
    },
  },
} as const
