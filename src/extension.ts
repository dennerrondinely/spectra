import * as vscode from 'vscode'
import * as path from 'path'
import { SpectraTreeProvider, SpectraNode } from './providers/SpectraTreeProvider'
import { SpectraHoverProvider } from './providers/SpectraHoverProvider'
import { SpectraRefHoverProvider } from './providers/SpectraRefHoverProvider'
import { SpectraCodeLensProvider } from './providers/SpectraCodeLensProvider'
import { changeStatus } from './commands/changeStatus'
import { searchSpecs } from './commands/searchSpecs'
import { nextPhase } from './commands/nextPhase'
import { resolveClarity } from './commands/resolveClarity'
import { SpectraKanbanPanel } from './providers/SpectraKanbanPanel'

export function activate(context: vscode.ExtensionContext) {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
  if (!root) return

  const treeProvider = new SpectraTreeProvider(root)

  const treeView = vscode.window.createTreeView('spectraExplorer', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  })

  const hoverProvider = vscode.languages.registerHoverProvider(
    { language: 'markdown' },
    new SpectraHoverProvider()
  )

  const refHoverProvider = vscode.languages.registerHoverProvider(
    [
      { language: 'typescript' },
      { language: 'typescriptreact' },
      { language: 'javascript' },
      { language: 'javascriptreact' },
      { language: 'markdown' },
    ],
    new SpectraRefHoverProvider(treeProvider)
  )

  const codeLensProvider = vscode.languages.registerCodeLensProvider(
    { pattern: '**/tasks.md' },
    new SpectraCodeLensProvider(treeProvider)
  )

  // Status bar — shows active spec when editing a file inside a spec folder
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10)
  statusBarItem.command = 'spectra.search'
  statusBarItem.tooltip = 'Spectra — clique para buscar specs'

  function updateStatusBar(uri?: vscode.Uri): void {
    if (!uri) { statusBarItem.hide(); return }
    const filePath = uri.fsPath
    const spec = treeProvider.getSpecs().find(s =>
      filePath.startsWith(s.folderPath + path.sep)
    )
    if (spec) {
      const icon = spec.clarifications.length > 0 || spec.isIncoherent ? '$(warning)' : '$(file-text)'
      const name = spec.slug.replace(/^\d+-/, '')
      statusBarItem.text = `${icon} [${spec.id}] ${name} — ${spec.status}`
      statusBarItem.show()
    } else {
      statusBarItem.hide()
    }
  }

  updateStatusBar(vscode.window.activeTextEditor?.document.uri)

  const onEditorChange = vscode.window.onDidChangeActiveTextEditor(editor =>
    updateStatusBar(editor?.document.uri)
  )

  const refresh = vscode.commands.registerCommand('spectra.refresh', () => {
    treeProvider.refresh()
  })

  const openFile = vscode.commands.registerCommand('spectra.openFile', (uri: vscode.Uri) => {
    vscode.commands.executeCommand('vscode.open', uri)
  })

  const search = vscode.commands.registerCommand('spectra.search', () => {
    searchSpecs(root)
  })

  const changeStatusCmd = vscode.commands.registerCommand(
    'spectra.changeStatus',
    (node: SpectraNode) => {
      changeStatus(node, () => treeProvider.refresh())
    }
  )

  const copyRef = vscode.commands.registerCommand('spectra.copyRef', (node: SpectraNode) => {
    const spec = node.data?.spec
    if (!spec) return
    const ref = `spec/${spec.slug}`
    vscode.env.clipboard.writeText(ref)
    vscode.window.showInformationMessage(`Copiado: ${ref}`)
  })

  const nextPhaseCmd = vscode.commands.registerCommand('spectra.nextPhase', (node: SpectraNode) => {
    nextPhase(node, root, () => treeProvider.refresh())
  })

  const resolveClarityCmd = vscode.commands.registerCommand('spectra.resolveClarity', (node: SpectraNode) => {
    resolveClarity(node, () => treeProvider.refresh())
  })

  const openKanban = vscode.commands.registerCommand('spectra.openKanban', () => {
    SpectraKanbanPanel.createOrShow(treeProvider.getSpecs())
  })

  // Keep kanban in sync whenever specs change (file watcher or manual refresh)
  const onTreeChange = treeProvider.onDidChangeTreeData(() => {
    SpectraKanbanPanel.update(treeProvider.getSpecs())
  })

  context.subscriptions.push(
    treeView, hoverProvider, refHoverProvider, codeLensProvider, statusBarItem, onEditorChange,
    refresh, openFile, search, changeStatusCmd, copyRef, nextPhaseCmd, resolveClarityCmd, openKanban, onTreeChange,
    treeProvider
  )
}

export function deactivate() {}
