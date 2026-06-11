import * as fs from 'fs'
import * as path from 'path'
import { SpecMeta, SpecStatus } from '../types'

const VALID_STATUSES: SpecStatus[] = ['draft', 'approved', 'in-progress', 'done', 'abandoned']

// Statuses that require specific companion files to be considered coherent
const REQUIRES_PLAN: SpecStatus[] = ['approved', 'in-progress']
const REQUIRES_TASKS: SpecStatus[] = ['in-progress']

export function parseSpec(specPath: string): Omit<SpecMeta, 'id' | 'slug' | 'folderPath' | 'planPath' | 'tasksPath' | 'isIncoherent'> {
  let content = ''
  try {
    content = fs.readFileSync(specPath, 'utf-8')
  } catch {
    return { title: path.basename(path.dirname(specPath)), status: 'draft', created: '', specPath, clarifications: [] }
  }

  const titleMatch = content.match(/^#\s+(?:Feature:\s*)?(.+)$/m)
  const statusMatch = content.match(/\*\*Status:\*\*\s*([\w-]+)/)
  const createdMatch = content.match(/\*\*Created:\*\*\s*([\d-]+)/)

  const rawStatus = statusMatch?.[1]?.toLowerCase() ?? 'draft'
  const status: SpecStatus = VALID_STATUSES.includes(rawStatus as SpecStatus)
    ? (rawStatus as SpecStatus)
    : 'draft'

  const clarificationMatches = [...content.matchAll(/\[NEEDS CLARIFICATION:\s*([^\]]+)\]/g)]
  const clarifications = clarificationMatches.map(m => m[1].trim())

  return {
    title: titleMatch?.[1]?.trim() ?? path.basename(path.dirname(specPath)),
    status,
    created: createdMatch?.[1] ?? '',
    specPath,
    clarifications,
  }
}

export function scanSpecs(workspaceRoot: string): SpecMeta[] {
  const specsDir = path.join(workspaceRoot, 'specs')
  if (!fs.existsSync(specsDir)) return []

  const entries = fs.readdirSync(specsDir, { withFileTypes: true })
  const specs: SpecMeta[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (entry.name === 'archive') continue

    const slugMatch = entry.name.match(/^(\d+)-(.+)$/)
    if (!slugMatch) continue

    const folderPath = path.join(specsDir, entry.name)
    const specPath = path.join(folderPath, 'spec.md')
    const planPath = path.join(folderPath, 'plan.md')
    const tasksPath = path.join(folderPath, 'tasks.md')

    if (!fs.existsSync(specPath)) continue

    const parsed = parseSpec(specPath)
    const hasPlan = fs.existsSync(planPath)
    const hasTasks = fs.existsSync(tasksPath)

    const isIncoherent =
      (REQUIRES_PLAN.includes(parsed.status) && !hasPlan) ||
      (REQUIRES_TASKS.includes(parsed.status) && !hasTasks)

    specs.push({
      ...parsed,
      id: slugMatch[1],
      slug: entry.name,
      folderPath,
      planPath: hasPlan ? planPath : undefined,
      tasksPath: hasTasks ? tasksPath : undefined,
      isIncoherent,
    })
  }

  return specs.sort((a, b) => a.id.localeCompare(b.id))
}

export function updateSpecStatus(specPath: string, newStatus: SpecStatus): void {
  const content = fs.readFileSync(specPath, 'utf-8')
  const updated = content.replace(
    /(\*\*Status:\*\*\s*)[\w-]+/,
    `$1${newStatus}`
  )
  fs.writeFileSync(specPath, updated, 'utf-8')
}
