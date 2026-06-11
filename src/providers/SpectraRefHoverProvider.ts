import * as vscode from 'vscode'
import { SpecMeta } from '../types'
import { SpectraTreeProvider } from './SpectraTreeProvider'

// Matches explicit references: spec/001-auth, spec: 001-auth, spec 001-auth
const EXPLICIT_REF = /spec[/: ]+(\d{3}-[\w-]+)/
// Matches a bare slug directly: 001-auth
const BARE_SLUG = /\d{3}-[\w-]+/

export class SpectraRefHoverProvider implements vscode.HoverProvider {
  constructor(private treeProvider: SpectraTreeProvider) {}

  provideHover(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.ProviderResult<vscode.Hover> {
    const line = document.lineAt(position).text

    // Explicit reference: spec/001-auth
    const refMatch = line.match(EXPLICIT_REF)
    if (refMatch) {
      const matchStart = line.indexOf(refMatch[0])
      const matchEnd = matchStart + refMatch[0].length
      if (position.character >= matchStart && position.character <= matchEnd) {
        const spec = this.treeProvider.getSpecs().find(s => s.slug === refMatch[1])
        if (spec) return this.buildHover(spec)
      }
    }

    // Bare slug under cursor: 001-auth
    const wordRange = document.getWordRangeAtPosition(position, BARE_SLUG)
    if (wordRange) {
      const slug = document.getText(wordRange)
      const spec = this.treeProvider.getSpecs().find(s => s.slug === slug)
      if (spec) return this.buildHover(spec)
    }

    return undefined
  }

  private buildHover(spec: SpecMeta): vscode.Hover {
    const lines = [
      `**$(file-text) ${spec.title}**`,
      '',
      `**Status:** ${spec.status}`,
      `**Created:** ${spec.created}`,
    ]
    if (spec.clarifications.length > 0) {
      lines.push('', `⚠ ${spec.clarifications.length} clarification(s) pendente(s)`)
    }
    if (spec.isIncoherent) {
      lines.push('', '⚠ Arquivos ausentes para o status atual')
    }
    const md = new vscode.MarkdownString(lines.join('\n'))
    md.supportThemeIcons = true
    return new vscode.Hover(md)
  }
}
