import * as vscode from 'vscode'
import * as fs from 'fs'
import * as path from 'path'
import { SpecMeta, SpecStatus, AiFile } from '../types'
import { scanSpecs } from '../parsers/specParser'
import { parseTaskProgress } from '../parsers/taskParser'

const STATUS_ORDER: SpecStatus[] = ['in-progress', 'approved', 'draft', 'done', 'abandoned']

const STATUS_ICONS: Record<SpecStatus, string> = {
  'draft': 'circle-outline',
  'approved': 'check',
  'in-progress': 'sync~spin',
  'done': 'pass-filled',
  'abandoned': 'circle-slash',
}

const STATUS_LABELS: Record<SpecStatus, string> = {
  'draft': 'Draft',
  'approved': 'Approved',
  'in-progress': 'In Progress',
  'done': 'Done',
  'abandoned': 'Abandoned',
}

export type NodeKind =
  | 'root-specs'
  | 'root-ai'
  | 'status-group'
  | 'spec'
  | 'spec-file'
  | 'ai-section'
  | 'ai-file'

export class SpectraNode extends vscode.TreeItem {
  constructor(
    public readonly kind: NodeKind,
    label: string,
    collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly data?: {
      spec?: SpecMeta
      status?: SpecStatus
      filePath?: string
      aiSection?: string
      aiFiles?: AiFile[]
    }
  ) {
    super(label, collapsibleState)
  }
}

export class SpectraTreeProvider implements vscode.TreeDataProvider<SpectraNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<SpectraNode | undefined | void>()
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event

  private watchers: vscode.FileSystemWatcher[] = []
  private cachedSpecs: SpecMeta[] | undefined

  constructor(private workspaceRoot: string) {
    this.setupWatchers()
  }

  getSpecs(): SpecMeta[] {
    if (!this.cachedSpecs) {
      this.cachedSpecs = scanSpecs(this.workspaceRoot)
    }
    return this.cachedSpecs
  }

  private setupWatchers() {
    const specsWatcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(this.workspaceRoot, 'specs/**/*.md')
    )
    const aiWatcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(this.workspaceRoot, '.ai/**/*')
    )

    const refresh = () => this.refresh()
    specsWatcher.onDidChange(refresh)
    specsWatcher.onDidCreate(refresh)
    specsWatcher.onDidDelete(refresh)
    aiWatcher.onDidChange(refresh)
    aiWatcher.onDidCreate(refresh)
    aiWatcher.onDidDelete(refresh)

    this.watchers.push(specsWatcher, aiWatcher)
  }

  refresh(): void {
    this.cachedSpecs = undefined
    this._onDidChangeTreeData.fire()
  }

  dispose(): void {
    this.watchers.forEach(w => w.dispose())
  }

  getTreeItem(element: SpectraNode): vscode.TreeItem {
    return element
  }

  getChildren(element?: SpectraNode): SpectraNode[] {
    if (!element) return this.getRootNodes()

    switch (element.kind) {
      case 'root-specs': return this.getSpecsChildren()
      case 'root-ai': return this.getAiChildren()
      case 'status-group': return this.getSpecsByStatus(element.data!.status!)
      case 'spec': return this.getSpecFileNodes(element.data!.spec!)
      case 'ai-section': return this.getAiFileNodes(element.data!.aiSection!, element.data!.aiFiles ?? [])
      default: return []
    }
  }

  private getRootNodes(): SpectraNode[] {
    const nodes: SpectraNode[] = []

    const specsDir = path.join(this.workspaceRoot, 'specs')
    if (fs.existsSync(specsDir)) {
      const node = new SpectraNode('root-specs', 'Specs', vscode.TreeItemCollapsibleState.Expanded)
      node.iconPath = new vscode.ThemeIcon('file-directory')
      nodes.push(node)
    }

    const aiDir = path.join(this.workspaceRoot, '.ai')
    if (fs.existsSync(aiDir)) {
      const node = new SpectraNode('root-ai', '.ai', vscode.TreeItemCollapsibleState.Expanded)
      node.iconPath = new vscode.ThemeIcon('sparkle')
      nodes.push(node)
    }

    return nodes
  }

  private getSpecsChildren(): SpectraNode[] {
    const specs = this.getSpecs()
    const byStatus = new Map<SpecStatus, SpecMeta[]>()

    for (const spec of specs) {
      const list = byStatus.get(spec.status) ?? []
      list.push(spec)
      byStatus.set(spec.status, list)
    }

    return STATUS_ORDER
      .filter(s => byStatus.has(s))
      .map(status => {
        const group = byStatus.get(status)!
        const blocked = group.filter(s => s.clarifications.length > 0).length
        const node = new SpectraNode(
          'status-group',
          `${STATUS_LABELS[status]} (${group.length})`,
          vscode.TreeItemCollapsibleState.Expanded,
          { status }
        )
        node.iconPath = new vscode.ThemeIcon(STATUS_ICONS[status])
        if (blocked > 0) {
          node.description = `${blocked} bloqueada${blocked > 1 ? 's' : ''}`
        }
        return node
      })
  }

  private getSpecsByStatus(status: SpecStatus): SpectraNode[] {
    const specs = this.getSpecs().filter(s => s.status === status)

    return specs.map(spec => {
      let description = spec.title

      if (spec.tasksPath) {
        const progress = parseTaskProgress(spec.tasksPath)
        if (progress.total > 0) {
          description = `${spec.title}  [${progress.checked}/${progress.total}]`
        }
      }

      const hasIssues = spec.clarifications.length > 0 || spec.isIncoherent
      const icon = hasIssues ? 'warning' : 'file-text'

      const tooltipLines = [`**${spec.title}**`, `Status: ${spec.status}`, `Created: ${spec.created}`]
      if (spec.clarifications.length > 0) {
        tooltipLines.push('', `⚠ Needs clarification (${spec.clarifications.length}):`)
        spec.clarifications.forEach(c => tooltipLines.push(`- ${c}`))
      }
      if (spec.isIncoherent) {
        tooltipLines.push('', '⚠ Arquivos ausentes para o status atual:')
        if (!spec.planPath) tooltipLines.push('- plan.md está faltando')
        if (!spec.tasksPath) tooltipLines.push('- tasks.md está faltando')
      }

      const node = new SpectraNode(
        'spec',
        spec.slug,
        vscode.TreeItemCollapsibleState.Collapsed,
        { spec }
      )
      node.description = description
      node.iconPath = new vscode.ThemeIcon(icon)
      node.contextValue = 'spec'
      node.tooltip = new vscode.MarkdownString(tooltipLines.join('\n'))
      return node
    })
  }

  private getSpecFileNodes(spec: SpecMeta): SpectraNode[] {
    const files: { label: string; path: string; icon: string }[] = [
      { label: 'spec.md', path: spec.specPath, icon: 'book' },
    ]
    if (spec.planPath) files.push({ label: 'plan.md', path: spec.planPath, icon: 'list-ordered' })
    if (spec.tasksPath) {
      const p = parseTaskProgress(spec.tasksPath)
      const taskLabel = p.total > 0 ? `tasks.md  [${p.checked}/${p.total}]` : 'tasks.md'
      files.push({ label: taskLabel, path: spec.tasksPath, icon: 'checklist' })
    }

    return files.map(f => {
      const node = new SpectraNode(
        'spec-file',
        f.label,
        vscode.TreeItemCollapsibleState.None,
        { filePath: f.path }
      )
      node.iconPath = new vscode.ThemeIcon(f.icon)
      node.command = {
        command: 'spectra.openFile',
        title: 'Open',
        arguments: [vscode.Uri.file(f.path)],
      }
      return node
    })
  }

  private getAiChildren(): SpectraNode[] {
    const aiDir = path.join(this.workspaceRoot, '.ai')
    const sections: { name: string; icon: string }[] = [
      { name: 'rules', icon: 'law' },
      { name: 'templates', icon: 'symbol-snippet' },
    ]

    return sections
      .filter(s => fs.existsSync(path.join(aiDir, s.name)))
      .map(s => {
        const sectionPath = path.join(aiDir, s.name)
        const files = this.readAiFiles(sectionPath)
        const node = new SpectraNode(
          'ai-section',
          s.name,
          vscode.TreeItemCollapsibleState.Collapsed,
          { aiSection: sectionPath, aiFiles: files }
        )
        node.iconPath = new vscode.ThemeIcon(s.icon)
        node.description = `${files.length} files`
        return node
      })
  }

  private readAiFiles(dirPath: string): AiFile[] {
    try {
      return fs.readdirSync(dirPath, { withFileTypes: true }).map(e => ({
        name: e.name,
        path: path.join(dirPath, e.name),
        isDirectory: e.isDirectory(),
      }))
    } catch {
      return []
    }
  }

  private getAiFileNodes(_section: string, files: AiFile[]): SpectraNode[] {
    return files.map(f => {
      const node = new SpectraNode(
        'ai-file',
        f.name,
        f.isDirectory ? vscode.TreeItemCollapsibleState.None : vscode.TreeItemCollapsibleState.None,
        { filePath: f.path }
      )
      node.iconPath = new vscode.ThemeIcon(f.isDirectory ? 'folder' : 'file')
      if (!f.isDirectory) {
        node.command = {
          command: 'spectra.openFile',
          title: 'Open',
          arguments: [vscode.Uri.file(f.path)],
        }
      }
      return node
    })
  }
}
