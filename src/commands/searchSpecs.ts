import * as vscode from 'vscode'
import { scanSpecs } from '../parsers/specParser'

export async function searchSpecs(workspaceRoot: string): Promise<void> {
  const specs = scanSpecs(workspaceRoot)

  if (specs.length === 0) {
    vscode.window.showInformationMessage('No specs found in this workspace.')
    return
  }

  const items = specs.map(spec => ({
    label: `$(file-text) ${spec.slug}`,
    description: spec.title,
    detail: `Status: ${spec.status}  •  Created: ${spec.created}`,
    specPath: spec.specPath,
  }))

  const picked = await vscode.window.showQuickPick(items, {
    title: 'Spectra — Search Specs',
    placeHolder: 'Type to filter by name or title…',
    matchOnDescription: true,
    matchOnDetail: false,
  })

  if (!picked) return

  const doc = await vscode.workspace.openTextDocument(picked.specPath)
  await vscode.window.showTextDocument(doc)
}
