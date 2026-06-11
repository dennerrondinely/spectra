import * as vscode from 'vscode'
import * as fs from 'fs'
import { SpectraNode } from '../providers/SpectraTreeProvider'

export async function resolveClarity(
  node: SpectraNode,
  refresh: () => void
): Promise<void> {
  const spec = node.data?.spec
  if (!spec) return

  if (spec.clarifications.length === 0) {
    vscode.window.showInformationMessage(`Nenhum [NEEDS CLARIFICATION] em "${spec.title}".`)
    return
  }

  const picked = await vscode.window.showQuickPick(
    spec.clarifications.map(c => ({ label: c })),
    {
      title: `Resolver clarification — "${spec.title}"`,
      placeHolder: 'Selecione o item para resolver',
    }
  )
  if (!picked) return

  const answer = await vscode.window.showInputBox({
    title: `Resolução: ${picked.label}`,
    prompt: 'Digite a decisão tomada para este item',
    placeHolder: 'Ex: Decidimos usar X porque Y',
  })
  if (answer === undefined) return
  if (!answer.trim()) {
    vscode.window.showWarningMessage('A resolução não pode ser vazia.')
    return
  }

  const content = fs.readFileSync(spec.specPath, 'utf-8')
  const original = `[NEEDS CLARIFICATION: ${picked.label}]`

  if (!content.includes(original)) {
    vscode.window.showErrorMessage('Item não encontrado no spec.md — o arquivo pode ter sido editado manualmente.')
    return
  }

  const updated = content.replace(original, `[RESOLVED: ${picked.label} → ${answer.trim()}]`)
  fs.writeFileSync(spec.specPath, updated, 'utf-8')
  refresh()
  vscode.window.showInformationMessage(`Resolvido: ${picked.label}`)
}
