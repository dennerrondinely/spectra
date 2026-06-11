import * as vscode from 'vscode'
import * as fs from 'fs'

export class SpectraHoverProvider implements vscode.HoverProvider {
  provideHover(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.ProviderResult<vscode.Hover> {
    const line = document.lineAt(position).text
    const linkMatch = line.match(/\[([^\]]+)\]\(([^)]+\.md)\)/)
    if (!linkMatch) return undefined

    const relativePath = linkMatch[2]
    const docDir = vscode.Uri.joinPath(document.uri, '..')
    const targetUri = vscode.Uri.joinPath(docDir, relativePath)

    let content = ''
    try {
      content = fs.readFileSync(targetUri.fsPath, 'utf-8')
    } catch {
      return undefined
    }

    const preview = content.split('\n').slice(0, 20).join('\n')
    const md = new vscode.MarkdownString(preview, true)
    md.isTrusted = true

    return new vscode.Hover(md)
  }
}
