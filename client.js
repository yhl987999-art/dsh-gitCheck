/**
 * Browser half of the Git branch switcher.
 *
 * One compact trigger per state: right-aligned in the New Session row while the
 * conversation is still empty (slot `conversation.hero.options`), and in the
 * composer status row once the composer is docked (slot
 * `conversation.composer.dock`). The trigger opens the shared dropdown Menu, so
 * the popup keeps the same skin as the workspace and preset controls. The Host
 * half owns every Git command.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-git-branch-switcher',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    /** Shared UI primitives (Menu, chevron icon); absent only in a stripped shell. */
    let primitives = null
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives')
    } catch {
      primitives = null
    }
    /** Logical Connection channel served by the Host half. */
    const CHANNEL = '/dsh-git-branch'
    /** Slot rendered right-aligned in the New Session row. */
    const HERO_SLOT = 'conversation.hero.options'
    /** Slot rendered in the composer status row. */
    const DOCK_SLOT = 'conversation.composer.dock'
    /** Locale namespace owned by this plugin. */
    const NS = 'gitBranchSwitcher'
    /** How long one outcome stays visible. */
    const NOTICE_MS = 6000

    const EN = {
      title: 'Branch',
      menuTitle: 'Switch branch',
      current: 'current',
      loading: 'Reading branches…',
      notRepo: 'Not a Git repository',
      unavailable: 'Branch unavailable',
      offline: 'the Harness Host is unreachable',
      offlineStatus: 'the Harness Host answered HTTP {status}',
      detached: 'Detached at {branch}',
      noBranches: 'No local branch',
      dirty: '{count} uncommitted',
      switching: 'Stashing and switching to {branch}…',
      switched: 'Switched to {branch}',
      switchedStash: 'Switched to {branch}, stashed as {stash}',
      same: 'Already on {branch}',
      invalid: 'Unknown branch {branch}',
      failed: 'Switch to {branch} failed: {message}',
      failedStash: 'Nothing was switched, stashing failed: {message}',
      failedAfterStash: 'Stashed as {stash}, but switching to {branch} failed: {message}',
      retry: 'Retry',
    }

    const ZH = {
      title: '分支',
      menuTitle: '切换分支',
      current: '当前',
      loading: '读取分支…',
      notRepo: '非 Git 仓库',
      unavailable: '无法获取分支',
      offline: '无法连接 Harness 主机',
      offlineStatus: 'Harness 主机返回 HTTP {status}',
      detached: '游离 HEAD：{branch}',
      noBranches: '没有本地分支',
      dirty: '{count} 处未提交',
      switching: '正在暂存并切换到 {branch}…',
      switched: '已切换到 {branch}',
      switchedStash: '已切换到 {branch}，改动已暂存为 {stash}',
      same: '已在 {branch} 分支',
      invalid: '分支 {branch} 不存在',
      failed: '切换到 {branch} 失败：{message}',
      failedStash: '暂存失败，分支未切换：{message}',
      failedAfterStash: '已暂存为 {stash}，但切换到 {branch} 失败：{message}',
      retry: '重试',
    }

    const CSS = [
      '.gbs-root{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;}',
      '.gbs-trigger{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 6px;border:0;',
      'background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;',
      'line-height:18px;border-radius:6px;cursor:pointer;min-width:0;max-width:100%;}',
      '.gbs-trigger:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);}',
      '.gbs-trigger:disabled{cursor:default;opacity:.6;}',
      '.gbs-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}',
      '.gbs-glyph{display:inline-flex;align-items:center;flex:0 0 auto;}',
      '.gbs-name{min-width:0;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.gbs-chevron{display:inline-flex;align-items:center;flex:0 0 auto;opacity:.8;}',
      '.gbs-dot{flex:0 0 auto;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-warn-primary);}',
      '.gbs-notice{flex:0 1 auto;min-width:0;max-width:240px;overflow:hidden;text-overflow:ellipsis;',
      'white-space:nowrap;font-size:12px;line-height:18px;}',
      '.gbs-notice-success{color:var(--dsw-alias-state-success-primary);}',
      '.gbs-notice-error{color:var(--dsw-alias-state-error-primary);}',
      '.gbs-notice-pending,.gbs-notice-muted{color:var(--dsw-alias-label-secondary);}',
      '.gbs-option{display:inline-flex;align-items:baseline;gap:8px;min-width:0;}',
      '.gbs-optionName{min-width:0;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      'font-size:12px;}',
      '.gbs-optionNote{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);font-size:11px;}',
      '.gbs-native{appearance:none;-webkit-appearance:none;height:24px;border:0;background:transparent;',
      'color:inherit;font:inherit;font-size:12px;padding:0 4px;cursor:pointer;max-width:180px;}',
    ].join('')

    /** Branch glyph drawn with the surrounding text color. */
    const GLYPH = h(
      'svg',
      { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true, focusable: 'false' },
      h('g', { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' },
        h('circle', { cx: 4.2, cy: 3.4, r: 1.7 }),
        h('circle', { cx: 4.2, cy: 12.6, r: 1.7 }),
        h('circle', { cx: 11.8, cy: 6.2, r: 1.7 }),
        h('path', { d: 'M4.2 5.1v5.8' }),
        h('path', { d: 'M11.8 7.9c0 2.7-2.6 3.4-6.1 3.9' })),
    )

    /** Chevron matching the shipped controls; the primitive is preferred. */
    const Chevron = primitives !== null && typeof primitives.IconChevronDownOutlineRegular === 'function'
      ? h(primitives.IconChevronDownOutlineRegular, { size: 12 })
      : h(
        'svg',
        { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M4.2 6.2 8 10l3.8-3.8',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )

    /** Trim one Git diagnostic for inline display. */
    function briefly(text) {
      const flat = String(text).replace(/\s+/g, ' ').trim()
      if (flat === '') return 'unknown error'
      return flat.length > 180 ? `${flat.slice(0, 177)}…` : flat
    }

    /** Fill `{name}` placeholders. */
    function format(text, params) {
      if (params === undefined) return text
      return text.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])))
    }

    /** Whether the browser asked for Chinese. */
    function prefersChinese() {
      const languages = typeof navigator === 'undefined'
        ? []
        : (navigator.languages !== undefined && navigator.languages.length > 0
          ? navigator.languages
          : [navigator.language])
      return languages.some((language) => String(language).toLowerCase().startsWith('zh'))
    }

    /**
     * Build the fallback translate function used when the slot seat supplies no `t`.
     * @returns translate function reading the built-in dictionaries.
     */
    function fallbackTranslate() {
      const table = prefersChinese() ? ZH : EN
      return (key, params) => format(table[key] ?? key, params)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const fallback = fallbackTranslate()

        /** Register both dictionaries and return the namespace binding, if any. */
        function bindLocale() {
          try {
            ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'git-branch-switcher: locale')
            return ctx.locale.bind(NS)
          } catch {
            return null
          }
        }

        const bound = bindLocale()

        /** Resolve the seat `t` when present, else the namespace binding, else the fallback. */
        function translateFor(props) {
          if (props !== undefined && props !== null && typeof props.t === 'function') return props.t
          if (bound !== null) return bound
          return fallback
        }

        /** Describe one failed call as a kind plus an optional detail. */
        function transportError(kind, message, status) {
          const failure = new Error(message === undefined ? kind : message)
          failure.kind = kind
          failure.status = status
          return failure
        }

        /** Render one failed call in the active language. */
        function describeFailure(t, error) {
          const kind = error === null || error === undefined ? '' : error.kind
          if (kind === 'offline') return t('offline')
          if (kind === 'http') return t('offlineStatus', { status: error.status })
          return briefly(error !== null && error !== undefined && error.message ? error.message : error)
        }

        /** Call one endpoint of this bundle's Host half. */
        async function call(endpoint, payload, signal) {
          let response
          try {
            response = await fetch(`${CHANNEL.slice(1)}/${endpoint}`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(payload),
              credentials: 'same-origin',
              cache: 'no-store',
              ...(signal === undefined ? {} : { signal }),
            })
          } catch (error) {
            if (signal !== undefined && signal.aborted) throw error
            throw transportError('offline')
          }
          if (!response.ok) throw transportError('http', undefined, response.status)
          const data = await response.json()
          if (data === null || typeof data !== 'object' || data.ok !== true) {
            const message = data && data.error && data.error.message ? data.error.message : 'request failed'
            throw transportError('host', message)
          }
          return data.value
        }

        /** One compact branch control with the shared dropdown Menu. */
        function GitBranchSwitcher(props) {
          const t = translateFor(props)
          const sessionId = props === undefined ? undefined : props.sessionId
          const [snapshot, setSnapshot] = React.useState({ phase: 'loading' })
          const [busy, setBusy] = React.useState(false)
          const [menuOpen, setMenuOpen] = React.useState(false)
          const [notice, setNotice] = React.useState(null)
          const [attempt, setAttempt] = React.useState(0)
          const alive = React.useRef(true)
          const retries = React.useRef(0)
          const current = snapshot.phase === 'ready' && snapshot.value.isRepo ? snapshot.value.current : ''

          React.useEffect(() => () => {
            alive.current = false
          }, [])

          /** Read the repository state again. */
          const refresh = () => {
            if (sessionId === undefined) return
            call('state', { sessionId }).then((value) => {
              if (alive.current) setSnapshot({ phase: 'ready', value })
            }).catch((error) => {
              if (alive.current) setSnapshot({ phase: 'error', message: describeFailure(t, error) })
            })
          }

          React.useEffect(() => {
            if (sessionId === undefined) return undefined
            const controller = new AbortController()
            setSnapshot({ phase: 'loading' })
            call('state', { sessionId }, controller.signal).then((value) => {
              if (!controller.signal.aborted) setSnapshot({ phase: 'ready', value })
            }).catch((error) => {
              if (controller.signal.aborted) return
              // A Session that was just opened may not be storable yet; retry twice before reporting.
              if (error !== null && error !== undefined && error.kind === 'host' && retries.current < 2) {
                retries.current += 1
                setTimeout(() => {
                  if (!controller.signal.aborted) setAttempt(count => count + 1)
                }, 900)
                return
              }
              setSnapshot({ phase: 'error', message: describeFailure(t, error) })
            })
            return () => {
              controller.abort()
            }
          }, [sessionId, attempt])

          React.useEffect(() => {
            if (notice === null) return undefined
            const id = setTimeout(() => {
              setNotice(null)
            }, NOTICE_MS)
            return () => {
              clearTimeout(id)
            }
          }, [notice])

          /** Translate one Host switch result into a visible message. */
          const describe = (result) => {
            const detail = briefly(result.detail)
            if (result.status === 'switched') {
              return result.stashName === null
                ? { tone: 'success', text: t('switched', { branch: result.to }) }
                : { tone: 'success', text: t('switchedStash', { branch: result.to, stash: result.stashName }) }
            }
            if (result.status === 'same') return { tone: 'muted', text: t('same', { branch: result.to }) }
            if (result.status === 'invalid') return { tone: 'error', text: t('invalid', { branch: result.to }) }
            if (result.status === 'stash-failed') return { tone: 'error', text: t('failedStash', { message: detail }) }
            if (result.status === 'failed' && result.stashName !== null) {
              return {
                tone: 'error',
                text: t('failedAfterStash', { branch: result.to, stash: result.stashName, message: detail }),
              }
            }
            return { tone: 'error', text: t('failed', { branch: result.to, message: detail }) }
          }

          /** Check out one listed branch, stashing first when the Host reports changes. */
          const switchTo = async (branch) => {
            if (busy || branch === '' || snapshot.phase !== 'ready') return
            if (branch === snapshot.value.current) return
            setBusy(true)
            setNotice({ tone: 'pending', text: t('switching', { branch }) })
            try {
              const result = await call('switch', { sessionId, branch })
              if (alive.current) setNotice(describe(result))
            } catch (error) {
              if (alive.current) {
                const detail = describeFailure(t, error)
                setNotice({ tone: 'error', text: t('failed', { branch, message: detail }) })
              }
            } finally {
              if (alive.current) {
                setBusy(false)
                refresh()
              }
            }
          }

          const status = notice === null
            ? null
            : h('span', {
              key: 'notice',
              className: `gbs-notice gbs-notice-${notice.tone}`,
              role: 'status',
              title: notice.text,
            }, notice.text)

          if (sessionId === undefined) return h(React.Fragment, null, h('style', { key: 'git-branch-switcher-style' }, CSS))

          const style = h('style', { key: 'git-branch-switcher-style' }, CSS)

          if (snapshot.phase !== 'ready') {
            const failed = snapshot.phase === 'error'
            return h(React.Fragment, null, style, h('span', { className: 'gbs-root' },
              h('button', {
                type: 'button',
                className: 'gbs-trigger',
                title: failed ? snapshot.message : undefined,
                onClick: failed ? () => setAttempt(count => count + 1) : undefined,
              },
                h('span', { className: 'gbs-glyph' }, GLYPH),
                h('span', { className: 'gbs-name' }, failed ? t('unavailable') : t('loading')))))
          }

          if (!snapshot.value.isRepo) {
            return h(React.Fragment, null, style, h('span', { className: 'gbs-root' },
              h('span', { className: 'gbs-trigger', style: { cursor: 'default' }, title: snapshot.value.cwd },
                h('span', { className: 'gbs-glyph' }, GLYPH),
                h('span', { className: 'gbs-name' }, t('notRepo'))),
              status))
          }

          const branches = snapshot.value.branches
          const detached = current !== '' && !branches.includes(current) ? current : ''
          const dirty = snapshot.value.dirty
          const title = dirty ? `${t('title')} · ${t('dirty', { count: snapshot.value.changed })}` : t('title')

          const items = []
          items.push({ type: 'label', id: '__title', text: t('menuTitle') })
          if (detached !== '') {
            items.push({ id: '__detached', label: h('span', { className: 'gbs-option' },
              h('span', { className: 'gbs-optionNote' }, t('detached', { branch: detached }))), disabled: true })
          }
          if (branches.length === 0) {
            items.push({ id: '__empty', label: h('span', { className: 'gbs-option' },
              h('span', { className: 'gbs-optionNote' }, t('noBranches'))), disabled: true })
          }
          for (const name of branches) {
            items.push({
              id: name,
              label: h('span', { className: 'gbs-option' },
                h('span', { className: 'gbs-optionName' }, name),
                name === current ? h('span', { className: 'gbs-optionNote' }, t('current')) : null),
            })
          }

          const trigger = h('button', {
            type: 'button',
            className: 'gbs-trigger',
            title,
            disabled: busy || branches.length === 0,
            'aria-haspopup': 'menu',
            'aria-expanded': menuOpen,
            'aria-label': t('title'),
            onClick: () => {
              if (busy) return
              setMenuOpen(open => !open)
              if (!menuOpen) refresh()
            },
          },
            h('span', { className: 'gbs-glyph' }, GLYPH),
            h('span', { className: 'gbs-name' }, detached !== '' ? t('detached', { branch: detached }) : current !== '' ? current : t('noBranches')),
            h('span', { className: 'gbs-chevron' }, Chevron))

          /** Native fallback used only when the shared Menu primitive is unavailable. */
          const nativeTrigger = h('span', { className: 'gbs-trigger' },
            h('span', { className: 'gbs-glyph' }, GLYPH),
            h('select', {
              className: 'gbs-native',
              value: detached !== '' ? '' : current,
              disabled: busy || branches.length === 0,
              'aria-label': t('title'),
              onChange: (event) => {
                const value = event.target.value
                event.target.value = detached !== '' ? '' : current
                switchTo(value)
              },
            },
              detached !== ''
                ? h('option', { key: 'detached', value: '', disabled: true }, detached)
                : null,
              branches.length === 0
                ? h('option', { key: 'empty', value: '', disabled: true }, t('noBranches'))
                : null,
              branches.map(name => h('option', { key: name, value: name }, name))),
            h('span', { className: 'gbs-chevron' }, Chevron))

          const control = primitives !== null && typeof primitives.Menu === 'function'
            ? h(primitives.Menu, {
              open: menuOpen,
              items,
              selectedId: current === '' ? undefined : current,
              onSelect: (id) => {
                setMenuOpen(false)
                if (typeof id === 'string' && !id.startsWith('__')) switchTo(id)
              },
              onClose: () => setMenuOpen(false),
              side: 'bottom',
              align: 'end',
              portal: true,
              anchor: trigger,
            })
            : nativeTrigger

          return h(React.Fragment, null, style, h('span', { className: 'gbs-root' },
            control,
            dirty ? h('span', { key: 'dirty', className: 'gbs-dot', title: t('dirty', { count: snapshot.value.changed }) }) : null,
            status))
        }

        /** Register the control into one slot key. */
        const register = (slot) => ctx.slots.inject(slot, () => ctx.slots.register({
          name: slot,
          id: 'git-branch-switcher',
          order: 2,
          locale: NS,
          label: () => (bound === null ? fallback('title') : bound('title')),
          inject: (sessionId) => ({ sessionId }),
        }, GitBranchSwitcher))

        register(HERO_SLOT)
        register(DOCK_SLOT)
      },
    }
  },
})
