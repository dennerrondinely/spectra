import * as fs from 'fs'
import { TaskProgress } from '../types'

function countProgress(content: string): TaskProgress {
  const checked = (content.match(/- \[x\]/gi) ?? []).length
  const total = (content.match(/- \[[ x]\]/gi) ?? []).length
  return { checked, total }
}

export function parseTaskProgress(tasksPath: string): TaskProgress {
  try {
    return countProgress(fs.readFileSync(tasksPath, 'utf-8'))
  } catch {
    return { checked: 0, total: 0 }
  }
}

export function parseTaskProgressFromContent(content: string): TaskProgress {
  return countProgress(content)
}
