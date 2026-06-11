import * as vscode from 'vscode'
import { SpecStatus } from '../types'
import { updateSpecStatus } from '../parsers/specParser'
import { SpectraNode } from '../providers/SpectraTreeProvider'

const STATUS_OPTIONS: { label: string; value: SpecStatus; description: string }[] = [
  { label: '$(circle-outline) Draft',      value: 'draft',      description: 'Em elaboração' },
  { label: '$(check) Approved',            value: 'approved',   description: 'Pronta para implementar' },
  { label: '$(sync~spin) In Progress',     value: 'in-progress',description: 'Em desenvolvimento' },
  { label: '$(pass-filled) Done',          value: 'done',       description: 'Concluída' },
  { label: '$(circle-slash) Abandoned',    value: 'abandoned',  description: 'Cancelada' },
]

export async function changeStatus(
  node: SpectraNode,
  refresh: () => void
): Promise<void> {
  const spec = node.data?.spec
  if (!spec) return

  const picked = await vscode.window.showQuickPick(
    STATUS_OPTIONS.map(o => ({ ...o, picked: o.value === spec.status })),
    { title: `Change status of "${spec.title}"`, placeHolder: 'Select new status' }
  )

  if (!picked) return

  try {
    updateSpecStatus(spec.specPath, picked.value)
    refresh()
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to update status: ${err}`)
  }
}
