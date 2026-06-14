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

interface AppState {
  members: Member[]
  projects: Project[]
  currentUser: Member | null
  setMembers: (m: Member[]) => void
  setProjects: (p: Project[]) => void
  setCurrentUser: (u: Member | null) => void
  fetchMembers: () => Promise<void>
  fetchProjects: () => Promise<void>
}

export const useStore = create<AppState>((set, get) => ({
  members: [],
  projects: [],
  currentUser: null,
  setMembers: (m) => set({ members: m }),
  setProjects: (p) => set({ projects: p }),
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
  }
}))
