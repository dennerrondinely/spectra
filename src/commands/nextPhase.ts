import * as vscode from 'vscode'
import * as fs from 'fs'
import * as path from 'path'
import { SpectraNode } from '../providers/SpectraTreeProvider'

function planTemplate(title: string, today: string): string {
  return `# Plan: ${title}

**Spec:** [spec.md](spec.md)
**Created:** ${today}

## Approach

<!-- Describe the technical approach here -->

## Architecture decisions

<!-- Key decisions and trade-offs -->

## Implementation steps

<!-- High-level phases -->
`
}

function tasksTemplate(title: string): string {
  return `# Tasks: ${title}

## Phase 1 — Setup

- [ ] Task 1
- [ ] Task 2

## Phase 2 — Implementation

- [ ] Task 3
- [ ] Task 4

## Phase 3 — Tests & review

- [ ] Write tests
- [ ] Code review
`
}

function applyTemplate(templatePath: string, title: string, slug: string, today: string): string {
  return fs.readFileSync(templatePath, 'utf-8')
    .replace(/\{\{title\}\}/g, title)
    .replace(/\{\{date\}\}/g, today)
    .replace(/\{\{slug\}\}/g, slug)
}

export async function nextPhase(
  node: SpectraNode,
  workspaceRoot: string,
  refresh: () => void
): Promise<void> {
  const spec = node.data?.spec
  if (!spec) return

  const today = new Date().toISOString().slice(0, 10)
  const aiTemplatesDir = path.join(workspaceRoot, '.ai', 'templates')

  if (!spec.planPath) {
    const planPath = path.join(spec.folderPath, 'plan.md')
    const tplPath = path.join(aiTemplatesDir, 'plan.template.md')
    const content = fs.existsSync(tplPath)
      ? applyTemplate(tplPath, spec.title, spec.slug, today)
      : planTemplate(spec.title, today)

    fs.writeFileSync(planPath, content, 'utf-8')
    const doc = await vscode.workspace.openTextDocument(planPath)
    await vscode.window.showTextDocument(doc)
    refresh()
    return
  }

  if (!spec.tasksPath) {
    const tasksPath = path.join(spec.folderPath, 'tasks.md')
    const tplPath = path.join(aiTemplatesDir, 'tasks.template.md')
    const content = fs.existsSync(tplPath)
      ? applyTemplate(tplPath, spec.title, spec.slug, today)
      : tasksTemplate(spec.title)

    fs.writeFileSync(tasksPath, content, 'utf-8')
    const doc = await vscode.workspace.openTextDocument(tasksPath)
    await vscode.window.showTextDocument(doc)
    refresh()
    return
  }

  vscode.window.showInformationMessage(`"${spec.title}" já tem spec.md, plan.md e tasks.md.`)
}
