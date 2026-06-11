import * as vscode from 'vscode'
import * as path from 'path'
import { parseTaskProgressFromContent } from '../parsers/taskParser'
import { SpectraTreeProvider } from './SpectraTreeProvider'

export class SpectraCodeLensProvider implements vscode.CodeLensProvider {
  constructor(private treeProvider: SpectraTreeProvider) {}

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    if (path.basename(document.fileName) !== 'tasks.md') return []

    const progress = parseTaskProgressFromContent(document.getText())
    if (progress.total === 0) return []

    const pct = Math.round((progress.checked / progress.total) * 100)
    const label = `$(check) ${progress.checked}/${progress.total} tasks concluídas (${pct}%)`

    const specDir = path.dirname(document.fileName)
    const spec = this.treeProvider.getSpecs().find(s => s.folderPath === specDir)

    const range = new vscode.Range(0, 0, 0, 0)
    const command: vscode.Command = spec
      ? { title: label, command: 'spectra.openFile', arguments: [vscode.Uri.file(spec.specPath)] }
      : { title: label, command: '' }

    return [new vscode.CodeLens(range, command)]
  }
}
