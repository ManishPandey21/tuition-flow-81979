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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      academic_history: {
        Row: {
          academic_year: string
          class_id: string | null
          created_at: string | null
          gpa: number | null
          grade: string | null
          id: string
          remarks: string | null
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          class_id?: string | null
          created_at?: string | null
          gpa?: number | null
          grade?: string | null
          id?: string
          remarks?: string | null
          student_id?: string | null
        }
        Update: {
          academic_year?: string
          class_id?: string | null
          created_at?: string | null
          gpa?: number | null
          grade?: string | null
          id?: string
          remarks?: string | null
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academic_history_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academic_history_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_draft_uses: {
        Row: {
          created_at: string
          id: number
          kind: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          kind: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          kind?: string
          user_id?: string | null
        }
        Relationships: []
      }
      ai_settings: {
        Row: {
          drafts_on: boolean
          id: string
        }
        ComputedFields: never
        Insert: {
          drafts_on?: boolean
          id?: string
        }
        Update: {
          drafts_on?: boolean
          id?: string
        }
        Relationships: []
      }
      alert_choices: {
        Row: {
          email: boolean | null
          phone: boolean | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email?: boolean | null
          phone?: boolean | null
          type: string
          user_id?: string
        }
        Update: {
          email?: boolean | null
          phone?: boolean | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      alert_settings: {
        Row: {
          emails_on: boolean
          id: boolean
          phone_on: boolean
        }
        ComputedFields: never
        Insert: {
          emails_on?: boolean
          id?: boolean
          phone_on?: boolean
        }
        Update: {
          emails_on?: boolean
          id?: boolean
          phone_on?: boolean
        }
        Relationships: []
      }
      announcement_attachments: {
        Row: {
          announcement_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
        }
        Update: {
          announcement_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_attachments_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          id?: string
          read_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          alerted_at: string | null
          audience: Database["public"]["Enums"]["announcement_audience"]
          author_name: string | null
          class_id: string | null
          content: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          priority: Database["public"]["Enums"]["message_priority"] | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alerted_at?: string | null
          audience?: Database["public"]["Enums"]["announcement_audience"]
          author_name?: string | null
          class_id?: string | null
          content: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["message_priority"] | null
          title: string
          updated_at?: string
        }
        Update: {
          alerted_at?: string | null
          audience?: Database["public"]["Enums"]["announcement_audience"]
          author_name?: string | null
          class_id?: string | null
          content?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["message_priority"] | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_attachments: {
        Row: {
          assignment_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          assignment_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assignment_attachments_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_students: {
        Row: {
          assignment_id: string
          created_at: string | null
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string | null
          id?: string
          student_id: string
        }
        Update: {
          assignment_id?: string
          created_at?: string | null
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_students_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_students_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_submissions: {
        Row: {
          assignment_id: string
          created_at: string
          feedback: string | null
          graded_at: string | null
          graded_by: string | null
          id: string
          marks_obtained: number | null
          status: string | null
          student_id: string
          submission_date: string
          submission_text: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          feedback?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          marks_obtained?: number | null
          status?: string | null
          student_id: string
          submission_date?: string
          submission_text?: string | null
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          created_at?: string
          feedback?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          marks_obtained?: number | null
          status?: string | null
          student_id?: string
          submission_date?: string
          submission_text?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          alerted_at: string | null
          assign_to: string
          assigned_date: string
          class_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          difficulty_level:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          due_date: string
          id: string
          instructions: string | null
          is_recurring: boolean | null
          publish_at: string | null
          published_at: string | null
          recurrence_pattern: Json | null
          status: Database["public"]["Enums"]["assignment_status"]
          subject: string
          title: string
          topic: string | null
          total_marks: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alerted_at?: string | null
          assign_to?: string
          assigned_date?: string
          class_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          due_date: string
          id?: string
          instructions?: string | null
          is_recurring?: boolean | null
          publish_at?: string | null
          published_at?: string | null
          recurrence_pattern?: Json | null
          status?: Database["public"]["Enums"]["assignment_status"]
          subject: string
          title: string
          topic?: string | null
          total_marks?: number | null
          updated_at?: string
        }
        Update: {
          alerted_at?: string | null
          assign_to?: string
          assigned_date?: string
          class_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          due_date?: string
          id?: string
          instructions?: string | null
          is_recurring?: boolean | null
          publish_at?: string | null
          published_at?: string | null
          recurrence_pattern?: Json | null
          status?: Database["public"]["Enums"]["assignment_status"]
          subject?: string
          title?: string
          topic?: string | null
          total_marks?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_alerts: {
        Row: {
          alert_type: string
          created_at: string
          id: string
          is_active: boolean | null
          last_triggered_at: string | null
          student_id: string
          threshold: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          last_triggered_at?: string | null
          student_id: string
          threshold: number
          updated_at?: string
        }
        Update: {
          alert_type?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          last_triggered_at?: string | null
          student_id?: string
          threshold?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_alerts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          attendance_date: string
          class_id: string
          created_at: string
          early_departure_time: string | null
          id: string
          late_arrival_time: string | null
          marked_by: string | null
          notes: string | null
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_date: string
          class_id: string
          created_at?: string
          early_departure_time?: string | null
          id?: string
          late_arrival_time?: string | null
          marked_by?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          updated_at?: string
        }
        Update: {
          attendance_date?: string
          class_id?: string
          created_at?: string
          early_departure_time?: string | null
          id?: string
          late_arrival_time?: string | null
          marked_by?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_name: string | null
          actor_role: string | null
          batch: string | null
          changes: Json | null
          created_at: string | null
          details: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          performed_by: string | null
          row_count: number
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_name?: string | null
          actor_role?: string | null
          batch?: string | null
          changes?: Json | null
          created_at?: string | null
          details?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          performed_by?: string | null
          row_count?: number
          subject?: string | null
        }
        Update: {
          action?: string
          actor_name?: string | null
          actor_role?: string | null
          batch?: string | null
          changes?: Json | null
          created_at?: string | null
          details?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          performed_by?: string | null
          row_count?: number
          subject?: string | null
        }
        Relationships: []
      }
      class_changes: {
        Row: {
          cancelled: boolean
          class_date: string
          class_id: string
          created_at: string
          created_by: string | null
          id: string
          new_date: string | null
          new_end: string | null
          new_start: string | null
          note: string | null
        }
        ComputedFields: never
        Insert: {
          cancelled?: boolean
          class_date: string
          class_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          new_date?: string | null
          new_end?: string | null
          new_start?: string | null
          note?: string | null
        }
        Update: {
          cancelled?: boolean
          class_date?: string
          class_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          new_date?: string | null
          new_end?: string | null
          new_start?: string | null
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_changes_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          academic_year: string | null
          class_timings: string | null
          created_at: string | null
          end_time: string | null
          grade: string | null
          id: string
          name: string
          section: string | null
          start_time: string | null
          teacher_id: string | null
          updated_at: string | null
          weekdays: string[] | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          class_timings?: string | null
          created_at?: string | null
          end_time?: string | null
          grade?: string | null
          id?: string
          name: string
          section?: string | null
          start_time?: string | null
          teacher_id?: string | null
          updated_at?: string | null
          weekdays?: string[] | null
        }
        Update: {
          academic_year?: string | null
          class_timings?: string | null
          created_at?: string | null
          end_time?: string | null
          grade?: string | null
          id?: string
          name?: string
          section?: string | null
          start_time?: string | null
          teacher_id?: string | null
          updated_at?: string | null
          weekdays?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_group: boolean | null
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_group?: boolean | null
          subject: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_group?: boolean | null
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      curriculum_subjects: {
        Row: {
          board: string
          created_at: string | null
          created_by: string | null
          description: string | null
          display_order: number | null
          grade: string
          id: string
          is_active: boolean | null
          subject_code: string | null
          subject_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          board: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_order?: number | null
          grade: string
          id?: string
          is_active?: boolean | null
          subject_code?: string | null
          subject_name: string
          updated_at?: string | null
        }
        Update: {
          board?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_order?: number | null
          grade?: string
          id?: string
          is_active?: boolean | null
          subject_code?: string | null
          subject_name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      curriculum_topics: {
        Row: {
          chapter_number: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          display_order: number | null
          id: string
          is_active: boolean | null
          learning_outcomes: string[] | null
          subject_id: string
          topic_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_number?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          learning_outcomes?: string[] | null
          subject_id: string
          topic_name: string
          updated_at?: string | null
        }
        Update: {
          chapter_number?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          learning_outcomes?: string[] | null
          subject_id?: string
          topic_name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_topics_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "curriculum_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      doubt_replies: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          doubt_id: string
          file_name: string | null
          file_path: string | null
          from_staff: boolean
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          doubt_id: string
          file_name?: string | null
          file_path?: string | null
          from_staff: boolean
          id?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          doubt_id?: string
          file_name?: string | null
          file_path?: string | null
          from_staff?: boolean
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doubt_replies_doubt_id_fkey"
            columns: ["doubt_id"]
            isOneToOne: false
            referencedRelation: "doubts"
            referencedColumns: ["id"]
          },
        ]
      }
      doubts: {
        Row: {
          answered_at: string | null
          body: string | null
          class_id: string
          created_at: string
          file_name: string | null
          file_path: string | null
          id: string
          student_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          body?: string | null
          class_id: string
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          student_id: string
          title: string
        }
        Update: {
          answered_at?: string | null
          body?: string | null
          class_id?: string
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          student_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "doubts_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doubts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      email_delivery_settings: {
        Row: {
          encrypted_api_key: string | null
          id: boolean
          sender_email: string
          sender_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          encrypted_api_key?: string | null
          id?: boolean
          sender_email?: string
          sender_name?: string
          updated_at?: string
        }
        Update: {
          encrypted_api_key?: string | null
          id?: boolean
          sender_email?: string
          sender_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_logs: {
        Row: {
          attachments: Json | null
          bcc: string[] | null
          body: string
          cc: string[] | null
          created_at: string
          delivery_stats: Json | null
          error_message: string | null
          id: string
          maileroo_message_ids: string[] | null
          recipient_filter: Json | null
          recipient_type: string
          recipients: NonNullable<Json>
          sent_at: string | null
          sent_by: string
          status: string
          subject: string
          template: string | null
          total_recipients: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: Json | null
          bcc?: string[] | null
          body: string
          cc?: string[] | null
          created_at?: string
          delivery_stats?: Json | null
          error_message?: string | null
          id?: string
          maileroo_message_ids?: string[] | null
          recipient_filter?: Json | null
          recipient_type: string
          recipients: NonNullable<Json>
          sent_at?: string | null
          sent_by: string
          status?: string
          subject: string
          template?: string | null
          total_recipients: number
          updated_at?: string
        }
        Update: {
          attachments?: Json | null
          bcc?: string[] | null
          body?: string
          cc?: string[] | null
          created_at?: string
          delivery_stats?: Json | null
          error_message?: string | null
          id?: string
          maileroo_message_ids?: string[] | null
          recipient_filter?: Json | null
          recipient_type?: string
          recipients?: NonNullable<Json>
          sent_at?: string | null
          sent_by?: string
          status?: string
          subject?: string
          template?: string | null
          total_recipients?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_tracking_events: {
        Row: {
          created_at: string
          email_log_id: string
          event_data: Json | null
          event_type: string
          id: string
          maileroo_message_id: string | null
          recipient_email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_log_id: string
          event_data?: Json | null
          event_type: string
          id?: string
          maileroo_message_id?: string | null
          recipient_email: string
        }
        Update: {
          created_at?: string
          email_log_id?: string
          event_data?: Json | null
          event_type?: string
          id?: string
          maileroo_message_id?: string | null
          recipient_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_tracking_events_email_log_id_fkey"
            columns: ["email_log_id"]
            isOneToOne: false
            referencedRelation: "email_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      emergency_contacts: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          is_primary: boolean | null
          name: string
          phone: string
          relationship: string
          student_id: string | null
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          is_primary?: boolean | null
          name: string
          phone: string
          relationship: string
          student_id?: string | null
          whatsapp_number?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          is_primary?: boolean | null
          name?: string
          phone?: string
          relationship?: string
          student_id?: string | null
          whatsapp_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emergency_contacts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reminders: {
        Row: {
          created_at: string | null
          event_id: string
          id: string
          is_active: boolean | null
          remind_before_days: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_id: string
          id?: string
          is_active?: boolean | null
          remind_before_days?: number | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          event_id?: string
          id?: string
          is_active?: boolean | null
          remind_before_days?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reminders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "school_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_discounts: {
        Row: {
          applicable_fee_types:
            | Database["public"]["Enums"]["fee_type_enum"][]
            | null
          created_at: string
          description: string | null
          discount_type: Database["public"]["Enums"]["discount_type"]
          discount_value: number
          id: string
          is_active: boolean | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicable_fee_types?:
            | Database["public"]["Enums"]["fee_type_enum"][]
            | null
          created_at?: string
          description?: string | null
          discount_type: Database["public"]["Enums"]["discount_type"]
          discount_value: number
          id?: string
          is_active?: boolean | null
          name: string
          updated_at?: string
        }
        Update: {
          applicable_fee_types?:
            | Database["public"]["Enums"]["fee_type_enum"][]
            | null
          created_at?: string
          description?: string | null
          discount_type?: Database["public"]["Enums"]["discount_type"]
          discount_value?: number
          id?: string
          is_active?: boolean | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      fee_notification_log: {
        Row: {
          created_at: string
          id: string
          notification_type: string
          parent_email: string
          payment_link: string | null
          sent_at: string
          student_fee_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notification_type: string
          parent_email: string
          payment_link?: string | null
          sent_at?: string
          student_fee_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notification_type?: string
          parent_email?: string
          payment_link?: string | null
          sent_at?: string
          student_fee_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fee_notification_log_student_fee_id_fkey"
            columns: ["student_fee_id"]
            isOneToOne: false
            referencedRelation: "student_fees"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          late_fee: number | null
          notes: string | null
          payment_date: string
          payment_method: string | null
          receipt_number: string
          student_fee_id: string
          student_id: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          late_fee?: number | null
          notes?: string | null
          payment_date?: string
          payment_method?: string | null
          receipt_number: string
          student_fee_id: string
          student_id: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          late_fee?: number | null
          notes?: string | null
          payment_date?: string
          payment_method?: string | null
          receipt_number?: string
          student_fee_id?: string
          student_id?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_payments_student_fee_id_fkey"
            columns: ["student_fee_id"]
            isOneToOne: false
            referencedRelation: "student_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fee_payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_structure_items: {
        Row: {
          amount: number
          created_at: string
          fee_name: string
          fee_structure_id: string
          fee_type: Database["public"]["Enums"]["fee_type_enum"]
          frequency: Database["public"]["Enums"]["fee_frequency"]
          id: string
          is_mandatory: boolean | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          fee_name: string
          fee_structure_id: string
          fee_type: Database["public"]["Enums"]["fee_type_enum"]
          frequency: Database["public"]["Enums"]["fee_frequency"]
          id?: string
          is_mandatory?: boolean | null
        }
        Update: {
          amount?: number
          created_at?: string
          fee_name?: string
          fee_structure_id?: string
          fee_type?: Database["public"]["Enums"]["fee_type_enum"]
          frequency?: Database["public"]["Enums"]["fee_frequency"]
          id?: string
          is_mandatory?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "fee_structure_items_fee_structure_id_fkey"
            columns: ["fee_structure_id"]
            isOneToOne: false
            referencedRelation: "fee_structures"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_structures: {
        Row: {
          academic_year: string
          created_at: string
          description: string | null
          due_days: number
          grade: string | null
          id: string
          is_active: boolean | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          created_at?: string
          description?: string | null
          due_days?: number
          grade?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          updated_at?: string
        }
        Update: {
          academic_year?: string
          created_at?: string
          description?: string | null
          due_days?: number
          grade?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_settings: {
        Row: {
          functions_url: string
          id: boolean
          job_key: string
        }
        ComputedFields: never
        Insert: {
          functions_url: string
          id?: boolean
          job_key?: string
        }
        Update: {
          functions_url?: string
          id?: boolean
          job_key?: string
        }
        Relationships: []
      }
      late_fee_config: {
        Row: {
          applies_from: string
          created_at: string
          fee_structure_id: string | null
          grace_period_days: number
          id: string
          is_active: boolean | null
          late_fee_type: Database["public"]["Enums"]["discount_type"]
          late_fee_value: number
          max_late_fee: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applies_from?: string
          created_at?: string
          fee_structure_id?: string | null
          grace_period_days?: number
          id?: string
          is_active?: boolean | null
          late_fee_type: Database["public"]["Enums"]["discount_type"]
          late_fee_value: number
          max_late_fee?: number | null
          updated_at?: string
        }
        Update: {
          applies_from?: string
          created_at?: string
          fee_structure_id?: string | null
          grace_period_days?: number
          id?: string
          is_active?: boolean | null
          late_fee_type?: Database["public"]["Enums"]["discount_type"]
          late_fee_value?: number
          max_late_fee?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "late_fee_config_fee_structure_id_fkey"
            columns: ["fee_structure_id"]
            isOneToOne: false
            referencedRelation: "fee_structures"
            referencedColumns: ["id"]
          },
        ]
      }
      library_items: {
        Row: {
          assignment_id: string | null
          board: string | null
          class_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          grade: string | null
          id: string
          subject: string
          title: string
          topic_id: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_id?: string | null
          board?: string | null
          class_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          grade?: string | null
          id?: string
          subject: string
          title: string
          topic_id?: string | null
          url?: string | null
        }
        Update: {
          assignment_id?: string | null
          board?: string | null
          class_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          grade?: string | null
          id?: string
          subject?: string
          title?: string
          topic_id?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "library_items_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_items_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_items_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "curriculum_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      message_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          message_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          message_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_read_receipts: {
        Row: {
          id: string
          message_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          message_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          message_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_read_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          edited_at: string | null
          id: string
          priority: Database["public"]["Enums"]["message_priority"] | null
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          edited_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["message_priority"] | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["message_priority"] | null
          sender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      messaging_settings_test_limits: {
        Row: {
          kind: string
          last_test_at: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          last_test_at?: string
        }
        Update: {
          kind?: string
          last_test_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          dedupe_key: string | null
          email_after: string | null
          email_attempts: number
          email_status: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          metadata: Json | null
          phone_after: string | null
          phone_attempts: number
          phone_error: string | null
          phone_message_id: string | null
          phone_status: string
          student_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key?: string | null
          email_after?: string | null
          email_attempts?: number
          email_status?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          metadata?: Json | null
          phone_after?: string | null
          phone_attempts?: number
          phone_error?: string | null
          phone_message_id?: string | null
          phone_status?: string
          student_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string | null
          email_after?: string | null
          email_attempts?: number
          email_status?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          metadata?: Json | null
          phone_after?: string | null
          phone_attempts?: number
          phone_error?: string | null
          phone_message_id?: string | null
          phone_status?: string
          student_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      offline_test_scores: {
        Row: {
          created_at: string
          entered_by: string | null
          grade: string | null
          id: string
          obtained_marks: number
          percentage: number
          remarks: string | null
          student_id: string
          test_id: string
          total_marks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entered_by?: string | null
          grade?: string | null
          id?: string
          obtained_marks: number
          percentage: number
          remarks?: string | null
          student_id: string
          test_id: string
          total_marks: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          entered_by?: string | null
          grade?: string | null
          id?: string
          obtained_marks?: number
          percentage?: number
          remarks?: string | null
          student_id?: string
          test_id?: string
          total_marks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offline_test_scores_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offline_test_scores_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_summaries: {
        Row: {
          body: string
          date_from: string
          date_to: string
          id: string
          sent_at: string
          sent_by: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          date_from: string
          date_to: string
          id?: string
          sent_at?: string
          sent_by?: string | null
          student_id: string
        }
        Update: {
          body?: string
          date_from?: string
          date_to?: string
          id?: string
          sent_at?: string
          sent_by?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_summaries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      parents: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          login_email: string | null
          notification_email: string | null
          phone: string | null
          relationship: string | null
          student_id: string
          updated_at: string
          user_id: string | null
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          login_email?: string | null
          notification_email?: string | null
          phone?: string | null
          relationship?: string | null
          student_id: string
          updated_at?: string
          user_id?: string | null
          whatsapp_number?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          login_email?: string | null
          notification_email?: string | null
          phone?: string | null
          relationship?: string | null
          student_id?: string
          updated_at?: string
          user_id?: string | null
          whatsapp_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parents_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_links: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          expires_at: string | null
          id: string
          link_id: string
          short_url: string | null
          status: string
          student_fee_id: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          link_id: string
          short_url?: string | null
          status?: string
          student_fee_id: string
          student_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          link_id?: string
          short_url?: string | null
          status?: string
          student_fee_id?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_links_student_fee_id_fkey"
            columns: ["student_fee_id"]
            isOneToOne: false
            referencedRelation: "student_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_links_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_refunds: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          payment_transaction_id: string
          processed_at: string | null
          processed_by: string | null
          razorpay_refund_id: string | null
          reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_transaction_id: string
          processed_at?: string | null
          processed_by?: string | null
          razorpay_refund_id?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_transaction_id?: string
          processed_at?: string | null
          processed_by?: string | null
          razorpay_refund_id?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_refunds_payment_transaction_id_fkey"
            columns: ["payment_transaction_id"]
            isOneToOne: false
            referencedRelation: "payment_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount: number
          contact: string | null
          created_at: string
          currency: string
          email: string | null
          id: string
          notes: Json | null
          payment_method: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          status: string
          student_fee_id: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          contact?: string | null
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          notes?: Json | null
          payment_method?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: string
          student_fee_id: string
          student_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          contact?: string | null
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          notes?: Json | null
          payment_method?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: string
          student_fee_id?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_student_fee_id_fkey"
            columns: ["student_fee_id"]
            isOneToOne: false
            referencedRelation: "student_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_alert_consents: {
        Row: {
          agreed_at: string
          number: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string
          number: string
          user_id: string
        }
        Update: {
          agreed_at?: string
          number?: string
          user_id?: string
        }
        Relationships: []
      }
      phone_login_challenges: {
        Row: {
          attempts: number
          client_secret_hash: string | null
          consumed: boolean
          created_at: string
          expires_at: string
          id: string
          ip_hash: string
          owner_id: string | null
          phone: string
          purpose: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          client_secret_hash?: string | null
          consumed?: boolean
          created_at?: string
          expires_at?: string
          id?: string
          ip_hash: string
          owner_id?: string | null
          phone: string
          purpose: string
          verified?: boolean
        }
        Update: {
          attempts?: number
          client_secret_hash?: string | null
          consumed?: boolean
          created_at?: string
          expires_at?: string
          id?: string
          ip_hash?: string
          owner_id?: string | null
          phone?: string
          purpose?: string
          verified?: boolean
        }
        Relationships: []
      }
      phone_login_settings: {
        Row: {
          account_sid: string | null
          enabled: boolean
          encrypted_auth_token: string | null
          id: boolean
          updated_at: string
          verify_service_sid: string | null
        }
        ComputedFields: never
        Insert: {
          account_sid?: string | null
          enabled?: boolean
          encrypted_auth_token?: string | null
          id?: boolean
          updated_at?: string
          verify_service_sid?: string | null
        }
        Update: {
          account_sid?: string | null
          enabled?: boolean
          encrypted_auth_token?: string | null
          id?: boolean
          updated_at?: string
          verify_service_sid?: string | null
        }
        Relationships: []
      }
      practice_answers: {
        Row: {
          answered_at: string | null
          counted: boolean
          is_correct: boolean | null
          position: number
          question_id: string | null
          selected: string | null
          session_id: string
          subject: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          counted?: boolean
          is_correct?: boolean | null
          position: number
          question_id?: string | null
          selected?: string | null
          session_id: string
          subject: string
          topic: string
        }
        Update: {
          answered_at?: string | null
          counted?: boolean
          is_correct?: boolean | null
          position?: number
          question_id?: string | null
          selected?: string | null
          session_id?: string
          subject?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "practice_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_sessions: {
        Row: {
          created_at: string
          id: string
          student_id: string
          subject: string
          topic: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          student_id: string
          subject: string
          topic?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          student_id?: string
          subject?: string
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "practice_sessions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      questions: {
        Row: {
          answer_image_url: string | null
          board: string | null
          correct_answer: string | null
          created_at: string | null
          created_by: string | null
          difficulty_level: string | null
          explanation: string | null
          for_practice: boolean
          grade: string | null
          id: string
          image_url: string | null
          marks: number
          options: Json | null
          question_text: string
          question_type: Database["public"]["Enums"]["question_type"]
          subject: string
          topic: string | null
          updated_at: string | null
          can_practise: boolean | null
          practice_solution: Json | null
        }
        ComputedFields: "can_practise" | "practice_solution"
        Insert: {
          answer_image_url?: string | null
          board?: string | null
          correct_answer?: string | null
          created_at?: string | null
          created_by?: string | null
          difficulty_level?: string | null
          explanation?: string | null
          for_practice?: boolean
          grade?: string | null
          id?: string
          image_url?: string | null
          marks?: number
          options?: Json | null
          question_text: string
          question_type: Database["public"]["Enums"]["question_type"]
          subject: string
          topic?: string | null
          updated_at?: string | null
        }
        Update: {
          answer_image_url?: string | null
          board?: string | null
          correct_answer?: string | null
          created_at?: string | null
          created_by?: string | null
          difficulty_level?: string | null
          explanation?: string | null
          for_practice?: boolean
          grade?: string | null
          id?: string
          image_url?: string | null
          marks?: number
          options?: Json | null
          question_text?: string
          question_type?: Database["public"]["Enums"]["question_type"]
          subject?: string
          topic?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      receipt_counters: {
        Row: {
          last_number: number
          series: string
        }
        ComputedFields: never
        Insert: {
          last_number: number
          series: string
        }
        Update: {
          last_number?: number
          series?: string
        }
        Relationships: []
      }
      recurring_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          frequency: string
          id: string
          is_active: boolean
          next_payment_date: string
          razorpay_subscription_id: string | null
          start_date: string
          student_fee_id: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          next_payment_date: string
          razorpay_subscription_id?: string | null
          start_date: string
          student_fee_id: string
          student_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          next_payment_date?: string
          razorpay_subscription_id?: string | null
          start_date?: string
          student_fee_id?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_payments_student_fee_id_fkey"
            columns: ["student_fee_id"]
            isOneToOne: false
            referencedRelation: "student_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_attempts: {
        Row: {
          created_at: string
          id: number
          kind: string
          network: unknown
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          kind: string
          network?: unknown
        }
        Update: {
          created_at?: string
          id?: never
          kind?: string
          network?: unknown
        }
        Relationships: []
      }
      report_cards: {
        Row: {
          academic_year: string
          attendance: Json | null
          class_rank: number | null
          created_at: string | null
          date_from: string | null
          date_to: string | null
          file_path: string | null
          generated_by: string | null
          generated_date: string | null
          id: string
          overall_grade: string | null
          overall_percentage: number | null
          principal_remarks: string | null
          published_at: string | null
          student_id: string
          subjects: NonNullable<Json>
          teacher_remarks: string | null
          term: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          attendance?: Json | null
          class_rank?: number | null
          created_at?: string | null
          date_from?: string | null
          date_to?: string | null
          file_path?: string | null
          generated_by?: string | null
          generated_date?: string | null
          id?: string
          overall_grade?: string | null
          overall_percentage?: number | null
          principal_remarks?: string | null
          published_at?: string | null
          student_id: string
          subjects?: NonNullable<Json>
          teacher_remarks?: string | null
          term: string
          updated_at?: string | null
        }
        Update: {
          academic_year?: string
          attendance?: Json | null
          class_rank?: number | null
          created_at?: string | null
          date_from?: string | null
          date_to?: string | null
          file_path?: string | null
          generated_by?: string | null
          generated_date?: string | null
          id?: string
          overall_grade?: string | null
          overall_percentage?: number | null
          principal_remarks?: string | null
          published_at?: string | null
          student_id?: string
          subjects?: NonNullable<Json>
          teacher_remarks?: string | null
          term?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_cards_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_cards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      report_configurations: {
        Row: {
          category: string
          chart_config: Json | null
          columns: Json | null
          created_at: string | null
          created_by: string | null
          description: string | null
          filters: Json | null
          id: string
          is_public: boolean | null
          name: string
          report_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          chart_config?: Json | null
          columns?: Json | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          filters?: Json | null
          id?: string
          is_public?: boolean | null
          name: string
          report_type: string
          updated_at?: string | null
        }
        Update: {
          category?: string
          chart_config?: Json | null
          columns?: Json | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          filters?: Json | null
          id?: string
          is_public?: boolean | null
          name?: string
          report_type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      report_runs: {
        Row: {
          completed_at: string | null
          error_message: string | null
          file_path: string | null
          id: string
          report_config_id: string | null
          result_data: Json | null
          run_by: string | null
          scheduled_report_id: string | null
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error_message?: string | null
          file_path?: string | null
          id?: string
          report_config_id?: string | null
          result_data?: Json | null
          run_by?: string | null
          scheduled_report_id?: string | null
          started_at?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          error_message?: string | null
          file_path?: string | null
          id?: string
          report_config_id?: string | null
          result_data?: Json | null
          run_by?: string | null
          scheduled_report_id?: string | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_runs_report_config_id_fkey"
            columns: ["report_config_id"]
            isOneToOne: false
            referencedRelation: "report_configurations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_runs_scheduled_report_id_fkey"
            columns: ["scheduled_report_id"]
            isOneToOne: false
            referencedRelation: "scheduled_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_reports: {
        Row: {
          created_at: string | null
          created_by: string | null
          cron_expression: string | null
          format: string
          id: string
          is_active: boolean | null
          last_run_at: string | null
          name: string
          next_run_at: string | null
          recipients: Json | null
          report_config_id: string | null
          schedule_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          cron_expression?: string | null
          format?: string
          id?: string
          is_active?: boolean | null
          last_run_at?: string | null
          name: string
          next_run_at?: string | null
          recipients?: Json | null
          report_config_id?: string | null
          schedule_type: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          cron_expression?: string | null
          format?: string
          id?: string
          is_active?: boolean | null
          last_run_at?: string | null
          name?: string
          next_run_at?: string | null
          recipients?: Json | null
          report_config_id?: string | null
          schedule_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_reports_report_config_id_fkey"
            columns: ["report_config_id"]
            isOneToOne: false
            referencedRelation: "report_configurations"
            referencedColumns: ["id"]
          },
        ]
      }
      school_events: {
        Row: {
          alerted_at: string | null
          audience: string | null
          class_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          event_date: string
          event_type: string
          grade: string | null
          id: string
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          alerted_at?: string | null
          audience?: string | null
          class_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          event_date: string
          event_type: string
          grade?: string | null
          id?: string
          title: string
          updated_at?: string | null
        }
        Update: {
          alerted_at?: string | null
          audience?: string | null
          class_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          event_date?: string
          event_type?: string
          grade?: string | null
          id?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_events_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          contact_info_color: string | null
          contact_info_font_size: number | null
          contact_person: string | null
          created_at: string
          favicon_url: string | null
          id: string
          institute_name: string
          institute_name_color: string | null
          institute_name_font_size: number | null
          logo_dark_url: string | null
          logo_light_url: string | null
          logo_url: string | null
          phone_number: string | null
          promo_video_url: string | null
          updated_at: string
          use_logo_in_watermark: boolean | null
          watermark_text: string | null
        }
        ComputedFields: never
        Insert: {
          contact_info_color?: string | null
          contact_info_font_size?: number | null
          contact_person?: string | null
          created_at?: string
          favicon_url?: string | null
          id?: string
          institute_name?: string
          institute_name_color?: string | null
          institute_name_font_size?: number | null
          logo_dark_url?: string | null
          logo_light_url?: string | null
          logo_url?: string | null
          phone_number?: string | null
          promo_video_url?: string | null
          updated_at?: string
          use_logo_in_watermark?: boolean | null
          watermark_text?: string | null
        }
        Update: {
          contact_info_color?: string | null
          contact_info_font_size?: number | null
          contact_person?: string | null
          created_at?: string
          favicon_url?: string | null
          id?: string
          institute_name?: string
          institute_name_color?: string | null
          institute_name_font_size?: number | null
          logo_dark_url?: string | null
          logo_light_url?: string | null
          logo_url?: string | null
          phone_number?: string | null
          promo_video_url?: string | null
          updated_at?: string
          use_logo_in_watermark?: boolean | null
          watermark_text?: string | null
        }
        Relationships: []
      }
      staff_members: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          job_title: string
          permissions: string[]
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id?: string
          is_active?: boolean
          job_title?: string
          permissions?: string[]
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          job_title?: string
          permissions?: string[]
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_answers: {
        Row: {
          answer_text: string | null
          created_at: string
          id: string
          is_correct: boolean | null
          marks_assigned: number | null
          marks_obtained: number | null
          question_id: string
          selected_option: string | null
          submission_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_text?: string | null
          created_at?: string
          id?: string
          is_correct?: boolean | null
          marks_assigned?: number | null
          marks_obtained?: number | null
          question_id: string
          selected_option?: string | null
          submission_id: string
          updated_at?: string
        }
        Update: {
          answer_text?: string | null
          created_at?: string
          id?: string
          is_correct?: boolean | null
          marks_assigned?: number | null
          marks_obtained?: number | null
          question_id?: string
          selected_option?: string | null
          submission_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_answers_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "test_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      student_classes: {
        Row: {
          class_id: string | null
          enrolled_at: string | null
          id: string
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          enrolled_at?: string | null
          id?: string
          student_id?: string | null
        }
        Update: {
          class_id?: string | null
          enrolled_at?: string | null
          id?: string
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_classes_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_classes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_discounts: {
        Row: {
          applied_date: string
          created_at: string
          discount_id: string
          expiry_date: string | null
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          applied_date?: string
          created_at?: string
          discount_id: string
          expiry_date?: string | null
          id?: string
          student_id: string
        }
        Update: {
          applied_date?: string
          created_at?: string
          discount_id?: string
          expiry_date?: string | null
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_discounts_discount_id_fkey"
            columns: ["discount_id"]
            isOneToOne: false
            referencedRelation: "fee_discounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_discounts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_fees: {
        Row: {
          academic_year: string
          assigned_date: string
          billing_frequency: Database["public"]["Enums"]["fee_frequency"] | null
          billing_month: string | null
          created_at: string
          discount_amount: number | null
          due_date: string
          fee_structure_id: string
          final_amount: number
          id: string
          late_fee_amount: number
          late_fee_applied_on: string | null
          student_id: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          assigned_date?: string
          billing_frequency?:
            | Database["public"]["Enums"]["fee_frequency"]
            | null
          billing_month?: string | null
          created_at?: string
          discount_amount?: number | null
          due_date: string
          fee_structure_id: string
          final_amount: number
          id?: string
          late_fee_amount?: number
          late_fee_applied_on?: string | null
          student_id: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          academic_year?: string
          assigned_date?: string
          billing_frequency?:
            | Database["public"]["Enums"]["fee_frequency"]
            | null
          billing_month?: string | null
          created_at?: string
          discount_amount?: number | null
          due_date?: string
          fee_structure_id?: string
          final_amount?: number
          id?: string
          late_fee_amount?: number
          late_fee_applied_on?: string | null
          student_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_fees_fee_structure_id_fkey"
            columns: ["fee_structure_id"]
            isOneToOne: false
            referencedRelation: "fee_structures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_fees_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_follow_ups: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string
          signs: string[]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
          signs?: string[]
          student_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          signs?: string[]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_follow_ups_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_health: {
        Row: {
          blood_group: string | null
          id: string
          medical_conditions: string | null
          special_requirements: string | null
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blood_group?: string | null
          id?: string
          medical_conditions?: string | null
          special_requirements?: string | null
          student_id: string
          updated_at?: string
        }
        Update: {
          blood_group?: string | null
          id?: string
          medical_conditions?: string | null
          special_requirements?: string | null
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_health_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_registrations: {
        Row: {
          academic_year: string | null
          address: string | null
          address_line1: string | null
          admin_notified_at: string | null
          alternate_phone_number: string | null
          approval_date: string | null
          approval_status: string | null
          approved_by: string | null
          blood_group: string | null
          board: string | null
          city: string | null
          country: string | null
          created_at: string | null
          date_of_birth: string | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_number: string | null
          first_name: string
          gender: string | null
          grade: string | null
          id: string
          last_name: string | null
          medical_conditions: string | null
          middle_name: string | null
          occupation: string | null
          parent_email: string | null
          parent_email_verified: boolean | null
          parent_name: string | null
          parent_phone: string | null
          parent_relationship: string | null
          parent_verification_token: string | null
          phone: string | null
          phone_number: string | null
          postal_code: string | null
          previous_school: string | null
          profile_photo_url: string | null
          registration_access_token: string | null
          registration_date: string | null
          registration_source: string | null
          rejection_email_sent_at: string | null
          rejection_reason: string | null
          roll_number: string | null
          school_name: string | null
          special_requirements: string | null
          state: string | null
          student_email_verified: boolean | null
          student_verification_token: string | null
          updated_at: string | null
          verification_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          address?: string | null
          address_line1?: string | null
          admin_notified_at?: string | null
          alternate_phone_number?: string | null
          approval_date?: string | null
          approval_status?: string | null
          approved_by?: string | null
          blood_group?: string | null
          board?: string | null
          city?: string | null
          country?: string | null
          created_at?: string | null
          date_of_birth?: string | null
          email: string
          emergency_contact_name?: string | null
          emergency_contact_number?: string | null
          first_name: string
          gender?: string | null
          grade?: string | null
          id?: string
          last_name?: string | null
          medical_conditions?: string | null
          middle_name?: string | null
          occupation?: string | null
          parent_email?: string | null
          parent_email_verified?: boolean | null
          parent_name?: string | null
          parent_phone?: string | null
          parent_relationship?: string | null
          parent_verification_token?: string | null
          phone?: string | null
          phone_number?: string | null
          postal_code?: string | null
          previous_school?: string | null
          profile_photo_url?: string | null
          registration_access_token?: string | null
          registration_date?: string | null
          registration_source?: string | null
          rejection_email_sent_at?: string | null
          rejection_reason?: string | null
          roll_number?: string | null
          school_name?: string | null
          special_requirements?: string | null
          state?: string | null
          student_email_verified?: boolean | null
          student_verification_token?: string | null
          updated_at?: string | null
          verification_sent_at?: string | null
        }
        Update: {
          academic_year?: string | null
          address?: string | null
          address_line1?: string | null
          admin_notified_at?: string | null
          alternate_phone_number?: string | null
          approval_date?: string | null
          approval_status?: string | null
          approved_by?: string | null
          blood_group?: string | null
          board?: string | null
          city?: string | null
          country?: string | null
          created_at?: string | null
          date_of_birth?: string | null
          email?: string
          emergency_contact_name?: string | null
          emergency_contact_number?: string | null
          first_name?: string
          gender?: string | null
          grade?: string | null
          id?: string
          last_name?: string | null
          medical_conditions?: string | null
          middle_name?: string | null
          occupation?: string | null
          parent_email?: string | null
          parent_email_verified?: boolean | null
          parent_name?: string | null
          parent_phone?: string | null
          parent_relationship?: string | null
          parent_verification_token?: string | null
          phone?: string | null
          phone_number?: string | null
          postal_code?: string | null
          previous_school?: string | null
          profile_photo_url?: string | null
          registration_access_token?: string | null
          registration_date?: string | null
          registration_source?: string | null
          rejection_email_sent_at?: string | null
          rejection_reason?: string | null
          roll_number?: string | null
          school_name?: string | null
          special_requirements?: string | null
          state?: string | null
          student_email_verified?: boolean | null
          student_verification_token?: string | null
          updated_at?: string | null
          verification_sent_at?: string | null
        }
        Relationships: []
      }
      student_subjects: {
        Row: {
          created_at: string
          id: string
          student_id: string
          subject_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          student_id: string
          subject_name: string
        }
        Update: {
          created_at?: string
          id?: string
          student_id?: string
          subject_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_subjects_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          address: string | null
          blood_group: string | null
          board: string | null
          created_at: string
          date_of_birth: string | null
          email: string
          enrollment_status:
            | Database["public"]["Enums"]["enrollment_status"]
            | null
          full_name: string
          grade: string | null
          id: string
          login_email: string | null
          medical_conditions: string | null
          monthly_billing_start: string | null
          monthly_fee: number | null
          monthly_fee_structure_id: string | null
          notification_email: string | null
          phone: string | null
          photo_url: string | null
          special_requirements: string | null
          student_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          blood_group?: string | null
          board?: string | null
          created_at?: string
          date_of_birth?: string | null
          email: string
          enrollment_status?:
            | Database["public"]["Enums"]["enrollment_status"]
            | null
          full_name: string
          grade?: string | null
          id?: string
          login_email?: string | null
          medical_conditions?: string | null
          monthly_billing_start?: string | null
          monthly_fee?: number | null
          monthly_fee_structure_id?: string | null
          notification_email?: string | null
          phone?: string | null
          photo_url?: string | null
          special_requirements?: string | null
          student_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string | null
          blood_group?: string | null
          board?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string
          enrollment_status?:
            | Database["public"]["Enums"]["enrollment_status"]
            | null
          full_name?: string
          grade?: string | null
          id?: string
          login_email?: string | null
          medical_conditions?: string | null
          monthly_billing_start?: string | null
          monthly_fee?: number | null
          monthly_fee_structure_id?: string | null
          notification_email?: string | null
          phone?: string | null
          photo_url?: string | null
          special_requirements?: string | null
          student_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "students_monthly_fee_structure_id_fkey"
            columns: ["monthly_fee_structure_id"]
            isOneToOne: false
            referencedRelation: "fee_structures"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          submission_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submission_attachments_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "assignment_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_corrections: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          student_id: string
          submission_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          student_id: string
          submission_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          student_id?: string
          submission_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submission_corrections_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_corrections_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "assignment_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_subjects: {
        Row: {
          created_at: string
          id: string
          subject_name: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          subject_name: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          id?: string
          subject_name?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_subjects_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string | null
          photo_url: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id?: string
          phone?: string | null
          photo_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          photo_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      test_questions: {
        Row: {
          created_at: string | null
          id: string
          marks: number
          question_id: string
          question_order: number
          test_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          marks: number
          question_id: string
          question_order: number
          test_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          marks?: number
          question_id?: string
          question_order?: number
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_questions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      test_submissions: {
        Row: {
          created_at: string
          grade: string | null
          id: string
          obtained_marks: number | null
          percentage: number | null
          remarks: string | null
          started_at: string
          status: Database["public"]["Enums"]["submission_status"]
          student_id: string
          submitted_at: string | null
          test_id: string
          total_marks: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grade?: string | null
          id?: string
          obtained_marks?: number | null
          percentage?: number | null
          remarks?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["submission_status"]
          student_id: string
          submitted_at?: string | null
          test_id: string
          total_marks?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          grade?: string | null
          id?: string
          obtained_marks?: number | null
          percentage?: number | null
          remarks?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["submission_status"]
          student_id?: string
          submitted_at?: string | null
          test_id?: string
          total_marks?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_submissions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          board: string | null
          class_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          duration_minutes: number
          ends_at: string | null
          grade: string | null
          id: string
          instructions: string | null
          is_template: boolean | null
          passing_marks: number
          scheduled_at: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["test_status"] | null
          subject: string
          template_name: string | null
          title: string
          topic: string | null
          total_marks: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          board?: string | null
          class_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          duration_minutes: number
          ends_at?: string | null
          grade?: string | null
          id?: string
          instructions?: string | null
          is_template?: boolean | null
          passing_marks: number
          scheduled_at?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["test_status"] | null
          subject: string
          template_name?: string | null
          title: string
          topic?: string | null
          total_marks: number
          updated_at?: string | null
        }
        Update: {
          board?: string | null
          class_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          duration_minutes?: number
          ends_at?: string | null
          grade?: string | null
          id?: string
          instructions?: string | null
          is_template?: boolean | null
          passing_marks?: number
          scheduled_at?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["test_status"] | null
          subject?: string
          template_name?: string | null
          title?: string
          topic?: string | null
          total_marks?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tests_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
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
      whatsapp_settings: {
        Row: {
          business_account_id: string
          encrypted_access_token: string
          encrypted_app_secret: string
          id: boolean
          last_error: string | null
          last_error_at: string | null
          phone_number_id: string
          updated_at: string
          verify_token: string
          webhook_confirmed_at: string | null
        }
        ComputedFields: never
        Insert: {
          business_account_id: string
          encrypted_access_token: string
          encrypted_app_secret: string
          id?: boolean
          last_error?: string | null
          last_error_at?: string | null
          phone_number_id: string
          updated_at?: string
          verify_token: string
          webhook_confirmed_at?: string | null
        }
        Update: {
          business_account_id?: string
          encrypted_access_token?: string
          encrypted_app_secret?: string
          id?: boolean
          last_error?: string | null
          last_error_at?: string | null
          phone_number_id?: string
          updated_at?: string
          verify_token?: string
          webhook_confirmed_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acting_user: { Args: Record<PropertyKey, never>; Returns: string }
      activity_subject: { Args: { r: Json }; Returns: string }
      agreed_phone: { Args: { p_user: string }; Returns: string }
      alert_types: {
        Args: Record<PropertyKey, never>
        Returns: {
          email_default: boolean
          phone_default: boolean
          type: string
        }[]
      }
      answer_is_correct: {
        Args: {
          p_correct: string
          p_options: Json
          p_selected: string
          p_type: Database["public"]["Enums"]["question_type"]
        }
        Returns: boolean
      }
      answer_practice: {
        Args: { p_question: string; p_selected?: string; p_session: string }
        Returns: Json
      }
      apply_late_fees: { Args: Record<PropertyKey, never>; Returns: number }
      assign_fee_plan: {
        Args: {
          p_amounts?: Json
          p_structure: string
          p_students: string[]
          p_use_saved_monthly?: boolean
        }
        Returns: number
      }
      call_job: { Args: { p_function: string }; Returns: undefined }
      can_correct_homework: { Args: { p_submission: string }; Returns: boolean }
      can_delete_assignment_file: { Args: { p_path: string }; Returns: boolean }
      can_download_assignment_file: {
        Args: { p_path: string }
        Returns: boolean
      }
      can_manage_class: { Args: { p_class: string }; Returns: boolean }
      can_practise: {
        Args: {
          q: Omit<
            Database["public"]["Tables"]["questions"]["Row"],
            Database["public"]["Tables"]["questions"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      can_publish_announcement: {
        Args: {
          p_audience: Database["public"]["Enums"]["announcement_audience"]
          p_class_id: string
        }
        Returns: boolean
      }
      can_read_doubt: { Args: { p_doubt: string }; Returns: boolean }
      can_read_library_item: {
        Args: { p_board: string; p_class: string; p_grade: string }
        Returns: boolean
      }
      can_read_released_assignment: {
        Args: { p_assignment: string; p_student: string }
        Returns: boolean
      }
      can_record_homework: {
        Args: { p_assignment: string; p_student: string }
        Returns: boolean
      }
      can_see_progress: { Args: { p_student: string }; Returns: boolean }
      can_view_profile_photo: {
        Args: { p_owner: string; p_path: string }
        Returns: boolean
      }
      can_view_school_event: {
        Args: { p_audience: string; p_class_id: string; p_grade: string }
        Returns: boolean
      }
      can_write_about_student: { Args: { p_student: string }; Returns: boolean }
      check_class_time_overlap: {
        Args: {
          p_class_id?: string
          p_end_time: string
          p_start_time: string
          p_teacher_id: string
          p_weekdays: string[]
        }
        Returns: {
          conflicting_class_id: string
          conflicting_class_name: string
          conflicting_end_time: string
          conflicting_start_time: string
          conflicting_weekdays: string[]
          has_overlap: boolean
        }[]
      }
      child_homework: { Args: { p_student: string }; Returns: string[] }
      claim_ai_draft: { Args: { p_kind: string }; Returns: undefined }
      claim_alert_emails: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          id: string
          link: string
          message: string
          person: string
          title: string
        }[]
      }
      claim_messaging_settings_test: {
        Args: { p_kind: string }
        Returns: boolean
      }
      claim_phone_alerts: {
        Args: Record<PropertyKey, never>
        Returns: {
          body: string
          id: string
          number: string
          type: string
        }[]
      }
      claim_phone_challenge: {
        Args: { p_consume?: boolean; p_id: string }
        Returns: {
          attempts: number
          client_secret_hash: string | null
          consumed: boolean
          created_at: string
          expires_at: string
          id: string
          ip_hash: string
          owner_id: string | null
          phone: string
          purpose: string
          verified: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "phone_login_challenges"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_registration_attempt: {
        Args: { p_address: string; p_kind: string }
        Returns: boolean
      }
      claim_scheduled_reports: {
        Args: { p_schedule?: string }
        Returns: {
          filters: Json
          name: string
          recipients: Json
          report: string
          run_id: string
        }[]
      }
      class_topics: { Args: { p_class: string }; Returns: Json }
      clock: { Args: { p_time: string }; Returns: string }
      conversation_people: {
        Args: { p_conversation: string }
        Returns: {
          full_name: string
          user_id: string
        }[]
      }
      credit_online_payment: {
        Args: {
          p_amount_paise: number
          p_currency: string
          p_order_id: string
          p_payment_id: string
          p_signature?: string
        }
        Returns: Json
      }
      credit_payment_link: {
        Args: {
          p_amount_paise: number
          p_currency: string
          p_link_id: string
          p_order_id: string
          p_payment_id: string
        }
        Returns: Json
      }
      doubt_people: {
        Args: { p_doubts: string[] }
        Returns: {
          item: string
          mine: boolean
          person: string
        }[]
      }
      early_warnings: {
        Args: Record<PropertyKey, never>
        Returns: {
          classes: string
          follow_up: Json
          full_name: string
          grade: string
          handled: boolean
          level: string
          signs: Json
          student_code: string
          student_id: string
        }[]
      }
      family_can_read_correction: {
        Args: { p_submission: string }
        Returns: boolean
      }
      family_can_read_test: { Args: { p_test: string }; Returns: boolean }
      finish_alert_emails: {
        Args: { p_no_address: string[]; p_retry: string[]; p_sent: string[] }
        Returns: undefined
      }
      finish_phone_alert: {
        Args: {
          p_error?: string
          p_id: string
          p_message_id?: string
          p_outcome: string
        }
        Returns: undefined
      }
      follow_up_student: {
        Args: { p_note: string; p_student: string }
        Returns: undefined
      }
      generate_monthly_student_charges: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      generate_student_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_branding_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      get_practice: { Args: { p_session: string }; Returns: Json }
      get_test_questions: {
        Args: { p_test: string }
        Returns: {
          id: string
          image_url: string
          marks: number
          options: Json
          question_text: string
          question_type: Database["public"]["Enums"]["question_type"]
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      homework_is_for_student: {
        Args: { p_assignment: string; p_student: string }
        Returns: boolean
      }
      homework_students: {
        Args: { p_assignment: string }
        Returns: {
          full_name: string
          id: string
        }[]
      }
      is_job_key: { Args: { p_key: string }; Returns: boolean }
      letter_grade: { Args: { p_percentage: number }; Returns: string }
      messaging_contacts: {
        Args: Record<PropertyKey, never>
        Returns: {
          detail: string
          full_name: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      my_alert_choices: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: boolean
          phone: boolean
          type: string
        }[]
      }
      my_part_in_doubt: { Args: { p_doubt: string }; Returns: string }
      my_phone_alerts: {
        Args: Record<PropertyKey, never>
        Returns: {
          agreed: boolean
          available: boolean
          number: string
        }[]
      }
      my_practice: {
        Args: Record<PropertyKey, never>
        Returns: {
          answered: number
          correct: number
          created_at: string
          id: string
          subject: string
          topic: string
          total: number
        }[]
      }
      my_student_in_class: { Args: { p_class: string }; Returns: string }
      next_report_run: { Args: { p_type: string }; Returns: string }
      normalize_contact_phone: { Args: { p: string }; Returns: string }
      notify_class: {
        Args: {
          p_class: string
          p_key: string
          p_message: string
          p_title: string
        }
        Returns: undefined
      }
      notify_family: {
        Args: {
          p_delay?: string
          p_email?: boolean
          p_key: string
          p_link: string
          p_message: string
          p_student: string
          p_student_link?: string
          p_student_message?: string
          p_title: string
          p_type: string
        }
        Returns: undefined
      }
      notify_user: {
        Args: {
          p_again?: boolean
          p_delay?: string
          p_email?: boolean
          p_key: string
          p_link: string
          p_message: string
          p_student?: string
          p_title: string
          p_type: string
          p_user: string
        }
        Returns: undefined
      }
      parent_can_read_assignment: {
        Args: { p_assignment: string }
        Returns: boolean
      }
      parent_has_access_to_class: {
        Args: { p_class: string }
        Returns: boolean
      }
      parent_has_access_to_student: {
        Args: { _student_id: string; _user_id: string }
        Returns: boolean
      }
      parent_phone: { Args: { p_user: string }; Returns: string }
      person_name: { Args: { p_user: string }; Returns: string }
      phone_alert_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          agreed: number
          delivered: number
          failed: number
          sent: number
        }[]
      }
      phone_login_accounts: {
        Args: { p_phone: string }
        Returns: {
          label: string
          record_id: string
          role: string
          user_id: string
        }[]
      }
      practice_pool: {
        Args: { p_student: string }
        Returns: {
          difficulty: number
          question_id: string
          subject: string
          topic: string
        }[]
      }
      practice_solution: {
        Args: {
          q: Omit<
            Database["public"]["Tables"]["questions"]["Row"],
            Database["public"]["Tables"]["questions"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      prepare_report_cards: {
        Args: {
          p_class: string
          p_from: string
          p_term: string
          p_to: string
          p_year: string
        }
        Returns: number
      }
      profile_photo_path: { Args: { p_reference: string }; Returns: string }
      progress_facts: {
        Args: { p_from: string; p_student: string; p_to: string }
        Returns: Json
      }
      publish_report_cards: {
        Args: { p_cards: string[]; p_publish: boolean }
        Returns: number
      }
      question_choices: {
        Args: {
          p_options: Json
          p_type: Database["public"]["Enums"]["question_type"]
        }
        Returns: string[]
      }
      receipt_series: {
        Args: { p_amount: number; p_paid_at: string }
        Returns: string
      }
      record_online_refund: {
        Args: {
          p_amount_paise: number
          p_notes?: string
          p_payment_id: string
          p_processed_by?: string
          p_reason?: string
          p_refund_id: string
          p_status: string
        }
        Returns: Json
      }
      record_phone_delivery: {
        Args: { p_delivered: boolean; p_error?: string; p_message_id: string }
        Returns: undefined
      }
      record_student_fee_payment: {
        Args: {
          p_amount: number
          p_notes?: string
          p_payment_method: string
          p_student_fee_id: string
          p_transaction_id?: string
        }
        Returns: string
      }
      recurring_fee_balance: {
        Args: { p_fee_id: string; p_student_id: string }
        Returns: number
      }
      registrations_for_review: {
        Args: { p_status?: string }
        Returns: {
          academic_year: string | null
          address: string | null
          address_line1: string | null
          admin_notified_at: string | null
          alternate_phone_number: string | null
          approval_date: string | null
          approval_status: string | null
          approved_by: string | null
          blood_group: string | null
          board: string | null
          city: string | null
          country: string | null
          created_at: string | null
          date_of_birth: string | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_number: string | null
          first_name: string
          gender: string | null
          grade: string | null
          id: string
          last_name: string | null
          medical_conditions: string | null
          middle_name: string | null
          occupation: string | null
          parent_email: string | null
          parent_email_verified: boolean | null
          parent_name: string | null
          parent_phone: string | null
          parent_relationship: string | null
          parent_verification_token: string | null
          phone: string | null
          phone_number: string | null
          postal_code: string | null
          previous_school: string | null
          profile_photo_url: string | null
          registration_access_token: string | null
          registration_date: string | null
          registration_source: string | null
          rejection_email_sent_at: string | null
          rejection_reason: string | null
          roll_number: string | null
          school_name: string | null
          special_requirements: string | null
          state: string | null
          student_email_verified: boolean | null
          student_verification_token: string | null
          updated_at: string | null
          verification_sent_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "student_registrations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      report_period: {
        Args: { p_filters: Json }
        Returns: Record<string, unknown>
      }
      review_registration: {
        Args: { p_changes: Json; p_id: string }
        Returns: undefined
      }
      run_alerts: { Args: Record<PropertyKey, never>; Returns: undefined }
      run_event_alerts: { Args: Record<PropertyKey, never>; Returns: undefined }
      run_report: {
        Args: { p_filters?: Json; p_report: string }
        Returns: Json
      }
      rupees: { Args: { p_amount: number }; Returns: string }
      set_phone_alerts: {
        Args: { p_number?: string; p_on: boolean }
        Returns: undefined
      }
      short_date: { Args: { p_date: string }; Returns: string }
      staff_can: { Args: { p_area?: string }; Returns: boolean }
      staff_member_can: {
        Args: { p_area?: string; p_user: string }
        Returns: boolean
      }
      start_practice: {
        Args: {
          p_again?: string
          p_count?: number
          p_subject: string
          p_topic?: string
        }
        Returns: string
      }
      stop_phone_alerts: { Args: { p_number: string }; Returns: undefined }
      student_assigned_to_class: {
        Args: { student_class_id: string; user_id_param: string }
        Returns: boolean
      }
      student_has_access_to_class: {
        Args: { class_id_param: string; user_id_param: string }
        Returns: boolean
      }
      student_is_assigned_to_assignment: {
        Args: { _assignment_id: string; _student_id: string }
        Returns: boolean
      }
      teacher_can_manage_test: { Args: { p_test: string }; Returns: boolean }
      teacher_has_access_to_class: {
        Args: { _class_id: string; _user_id: string }
        Returns: boolean
      }
      teacher_has_access_to_parent: {
        Args: { _parent_student_id: string; _user_id: string }
        Returns: boolean
      }
      teacher_has_students_in_class: {
        Args: { student_id_param: string; user_id_param: string }
        Returns: boolean
      }
      topic_levels: {
        Args: { p_students: string[] }
        Returns: {
          last_on: string
          level: string
          percentage: number
          practice_percentage: number
          questions: number
          student_id: string
          subject: string
          test_percentage: number
          topic: string
        }[]
      }
      topic_progress: {
        Args: { p_student: string }
        Returns: {
          available: number
          last_on: string
          level: string
          percentage: number
          practice_percentage: number
          questions: number
          subject: string
          test_percentage: number
          topic: string
        }[]
      }
      topic_results: {
        Args: { p_students: string[] }
        Returns: {
          answered_at: string
          practice: boolean
          share: number
          student_id: string
          subject: string
          topic: string
          weight: number
        }[]
      }
      user_is_conversation_participant: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      warning_signs: {
        Args: { p_students: string[] }
        Returns: {
          detail: string
          sign: string
          student_id: string
        }[]
      }
    }
    Enums: {
      announcement_audience:
        | "all"
        | "students"
        | "teachers"
        | "parents"
        | "class"
      app_role: "student" | "teacher" | "parent" | "admin" | "staff"
      assignment_status: "draft" | "published" | "archived"
      attendance_status: "present" | "absent" | "late" | "excused"
      difficulty_level: "easy" | "medium" | "hard"
      discount_type: "percentage" | "fixed_amount"
      enrollment_status: "active" | "inactive" | "graduated"
      fee_frequency: "monthly" | "quarterly" | "annual" | "one_time"
      fee_type_enum:
        | "tuition"
        | "exam"
        | "library"
        | "transport"
        | "sports"
        | "laboratory"
        | "other"
      message_priority: "normal" | "high" | "urgent"
      question_type: "mcq" | "descriptive" | "true_false"
      submission_status: "in_progress" | "submitted" | "graded"
      test_status: "draft" | "scheduled" | "active" | "completed" | "archived"
      user_role: "student" | "teacher" | "parent" | "admin"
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
      announcement_audience: [
        "all",
        "students",
        "teachers",
        "parents",
        "class",
      ],
      app_role: ["student", "teacher", "parent", "admin", "staff"],
      assignment_status: ["draft", "published", "archived"],
      attendance_status: ["present", "absent", "late", "excused"],
      difficulty_level: ["easy", "medium", "hard"],
      discount_type: ["percentage", "fixed_amount"],
      enrollment_status: ["active", "inactive", "graduated"],
      fee_frequency: ["monthly", "quarterly", "annual", "one_time"],
      fee_type_enum: [
        "tuition",
        "exam",
        "library",
        "transport",
        "sports",
        "laboratory",
        "other",
      ],
      message_priority: ["normal", "high", "urgent"],
      question_type: ["mcq", "descriptive", "true_false"],
      submission_status: ["in_progress", "submitted", "graded"],
      test_status: ["draft", "scheduled", "active", "completed", "archived"],
      user_role: ["student", "teacher", "parent", "admin"],
    },
  },
} as const
