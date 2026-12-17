window.__ModuleLoader__.load({
  id: 'dsh-session-workspaces',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useMemo } = React

    const API = '/dsh-session-workspaces'
    const STYLE_ID = 'dsh-session-workspaces-style'

    const CSS = `
.sw-wrap{display:flex;flex-direction:column;gap:14px;font-size:13px;color:var(--dsw-alias-label-primary)}
.sw-head{display:flex;flex-direction:column;gap:6px}
.sw-title{font-size:15px;font-weight:600;margin:0}
.sw-desc{margin:0;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.sw-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.sw-tabs{display:flex;gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}
.sw-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:5px 12px;border-radius:6px;cursor:pointer}
.sw-tab[aria-selected="true"]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.12)}
.sw-tab:hover{color:var(--dsw-alias-label-primary)}
.sw-spacer{flex:1}
.sw-btn{appearance:none;font:inherit;font-size:12px;line-height:1;padding:7px 12px;border-radius:7px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);transition:background .12s,border-color .12s}
.sw-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}
.sw-btn.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground)}
.sw-btn.danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.sw-btn.danger:hover:not(:disabled){background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground)}
.sw-btn.ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.sw-btn.ghost:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
/* Keep disabled labels readable in dark mode instead of fading the whole button. */
.sw-btn:disabled,.sw-btn.primary:disabled,.sw-btn.danger:disabled,.sw-btn.ghost:disabled{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1);opacity:1;cursor:default}
.sw-btn.ghost:disabled{background:transparent;border-color:transparent}
.sw-count{font-size:12px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,transparent);border-radius:999px;padding:4px 11px;white-space:nowrap}
.sw-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}
.sw-row{display:flex;align-items:center;gap:10px;padding:9px 12px;border-top:1px solid var(--dsw-alias-border-l1);min-height:44px}
.sw-row:first-child{border-top:0}
.sw-row:hover{background:var(--dsw-alias-bg-layer-2)}
.sw-check{flex:0 0 auto;width:15px;height:15px;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.sw-main{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.sw-name{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sw-name.empty{color:var(--dsw-alias-label-secondary);font-style:italic}
.sw-meta{font-size:11px;color:var(--dsw-alias-label-secondary);display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.sw-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.sw-tag{flex:0 0 auto;font-size:11px;padding:2px 7px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap}
.sw-tag.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,transparent)}
.sw-tag.warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.sw-tag.running{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent)}
.sw-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:38px 16px;text-align:center;border:1px dashed var(--dsw-alias-border-l1);border-radius:10px;color:var(--dsw-alias-label-secondary)}
.sw-empty-emoji{font-size:26px;line-height:1}
.sw-msg{padding:8px 12px;border-radius:8px;font-size:12px;line-height:1.55}
.sw-msg.ok{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}
.sw-msg.err{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);color:var(--dsw-alias-state-error-primary)}
.sw-msg.warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);color:var(--dsw-alias-state-warn-primary)}
.sw-confirm{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:8px;border:1px solid var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);font-size:12px;color:var(--dsw-alias-label-primary)}
.sw-confirm.safe{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}
.sw-hint{font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.6;margin:0}
.sw-path{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-secondary)}
`

    function ensureStyle() {
      if (typeof document === 'undefined') return () => {}
      let element = document.getElementById(STYLE_ID)
      if (element) return () => {}
      element = document.createElement('style')
      element.id = STYLE_ID
      element.textContent = CSS
      document.head.appendChild(element)
      return () => {
        try {
          element.remove()
        } catch {}
      }
    }

    const ZH = {
      sectionLabel: '会话工作区',
      title: '会话工作区与回收站',
      desc: '每个新会话都会在工作区里得到一个「年-月-日-序号」文件夹，会话的中间产物应放进这个文件夹。删除归档会话时，会话日志和该文件夹会作为同一条记录进入 DSH 内部回收站，可以一起还原。归档本身不碰文件夹。',
      tabArchived: '已归档',
      tabTrash: '回收站',
      conflictTitle: '与 dsh-archive-trash 冲突',
      conflictBody:
        '两个插件都提供会话删除入口，不能同时启用。请到「设置 → 插件」停用其中一个，然后重新加载页面。在冲突解决前，本插件不会创建文件夹，也不会删除会话。',
      missingRegistry: '当前 profile 没有 workspace 注册表，无法列出归档会话。',
      refresh: '刷新',
      loading: '读取中…',
      selectAll: '全选',
      clearSel: '取消选择',
      invertSel: '反选',
      selectedN: (n) => `已选 ${n} 项`,
      moveToTrash: '移入回收站',
      restore: '还原',
      purge: '彻底删除',
      purgeAll: '清空回收站',
      moveSelectedTitle: '把选中的会话和日期文件夹一起移入回收站',
      restoreSelectedTitle: '把选中的会话和日期文件夹还原到原位',
      purgeSelectedTitle: '永久删除选中的回收站条目',
      confirmTrash: (n) => `把 ${n} 个归档会话移入回收站？会话日志和对应的日期文件夹会一起搬走，之后可以一起还原。`,
      confirmRestore: (n) => `还原 ${n} 条记录？会话日志和日期文件夹会回到原位置；目标位置被占用时会整条拒绝。`,
      confirmPurge: (n) => `永久删除 ${n} 条记录？会话日志和日期文件夹都会被删掉，无法恢复。`,
      confirmPurgeAll: (n) => `清空回收站里的全部 ${n} 条记录？删除后无法恢复。`,
      yes: '确认',
      no: '再想想',
      emptyArchived: '没有已归档的会话 ✨',
      emptyArchivedHint: '先在侧边栏归档一个会话，它就会出现在这里。删除时才会搬动日期文件夹。',
      emptyTrash: '回收站是空的 🧼',
      emptyTrashHint: '被删除的会话日志和日期文件夹会在这里成对出现，随时可以还原。',
      runningBlocked: '这个会话仍在运行，先等它结束或停止后再删除。',
      noTitle: '（未命名会话）',
      deletedAt: '删除于',
      folder: '文件夹',
      noFolder: '没有关联文件夹',
      folderMissing: '文件夹已被手动删除；删除会话时会静默跳过',
      folderMissingTag: '文件夹缺失',
      folderLinked: '已关联',
      runningTag: '运行中',
      brokenEntry: '元数据损坏',
      moved: (n) => `已移入回收站：${n} 个`,
      restored: (n) => `已还原：${n} 个`,
      purged: (n) => `已彻底删除：${n} 个`,
      failedN: (n) => `，失败 ${n} 个`,
      skippedFolders: (n) => `；${n} 个会话没有可搬移的文件夹（已跳过）`,
      needSelection: '先选中至少一项',
      loadFailed: (e) => `读取失败：${e}`,
      opFailed: (e) => `操作失败：${e}`,
      conflictShort: '与 dsh-archive-trash 冲突，请先停用其中一个插件',
      footer: '回收站位置',
    }

    const EN = {
      sectionLabel: 'Session workspaces',
      title: 'Session workspaces and trash',
      desc: 'Every new session gets its own dated folder inside the workspace, and the agent is told to put intermediate artifacts there. Deleting an archived session moves its log and that folder into DeepSeek Harness internal trash as one entry that can be restored together. Archiving never touches the folder.',
      tabArchived: 'Archived',
      tabTrash: 'Trash',
      conflictTitle: 'Conflicts with dsh-archive-trash',
      conflictBody:
        'Both plugins provide a session-deletion entry, so they cannot be enabled together. Disable one in Settings → Plugins, then reload the page. Until the conflict is resolved this plugin creates no folders and deletes no sessions.',
      missingRegistry: 'This profile has no workspace registry, so archived sessions cannot be listed.',
      refresh: 'Refresh',
      loading: 'Loading…',
      selectAll: 'Select all',
      clearSel: 'Clear',
      invertSel: 'Invert',
      selectedN: (n) => `${n} selected`,
      moveToTrash: 'Move to trash',
      restore: 'Restore',
      purge: 'Delete forever',
      purgeAll: 'Empty trash',
      moveSelectedTitle: 'Move the selected sessions and their date folders to the trash',
      restoreSelectedTitle: 'Restore the selected sessions and date folders to their original paths',
      purgeSelectedTitle: 'Permanently delete the selected trash entries',
      confirmTrash: (n) => `Move ${n} archived session(s) to the trash? Each session log and its date folder move together and can be restored together.`,
      confirmRestore: (n) => `Restore ${n} entry/entries? The session log and date folder return to their original paths; an occupied target refuses the whole entry.`,
      confirmPurge: (n) => `Permanently delete ${n} entry/entries? Their session logs and date folders are removed for good.`,
      confirmPurgeAll: (n) => `Empty all ${n} trash entries? This cannot be undone.`,
      yes: 'Confirm',
      no: 'Never mind',
      emptyArchived: 'No archived sessions ✨',
      emptyArchivedHint: 'Archive a session from the sidebar and it will appear here. Its folder is touched only on delete.',
      emptyTrash: 'Trash is empty 🧼',
      emptyTrashHint: 'Deleted session logs and their date folders appear here together and can be restored.',
      runningBlocked: 'This session is still running. Wait for it to finish or stop it before deleting.',
      noTitle: '(untitled session)',
      deletedAt: 'deleted',
      folder: 'Folder',
      noFolder: 'No linked folder',
      folderMissing: 'The folder was deleted by hand; deleting this session skips it silently',
      folderMissingTag: 'Folder missing',
      folderLinked: 'linked',
      runningTag: 'running',
      brokenEntry: 'Broken metadata',
      moved: (n) => `Moved to trash: ${n}`,
      restored: (n) => `Restored: ${n}`,
      purged: (n) => `Deleted forever: ${n}`,
      failedN: (n) => `, ${n} failed`,
      skippedFolders: (n) => `; ${n} session(s) had no folder to move (skipped)`,
      needSelection: 'Select at least one item first',
      loadFailed: (e) => `Load failed: ${e}`,
      opFailed: (e) => `Operation failed: ${e}`,
      conflictShort: 'dsh-archive-trash is enabled; disable one of the two plugins first',
      footer: 'Trash location',
    }

    let locale = 'zh'
    function isEnglish() {
      return String(locale).toLowerCase().startsWith('en')
    }
    function t(key, ...args) {
      const dictionary = isEnglish() ? EN : ZH
      const value = dictionary[key]
      if (typeof value === 'function') return value(...args)
      return value ?? key
    }

    async function callApi(action, payload) {
      const response = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...(payload || {}) }),
      })
      const data = await response.json().catch(() => ({}))
      if (data.error === 'conflict') throw new Error(t('conflictShort'))
      if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`)
      return data
    }

    function formatBytes(bytes) {
      const value = Number(bytes) || 0
      if (value < 1024) return `${value} B`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
      if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`
      return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`
    }

    function formatDate(ms) {
      const value = Number(ms) || 0
      if (!value) return '—'
      try {
        return new Date(value).toLocaleString(isEnglish() ? 'en-US' : 'zh-CN', { hour12: false })
      } catch {
        return '—'
      }
    }

    function shortCwd(cwd) {
      const value = String(cwd || '')
      if (!value) return ''
      const parts = value.split(/[\\/]+/).filter(Boolean)
      if (parts.length <= 2) return value
      return `…/${parts.slice(-2).join('/')}`
    }

    function TrashIcon({ size = 13 }) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: 'M2.5 4.5h11' }),
        h('path', { d: 'M6 4.5V3a.5.5 0 0 1 .5-.5h3A.5.5 0 0 1 10 3v1.5' }),
        h('path', { d: 'M4 4.5l.6 8.1a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9L12 4.5' }),
        h('path', { d: 'M6.7 7v4M9.3 7v4' }),
      )
    }

    function FolderIcon({ size = 13 }) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: 'M2 5a1.5 1.5 0 0 1 1.5-1.5h3l1.2 1.5h4.8A1.5 1.5 0 0 1 14 6.5v5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z' }),
      )
    }

    function RestoreIcon({ size = 13 }) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: 'M3 7a5 5 0 1 1 1.6 4.4' }),
        h('path', { d: 'M3 3v4h4' }),
      )
    }

    function WorkspacePanel() {
      const [tab, setTab] = useState('archived')
      const [state, setState] = useState({
        status: 'loading',
        archived: [],
        trash: [],
        conflict: null,
        missingRegistry: false,
        error: null,
      })
      const [selected, setSelected] = useState(() => new Set())
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState(null)
      const [confirm, setConfirm] = useState(null)

      useEffect(() => ensureStyle(), [])

      const load = useCallback(async () => {
        setState((previous) => ({ ...previous, status: 'loading' }))
        try {
          const data = await callApi('list')
          setState({
            status: 'ready',
            archived: Array.isArray(data.items) ? data.items : [],
            trash: Array.isArray(data.trash) ? data.trash : [],
            conflict: data.conflict || null,
            missingRegistry: data.missingRegistry === true,
            error: null,
          })
        } catch (error) {
          setState((previous) => ({
            ...previous,
            status: 'error',
            error: String(error?.message ?? error),
          }))
        }
      }, [])

      useEffect(() => {
        void load()
      }, [load])

      useEffect(() => {
        setSelected(new Set())
        setConfirm(null)
      }, [tab])

      const rows = tab === 'archived' ? state.archived : state.trash
      const keyOf = (row) => (tab === 'trash' ? row.entryId : row.sessionId)
      const rowDisabled = (row) => tab === 'archived' && row.running === true

      const toggle = (key) => {
        setSelected((previous) => {
          const next = new Set(previous)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          return next
        })
      }

      const selectableRows = rows.filter((row) => !rowDisabled(row))
      const allSelected = selectableRows.length > 0 && selected.size === selectableRows.length
      const toggleAll = () =>
        setSelected(allSelected ? new Set() : new Set(selectableRows.map((row) => keyOf(row))))
      const invertAll = () =>
        setSelected((previous) => {
          const next = new Set()
          for (const row of selectableRows) {
            const key = keyOf(row)
            if (!previous.has(key)) next.add(key)
          }
          return next
        })

      const run = async (operation, successText) => {
        setBusy(true)
        setNotice(null)
        try {
          const message = await operation()
          setNotice({ kind: 'ok', text: successText ? successText(message) : message })
          setConfirm(null)
          setSelected(new Set())
          await load()
        } catch (error) {
          setNotice({ kind: 'err', text: t('opFailed', String(error?.message ?? error)) })
        } finally {
          setBusy(false)
        }
      }

      const doMove = () =>
        run(async () => {
          const data = await callApi('delete', { sessionIds: [...selected] })
          const failed = data.failed?.length ?? 0
          return t('moved', data.moved?.length ?? 0) + (failed ? t('failedN', failed) : '')
        })

      const doRestore = () =>
        run(async () => {
          const data = await callApi('restore', { entryIds: [...selected] })
          const failed = data.failed?.length ?? 0
          return t('restored', data.restored?.length ?? 0) + (failed ? t('failedN', failed) : '')
        })

      const doPurge = (all) =>
        run(async () => {
          const entryIds = all ? [] : [...selected]
          const data = await callApi('purge', { entryIds })
          return t('purged', data.purged?.length ?? 0)
        })

      const confirmKind = confirm?.kind ?? null
      const confirmDanger = confirmKind === 'trash' || confirmKind === 'purge' || confirmKind === 'purgeAll'
      const confirmText =
        confirmKind === 'trash'
          ? t('confirmTrash', selected.size)
          : confirmKind === 'restore'
            ? t('confirmRestore', selected.size)
            : confirmKind === 'purge'
              ? t('confirmPurge', selected.size)
              : confirmKind === 'purgeAll'
                ? t('confirmPurgeAll', state.trash.length)
                : ''

      const onConfirm = () => {
        if (confirmKind === 'trash') void doMove()
        else if (confirmKind === 'restore') void doRestore()
        else if (confirmKind === 'purge') void doPurge(false)
        else if (confirmKind === 'purgeAll') void doPurge(true)
      }

      const selectedBytes = useMemo(() => {
        let total = 0
        for (const row of rows) {
          if (selected.has(keyOf(row))) total += Number(row.bytes) || 0
        }
        return total
      }, [rows, selected, tab])

      const disabled = busy || Boolean(state.conflict)

      return h(
        'div',
        { className: 'sw-wrap' },
        h(
          'div',
          { className: 'sw-head' },
          h('h3', { className: 'sw-title' }, t('title')),
          h('p', { className: 'sw-desc' }, t('desc')),
        ),
        state.conflict
          ? h(
              'div',
              { className: 'sw-msg warn', role: 'alert' },
              h('strong', null, `${t('conflictTitle')}: `),
              t('conflictBody'),
            )
          : null,
        state.missingRegistry ? h('div', { className: 'sw-msg warn' }, t('missingRegistry')) : null,
        h(
          'div',
          { className: 'sw-bar' },
          h(
            'div',
            { className: 'sw-tabs', role: 'tablist' },
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'sw-tab',
                'aria-selected': String(tab === 'archived'),
                onClick: () => setTab('archived'),
              },
              `${t('tabArchived')} (${state.archived.length})`,
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'sw-tab',
                'aria-selected': String(tab === 'trash'),
                onClick: () => setTab('trash'),
              },
              `${t('tabTrash')} (${state.trash.length})`,
            ),
          ),
          h('span', { className: 'sw-spacer' }),
          selectableRows.length > 0
            ? h(
                'button',
                { type: 'button', className: 'sw-btn ghost', onClick: toggleAll, disabled },
                allSelected ? t('clearSel') : t('selectAll'),
              )
            : null,
          selectableRows.length > 1
            ? h('button', { type: 'button', className: 'sw-btn ghost', onClick: invertAll, disabled }, t('invertSel'))
            : null,
          selected.size > 0
            ? h(
                'span',
                { className: 'sw-count' },
                `${t('selectedN', selected.size)}${selectedBytes > 0 ? ` · ${formatBytes(selectedBytes)}` : ''}`,
              )
            : null,
          h(
            'button',
            { type: 'button', className: 'sw-btn ghost', onClick: () => void load(), disabled: busy || state.status === 'loading' },
            t('refresh'),
          ),
        ),
        state.status === 'error'
          ? h('div', { className: 'sw-msg err', role: 'alert' }, t('loadFailed', state.error || ''))
          : null,
        notice ? h('div', { className: `sw-msg ${notice.kind}`, role: 'status' }, notice.text) : null,
        state.status === 'loading' && rows.length === 0
          ? h('div', { className: 'sw-empty' }, h('span', { className: 'sw-empty-emoji' }, '⏳'), h('span', null, t('loading')))
          : rows.length === 0
            ? h(
                'div',
                { className: 'sw-empty' },
                h('span', { className: 'sw-empty-emoji' }, tab === 'archived' ? '🗂️' : '🗑️'),
                h('span', null, tab === 'archived' ? t('emptyArchived') : t('emptyTrash')),
                h('span', { className: 'sw-hint' }, tab === 'archived' ? t('emptyArchivedHint') : t('emptyTrashHint')),
              )
            : h(
                'div',
                { className: 'sw-list', role: 'list' },
                rows.map((row) => {
                  const key = keyOf(row)
                  const checked = selected.has(key)
                  const disabledRow = rowDisabled(row)
                  const title = String(row.title || '').trim()
                  const when = tab === 'archived' ? row.createdAt : row.deletedAt
                  const folderName = tab === 'archived' ? row.folder : row.workspaceFolder
                  const missingFolder = tab === 'archived' && !row.folderExists && row.linkedFolder
                  return h(
                    'label',
                    { className: 'sw-row', role: 'listitem', key },
                    h('input', {
                      className: 'sw-check',
                      type: 'checkbox',
                      checked,
                      disabled: disabled || disabledRow,
                      onChange: () => toggle(key),
                    }),
                    h(
                      'span',
                      { className: 'sw-main' },
                      h(
                        'span',
                        { className: title ? 'sw-name' : 'sw-name empty', title: title || undefined },
                        title || t('noTitle'),
                      ),
                      h(
                        'span',
                        { className: 'sw-meta' },
                        h('span', { className: 'sw-mono' }, key),
                        row.cwd ? h('span', { title: row.cwd }, shortCwd(row.cwd)) : null,
                        h('span', null, formatDate(when)),
                        row.bytes ? h('span', null, formatBytes(row.bytes)) : null,
                      ),
                    ),
                    folderName
                      ? h(
                          'span',
                          { className: 'sw-tag ok', title: tab === 'archived' ? row.folderPath || folderName : row.workspaceOriginalPath || folderName },
                          h(FolderIcon, { size: 11 }),
                          ` ${folderName}`,
                        )
                      : missingFolder
                        ? h('span', { className: 'sw-tag warn', title: t('folderMissing') }, t('folderMissingTag'))
                        : h('span', { className: 'sw-tag' }, t('noFolder')),
                    tab === 'archived' && row.running
                      ? h('span', { className: 'sw-tag running', title: t('runningBlocked') }, t('runningTag'))
                      : null,
                    tab === 'trash' && row.valid === false
                      ? h('span', { className: 'sw-tag warn' }, t('brokenEntry'))
                      : null,
                  )
                }),
              ),
        confirm
          ? h(
              'div',
              { className: `sw-confirm${confirmDanger ? '' : ' safe'}`, role: 'alertdialog' },
              h('span', null, confirmText),
              h('span', { className: 'sw-spacer' }),
              h('button', { type: 'button', className: 'sw-btn', onClick: () => setConfirm(null), disabled: busy }, t('no')),
              h(
                'button',
                { type: 'button', className: confirmDanger ? 'sw-btn danger' : 'sw-btn primary', onClick: onConfirm, disabled: busy },
                t('yes'),
              ),
            )
          : null,
        h(
          'div',
          { className: 'sw-bar' },
          tab === 'archived'
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'sw-btn danger',
                  disabled: disabled || selected.size === 0,
                  title: t('moveSelectedTitle'),
                  onClick: () => setConfirm({ kind: 'trash' }),
                },
                `${t('moveToTrash')} (${selected.size})`,
              )
            : h(
                'button',
                {
                  type: 'button',
                  className: 'sw-btn primary',
                  disabled: busy || selected.size === 0,
                  title: t('restoreSelectedTitle'),
                  onClick: () => setConfirm({ kind: 'restore' }),
                },
                `${t('restore')} (${selected.size})`,
              ),
          tab === 'trash'
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'sw-btn danger',
                  disabled: busy || selected.size === 0,
                  title: t('purgeSelectedTitle'),
                  onClick: () => setConfirm({ kind: 'purge' }),
                },
                t('purge'),
              )
            : null,
          tab === 'trash'
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'sw-btn danger',
                  disabled: busy || state.trash.length === 0,
                  onClick: () => setConfirm({ kind: 'purgeAll' }),
                },
                `${t('purgeAll')} (${state.trash.length})`,
              )
            : null,
          h('span', { className: 'sw-spacer' }),
          h('span', { className: 'sw-path' }, `${t('footer')}: $DSH_HOME/.trash/workspace-sessions`),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => ensureStyle(), 'session-workspaces: style')
        ctx.inject(['locale'], (scoped) => {
          try {
            locale = String(scoped.locale.getSnapshot?.()?.active ?? 'zh')
            const off = scoped.locale.subscribe?.(() => {
              locale = String(scoped.locale.getSnapshot?.()?.active ?? 'zh')
            })
            if (typeof off === 'function') scoped.effect(() => off, 'session-workspaces: locale')
          } catch {}
        })
        const slots = ctx.slots
        slots.inject('settings.section', () =>
          slots.register(
            {
              name: 'settings.section',
              id: 'session-workspaces',
              order: 41,
              label: () => (isEnglish() ? EN.sectionLabel : ZH.sectionLabel),
            },
            WorkspacePanel,
          ),
        )
      },
    }
  },
})
