import * as vscode from 'vscode'
import { SpecMeta, SpecStatus } from '../types'
import { parseTaskProgress } from '../parsers/taskParser'

const STATUS_ORDER: SpecStatus[] = ['in-progress', 'approved', 'draft', 'done', 'abandoned']

const STATUS_LABELS: Record<SpecStatus, string> = {
  'in-progress': 'In Progress',
  'approved': 'Approved',
  'draft': 'Draft',
  'done': 'Done',
  'abandoned': 'Abandoned',
}

const STATUS_ICONS: Record<SpecStatus, string> = {
  'in-progress': '⟳',
  'approved': '✓',
  'draft': '○',
  'done': '◉',
  'abandoned': '⊘',
}

interface CardData {
  id: string
  slug: string
  title: string
  status: SpecStatus
  specPath: string
  hasWarning: boolean
  warningTip: string
  checkedTasks: number
  totalTasks: number
}

export class SpectraKanbanPanel {
  private static instance: SpectraKanbanPanel | undefined
  private readonly panel: vscode.WebviewPanel
  private disposables: vscode.Disposable[] = []

  static createOrShow(specs: SpecMeta[]): void {
    if (SpectraKanbanPanel.instance) {
      SpectraKanbanPanel.instance.panel.reveal()
      SpectraKanbanPanel.instance.update(specs)
      return
    }
    SpectraKanbanPanel.instance = new SpectraKanbanPanel(specs)
  }

  static update(specs: SpecMeta[]): void {
    SpectraKanbanPanel.instance?.update(specs)
  }

  private constructor(specs: SpecMeta[]) {
    this.panel = vscode.window.createWebviewPanel(
      'spectraKanban',
      'Spectra — Kanban',
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true }
    )

    this.panel.webview.html = this.buildHtml(this.buildCards(specs))

    this.panel.webview.onDidReceiveMessage(
      (msg: { type: string; specPath: string }) => {
        if (msg.type === 'openSpec') {
          vscode.commands.executeCommand('vscode.open', vscode.Uri.file(msg.specPath))
        }
      },
      undefined,
      this.disposables
    )

    this.panel.onDidDispose(
      () => {
        SpectraKanbanPanel.instance = undefined
        this.disposables.forEach(d => d.dispose())
        this.disposables = []
      },
      undefined,
      this.disposables
    )
  }

  private update(specs: SpecMeta[]): void {
    this.panel.webview.postMessage({ type: 'update', cards: this.buildCards(specs) })
  }

  private buildCards(specs: SpecMeta[]): Record<SpecStatus, CardData[]> {
    const result = {} as Record<SpecStatus, CardData[]>
    for (const s of STATUS_ORDER) result[s] = []

    for (const spec of specs) {
      let checkedTasks = 0
      let totalTasks = 0
      if (spec.tasksPath) {
        const p = parseTaskProgress(spec.tasksPath)
        checkedTasks = p.checked
        totalTasks = p.total
      }

      const warnings: string[] = []
      if (spec.clarifications.length > 0) warnings.push(`${spec.clarifications.length} clarification(s) pendente(s)`)
      if (spec.isIncoherent) warnings.push('arquivos ausentes para o status')

      result[spec.status].push({
        id: spec.id,
        slug: spec.slug,
        title: spec.title,
        status: spec.status,
        specPath: spec.specPath,
        hasWarning: warnings.length > 0,
        warningTip: warnings.join('; '),
        checkedTasks,
        totalTasks,
      })
    }

    return result
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }

  private renderCard(c: CardData): string {
    const pct = c.totalTasks > 0 ? Math.round(c.checkedTasks / c.totalTasks * 100) : 0
    let h = '<div class="card' + (c.hasWarning ? ' has-warning' : '') + '"'
    h += ' data-spec-path="' + this.esc(c.specPath) + '"'
    h += ' title="' + this.esc(c.title) + '">'
    h += '<div class="card-header"><span class="card-id">[' + this.esc(c.id) + ']</span>'
    if (c.hasWarning) h += '<span class="card-warning" title="' + this.esc(c.warningTip) + '">&#9888;</span>'
    h += '</div>'
    h += '<div class="card-title">' + this.esc(c.title) + '</div>'
    if (c.totalTasks > 0) {
      h += '<div class="progress-wrap">'
      h += '<div class="progress-bar-bg"><div class="progress-bar-fill" style="width:' + pct + '%"></div></div>'
      h += '<span class="progress-text">' + c.checkedTasks + '/' + c.totalTasks + '</span>'
      h += '</div>'
    }
    h += '</div>'
    return h
  }

  private renderColumn(status: SpecStatus, cards: CardData[]): string {
    const blocked = cards.filter(c => c.hasWarning).length
    let h = '<div class="column">'
    h += '<div class="column-header">'
    h += '<span>' + STATUS_ICONS[status] + '</span>'
    h += '<span>' + STATUS_LABELS[status] + '</span>'
    if (blocked > 0) h += '<span class="blocked">&#9888; ' + blocked + '</span>'
    h += '<span class="count">' + cards.length + '</span>'
    h += '</div><div class="cards">'
    h += cards.length === 0
      ? '<div class="empty">&#8212;</div>'
      : cards.map(c => this.renderCard(c)).join('')
    h += '</div></div>'
    return h
  }

  private buildHtml(cards: Record<SpecStatus, CardData[]>): string {
    const columns = STATUS_ORDER.map(s => this.renderColumn(s, cards[s])).join('')
    return [
      '<!DOCTYPE html><html lang="en"><head>',
      '<meta charset="UTF-8">',
      '<meta http-equiv="Content-Security-Policy"',
      ' content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\';">',
      '<style>', this.buildCss(), '</style>',
      '</head><body>',
      '<div class="kanban" id="kanban">', columns, '</div>',
      '<script>', this.buildScript(), '</script>',
      '</body></html>',
    ].join('')
  }

  private buildCss(): string {
    return `
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: var(--vscode-font-family);
  font-size: var(--vscode-font-size);
  color: var(--vscode-foreground);
  background: var(--vscode-editor-background);
  padding: 16px;
  height: 100vh;
  overflow: hidden;
}
.kanban { display: flex; gap: 12px; height: 100%; overflow-x: auto; padding-bottom: 8px; }
.column {
  display: flex; flex-direction: column;
  min-width: 200px; flex: 1;
  background: var(--vscode-sideBar-background);
  border-radius: 6px; border: 1px solid var(--vscode-panel-border); overflow: hidden;
}
.column-header {
  display: flex; align-items: center; gap: 6px; padding: 10px 12px;
  font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;
  border-bottom: 1px solid var(--vscode-panel-border);
  background: var(--vscode-sideBarSectionHeader-background);
}
.blocked { font-size: 10px; color: var(--vscode-editorWarning-foreground); font-weight: normal; text-transform: none; letter-spacing: 0; }
.count { margin-left: auto; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); border-radius: 10px; padding: 1px 7px; font-size: 10px; }
.cards { display: flex; flex-direction: column; gap: 8px; padding: 10px; overflow-y: auto; flex: 1; }
.card {
  background: var(--vscode-editor-background);
  border: 1px solid var(--vscode-panel-border);
  border-radius: 4px; padding: 10px 12px; cursor: pointer;
}
.card:hover { border-color: var(--vscode-focusBorder); }
.card.has-warning { border-left: 3px solid var(--vscode-editorWarning-foreground); }
.card-header { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.card-id { font-size: 10px; color: var(--vscode-descriptionForeground); font-family: var(--vscode-editor-font-family, monospace); }
.card-warning { color: var(--vscode-editorWarning-foreground); font-size: 11px; cursor: help; }
.card-title { font-size: 12px; line-height: 1.4; word-break: break-word; margin-bottom: 8px; }
.progress-wrap { display: flex; align-items: center; gap: 6px; }
.progress-bar-bg { flex: 1; height: 4px; background: var(--vscode-panel-border); border-radius: 2px; overflow: hidden; }
.progress-bar-fill { height: 100%; background: var(--vscode-progressBar-background); border-radius: 2px; }
.progress-text { font-size: 10px; color: var(--vscode-descriptionForeground); white-space: nowrap; }
.empty { padding: 16px; font-size: 11px; color: var(--vscode-descriptionForeground); text-align: center; }
`
  }

  // Plain JS with string concatenation — no nested template literals to escape
  private buildScript(): string {
    return `
(function() {
  var vscode = acquireVsCodeApi();
  var STATUS_ORDER = ['in-progress','approved','draft','done','abandoned'];
  var STATUS_LABELS = {'in-progress':'In Progress','approved':'Approved','draft':'Draft','done':'Done','abandoned':'Abandoned'};
  var STATUS_ICONS = {'in-progress':'&#x21BB;','approved':'&#x2713;','draft':'&#x25CB;','done':'&#x25C9;','abandoned':'&#x2298;'};

  function esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function renderCard(c) {
    var pct = c.totalTasks > 0 ? Math.round(c.checkedTasks / c.totalTasks * 100) : 0;
    var h = '<div class="card' + (c.hasWarning ? ' has-warning' : '') + '"';
    h += ' data-spec-path="' + esc(c.specPath) + '" title="' + esc(c.title) + '">';
    h += '<div class="card-header"><span class="card-id">[' + esc(c.id) + ']</span>';
    if (c.hasWarning) h += '<span class="card-warning" title="' + esc(c.warningTip) + '">&#9888;</span>';
    h += '</div>';
    h += '<div class="card-title">' + esc(c.title) + '</div>';
    if (c.totalTasks > 0) {
      h += '<div class="progress-wrap">';
      h += '<div class="progress-bar-bg"><div class="progress-bar-fill" style="width:' + pct + '%"></div></div>';
      h += '<span class="progress-text">' + c.checkedTasks + '/' + c.totalTasks + '</span>';
      h += '</div>';
    }
    h += '</div>';
    return h;
  }

  function renderColumn(status, list) {
    var blocked = list.filter(function(c) { return c.hasWarning; }).length;
    var h = '<div class="column">';
    h += '<div class="column-header">';
    h += '<span>' + STATUS_ICONS[status] + '</span><span>' + STATUS_LABELS[status] + '</span>';
    if (blocked > 0) h += '<span class="blocked">&#9888; ' + blocked + '</span>';
    h += '<span class="count">' + list.length + '</span>';
    h += '</div><div class="cards">';
    h += list.length === 0 ? '<div class="empty">&#8212;</div>' : list.map(renderCard).join('');
    h += '</div></div>';
    return h;
  }

  function wireClicks(root) {
    root.querySelectorAll('.card').forEach(function(card) {
      card.addEventListener('click', function() {
        vscode.postMessage({ type: 'openSpec', specPath: card.dataset.specPath });
      });
    });
  }

  wireClicks(document);

  window.addEventListener('message', function(event) {
    var msg = event.data;
    if (msg.type !== 'update') return;
    var kanban = document.getElementById('kanban');
    kanban.innerHTML = STATUS_ORDER.map(function(s) {
      return renderColumn(s, msg.cards[s] || []);
    }).join('');
    wireClicks(kanban);
  });
})();
`
  }
}
