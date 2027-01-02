export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          github_username: string | null
          avatar_url: string | null
          created_at: string
        }
        Insert: {
          id: string
          github_username?: string | null
          avatar_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          github_username?: string | null
          avatar_url?: string | null
          created_at?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          id: string
          name: string
          repo_owner: string | null
          repo_name: string | null
          invite_code: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          repo_owner?: string | null
          repo_name?: string | null
          invite_code?: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          repo_owner?: string | null
          repo_name?: string | null
          invite_code?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      team_members: {
        Row: {
          id: string
          team_id: string
          user_id: string
          role: 'lead' | 'member'
          module: string | null
          branch_name: string | null
          created_at: string
        }
        Insert: {
          id?: string
          team_id: string
          user_id: string
          role?: 'lead' | 'member'
          module?: string | null
          branch_name?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          team_id?: string
          user_id?: string
          role?: 'lead' | 'member'
          module?: string | null
          branch_name?: string | null
          created_at?: string
        }
        Relationships: []
      }
      team_modules: {
        Row: {
          id: string
          team_id: string
          key: string
          name: string
          color: string
          created_at: string
        }
        Insert: {
          id?: string
          team_id: string
          key: string
          name: string
          color?: string
          created_at?: string
        }
        Update: {
          id?: string
          team_id?: string
          key?: string
          name?: string
          color?: string
          created_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          id: string
          team_id: string
          module: string
          title: string
          description: string | null
          status: 'todo' | 'in_progress' | 'submitted' | 'approved' | 'changes_requested'
          assigned_to: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          team_id: string
          module: string
          title: string
          description?: string | null
          status?: 'todo' | 'in_progress' | 'submitted' | 'approved' | 'changes_requested'
          assigned_to?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          team_id?: string
          module?: string
          title?: string
          description?: string | null
          status?: 'todo' | 'in_progress' | 'submitted' | 'approved' | 'changes_requested'
          assigned_to?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      submissions: {
        Row: {
          id: string
          task_id: string
          team_id: string
          author_id: string
          branch_name: string | null
          pr_number: number | null
          pr_url: string | null
          commit_message: string | null
          files: Json
          diff: string | null
          status:
            | 'pending'
            | 'ai_checking'
            | 'ai_passed'
            | 'ai_flagged'
            | 'approved'
            | 'merged'
            | 'rejected'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          task_id: string
          team_id: string
          author_id: string
          branch_name?: string | null
          pr_number?: number | null
          pr_url?: string | null
          commit_message?: string | null
          files?: Json
          diff?: string | null
          status?:
            | 'pending'
            | 'ai_checking'
            | 'ai_passed'
            | 'ai_flagged'
            | 'approved'
            | 'merged'
            | 'rejected'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          task_id?: string
          team_id?: string
          author_id?: string
          branch_name?: string | null
          pr_number?: number | null
          pr_url?: string | null
          commit_message?: string | null
          files?: Json
          diff?: string | null
          status?:
            | 'pending'
            | 'ai_checking'
            | 'ai_passed'
            | 'ai_flagged'
            | 'approved'
            | 'merged'
            | 'rejected'
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_reports: {
        Row: {
          id: string
          submission_id: string
          verdict: 'pass' | 'warning' | 'fail'
          summary: string | null
          issues: Json
          created_at: string
        }
        Insert: {
          id?: string
          submission_id: string
          verdict: 'pass' | 'warning' | 'fail'
          summary?: string | null
          issues?: Json
          created_at?: string
        }
        Update: {
          id?: string
          submission_id?: string
          verdict?: 'pass' | 'warning' | 'fail'
          summary?: string | null
          issues?: Json
          created_at?: string
        }
        Relationships: []
      }
      integration_runs: {
        Row: {
          id: string
          submission_id: string
          status:
            | 'running'
            | 'completed'
            | 'needs_human_decision'
            | 'failed'
            | 'approved'
            | 'rejected'
          base_branch: string | null
          branch_name: string | null
          pr_number: number | null
          pr_url: string | null
          summary: string | null
          decision_reason: string | null
          issues: Json
          files: Json
          check_status: 'pending' | 'running' | 'passed' | 'failed' | 'not_configured'
          checks: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          submission_id: string
          status?:
            | 'running'
            | 'completed'
            | 'needs_human_decision'
            | 'failed'
            | 'approved'
            | 'rejected'
          base_branch?: string | null
          branch_name?: string | null
          pr_number?: number | null
          pr_url?: string | null
          summary?: string | null
          decision_reason?: string | null
          issues?: Json
          files?: Json
          check_status?: 'pending' | 'running' | 'passed' | 'failed' | 'not_configured'
          checks?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          submission_id?: string
          status?:
            | 'running'
            | 'completed'
            | 'needs_human_decision'
            | 'failed'
            | 'approved'
            | 'rejected'
          base_branch?: string | null
          branch_name?: string | null
          pr_number?: number | null
          pr_url?: string | null
          summary?: string | null
          decision_reason?: string | null
          issues?: Json
          files?: Json
          check_status?: 'pending' | 'running' | 'passed' | 'failed' | 'not_configured'
          checks?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      github_tokens: {
        Row: {
          user_id: string
          access_token: string
          updated_at: string
        }
        Insert: {
          user_id: string
          access_token: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          access_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      activity_events: {
        Row: {
          id: string
          team_id: string
          user_id: string | null
          type:
            | 'online'
            | 'offline'
            | 'working'
            | 'submitted'
            | 'approved'
            | 'merged'
            | 'rejected'
            | 'comment'
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          team_id: string
          user_id?: string | null
          type:
            | 'online'
            | 'offline'
            | 'working'
            | 'submitted'
            | 'approved'
            | 'merged'
            | 'rejected'
            | 'comment'
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          team_id?: string
          user_id?: string | null
          type?:
            | 'online'
            | 'offline'
            | 'working'
            | 'submitted'
            | 'approved'
            | 'merged'
            | 'rejected'
            | 'comment'
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      create_team: {
        Args: {
          p_name: string
          p_repo_owner: string | null
          p_repo_name: string | null
          p_invite_code?: string | null
        }
        Returns: Json
      }
      join_team_by_code: {
        Args: {
          p_invite_code: string
          p_module?: string | null
        }
        Returns: string
      }
      save_github_token: {
        Args: {
          p_token: string
        }
        Returns: undefined
      }
      get_github_token: {
        Args: Record<string, never>
        Returns: string | null
      }
      clear_github_token: {
        Args: Record<string, never>
        Returns: undefined
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
