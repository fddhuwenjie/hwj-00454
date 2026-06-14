import { create } from 'zustand'

export interface Member {
  id: number
  name: string
  role: string
  hourly_rate: number
  email: string | null
}

export interface Project {
  id: number
  name: string
  client: string
  budget_hours: number
  hourly_rate: number
  start_date: string
  end_date: string
  status: string
  used_hours?: number
  task_count?: number
  tasks?: Task[]
}

export interface Task {
  id: number
  project_id: number
  name: string
  description: string
  assigned_to: number
  estimated_hours: number
  status: string
  assignee_name?: string
  used_hours?: number
}

export interface TimeEntry {
  id: number
  project_id: number
  task_id: number
  member_id: number
  start_time: string | null
  end_time: string | null
  duration_hours: number
  description: string
  entry_date: string
  approval_status: string
  is_locked: number
  project_name?: string
  task_name?: string
  member_name?: string
  hourly_rate?: number
  cost?: number
}

export interface TimeTemplate {
  id: number
  member_id: number
  name: string
  project_id: number
  task_id: number
  description: string
  duration_hours: number
  is_favorite: number
  project_name?: string
  task_name?: string
  created_at: string
}

export interface OvertimeRecord {
  id: number
  member_id: number
  overtime_date: string
  start_time: string
  end_time: string
  duration_hours: number
  reason: string
  approval_status: 'pending' | 'approved' | 'rejected'
  approved_by?: number
  approved_at?: string
  multiplier: number
  effective_hours?: number
  member_name?: string
  approver_name?: string
  created_at: string
}

export interface LeaveRecord {
  id: number
  member_id: number
  leave_type: 'annual' | 'sick' | 'personal' | 'compensatory'
  start_date: string
  end_date: string
  duration_hours: number
  reason?: string
  approval_status: 'pending' | 'approved' | 'rejected'
  approved_by?: number
  approved_at?: string
  member_name?: string
  approver_name?: string
  leave_type_label?: string
  created_at: string
}

export interface LeaveBalance {
  id: number
  member_id: number
  member_name?: string
  annual_leave_total: number
  annual_leave_used: number
  annual_leave_remaining: number
  sick_leave_total: number
  sick_leave_used: number
  sick_leave_remaining: number
  comp_leave_total: number
  comp_leave_used: number
  comp_leave_remaining: number
  year: number
}

export interface Invoice {
  id: number
  invoice_no: string
  project_id: number
  client_name: string
  start_date: string
  end_date: string
  subtotal: number
  tax_rate: number
  tax_amount: number
  total_amount: number
  status: 'draft' | 'sent' | 'paid' | 'overdue'
  status_label: string
  issued_at?: string
  due_date: string
  paid_at?: string
  notes?: string
  project_name?: string
  items?: InvoiceItem[]
  created_at: string
}

export interface InvoiceItem {
  id: number
  invoice_id: number
  time_entry_id?: number
  entry_date: string
  member_id: number
  member_name: string
  task_id: number
  task_name: string
  duration_hours: number
  hourly_rate: number
  subtotal: number
}

interface AppState {
  members: Member[]
  projects: Project[]
  templates: TimeTemplate[]
  currentUser: Member | null
  setMembers: (m: Member[]) => void
  setProjects: (p: Project[]) => void
  setTemplates: (t: TimeTemplate[]) => void
  setCurrentUser: (u: Member | null) => void
  fetchMembers: () => Promise<void>
  fetchProjects: () => Promise<void>
  fetchTemplates: (memberId: number) => Promise<void>
}

export const useStore = create<AppState>((set, get) => ({
  members: [],
  projects: [],
  templates: [],
  currentUser: null,
  setMembers: (m) => set({ members: m }),
  setProjects: (p) => set({ projects: p }),
  setTemplates: (t) => set({ templates: t }),
  setCurrentUser: (u) => set({ currentUser: u }),
  fetchMembers: async () => {
    try {
      const res = await fetch('/api/members')
      const data = await res.json()
      if (data.success) {
        set({ members: data.data })
        if (!get().currentUser && data.data.length > 0) {
          set({ currentUser: data.data[0] })
        }
      }
    } catch (e) {
      console.error('fetchMembers error', e)
    }
  },
  fetchProjects: async () => {
    try {
      const res = await fetch('/api/projects')
      const data = await res.json()
      if (data.success) {
        set({ projects: data.data })
      }
    } catch (e) {
      console.error('fetchProjects error', e)
    }
  },
  fetchTemplates: async (memberId: number) => {
    try {
      const res = await fetch(`/api/templates?memberId=${memberId}`)
      const data = await res.json()
      if (data.success) {
        set({ templates: data.data })
      }
    } catch (e) {
      console.error('fetchTemplates error', e)
    }
  }
}))
