export type SpecStatus = 'draft' | 'approved' | 'in-progress' | 'done' | 'abandoned'

export interface SpecMeta {
  id: string
  slug: string
  title: string
  status: SpecStatus
  created: string
  clarifications: string[]
  isIncoherent: boolean
  folderPath: string
  specPath: string
  planPath?: string
  tasksPath?: string
}

export interface TaskProgress {
  checked: number
  total: number
}

export interface AiFile {
  name: string
  path: string
  isDirectory: boolean
}
