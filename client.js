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
      search: 'Search branches…',
      noMatch: 'No matching branch',
      current: 'current',
      loading: 'Reading Git branches…',
      notRepo: 'Not a Git repository',
      unavailable: 'Branch unavailable',
      offline: 'the Harness Host is unreachable',
      offlineStatus: 'the Harness Host answered HTTP {status}',
      detached: 'Detached at {branch}',
      noBranches: 'No local branch',
      dirty: '{count} uncommitted',
      switching: 'Stashing changes, then switching to {branch}…',
      switchingClean: 'Switching to {branch}…',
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
      search: '搜索分支…',
      noMatch: '没有匹配的分支',
      current: '当前',
      loading: '正在获取 Git 分支…',
      notRepo: '非 Git 仓库',
      unavailable: '无法获取分支',
      offline: '无法连接 Harness 主机',
      offlineStatus: 'Harness 主机返回 HTTP {status}',
      detached: '游离 HEAD：{branch}',
      noBranches: '没有本地分支',
      dirty: '{count} 处未提交',
      switching: '正在暂存改动，然后切换到 {branch}…',
      switchingClean: '正在切换到 {branch}…',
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
      '.gbs-notice{display:inline-flex;align-items:center;gap:6px;flex:0 1 auto;min-width:0;max-width:260px;',
      'font-size:12px;line-height:18px;}',
      '.gbs-noticeText{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.gbs-notice-error{color:var(--dsw-alias-state-error-primary);}',
      '.gbs-notice-muted{color:var(--dsw-alias-label-secondary);}',
      '.gbs-notice-pending,.gbs-notice-success{box-sizing:border-box;flex:0 1 auto;align-self:center;height:22px;',
      'padding:0 9px 0 7px;border-radius:999px;',
      'background:color-mix(in srgb,currentColor 7%,transparent);',
      'box-shadow:inset 0 0 0 .5px color-mix(in srgb,currentColor 10%,transparent);',
      'animation:gbs-notice-in .18s ease-out both;}',
      '.gbs-notice-pending{color:var(--dsw-alias-label-secondary);}',
      '.gbs-notice-pending .gbs-noticeText{color:var(--dsw-alias-label-primary);}',
      '.gbs-notice-success{color:var(--dsw-alias-state-success-primary);}',
      '.gbs-spin{box-sizing:border-box;flex:0 0 auto;width:10px;height:10px;border:1.5px solid currentColor;',
      'border-right-color:transparent;border-radius:50%;opacity:.6;animation:gbs-spin .8s linear infinite;}',
      '@keyframes gbs-spin{to{transform:rotate(360deg);}}',
      '@keyframes gbs-notice-in{from{opacity:0;transform:translateY(1px);}to{opacity:1;transform:none;}}',
      '@media (prefers-reduced-motion:reduce){.gbs-notice-pending,.gbs-notice-success{animation:none;}',
      '.gbs-spin{animation:none;}}',
      '.gbs-menu.gbs-menu{min-width:min(220px,calc(100vw - 24px));max-height:min(320px,60dvh);}',
      '.gbs-menu>div[role="presentation"]{overscroll-behavior:contain;}',
      '.gbs-menu [role="presentation"]:has(> .gbs-search){position:sticky;top:0;z-index:1;',
      'background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 96%,var(--dsw-alias-label-primary));',
      'border-bottom:.5px solid color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}',
      '.gbs-search{display:flex;min-width:0;}',
      '.gbs-searchField{display:flex;align-items:center;gap:6px;flex:1;min-width:0;height:26px;padding:0 8px;',
      'border:.5px solid color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);border-radius:6px;',
      'background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}',
      '.gbs-searchField:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);}',
      '.gbs-searchGlyph{display:inline-flex;flex:0 0 auto;color:var(--dsw-alias-label-tertiary);}',
      '.gbs-searchInput{flex:1;min-width:0;height:100%;padding:0;border:0;background:transparent;',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;outline:none;}',
      '.gbs-searchInput::placeholder{color:var(--dsw-alias-label-tertiary);}',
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

    /** Magnifier for the branch search field. */
    const SEARCH_GLYPH = h(
      'svg',
      { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true, focusable: 'false' },
      h('g', { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' },
        h('circle', { cx: 7, cy: 7, r: 4.2 }),
        h('path', { d: 'M10.2 10.2 14 14' })),
    )

    /**
     * In-progress glyph shown beside the pending switch notice. The shared
     * StateDot spinner keeps the motion and color of the Harness itself; a
     * plain CSS ring stands in when the primitives are unavailable.
     */
    const SPINNER = primitives !== null && typeof primitives.StateDot === 'function'
      ? h(primitives.StateDot, { state: 'ongoing', size: 12 })
      : h('span', { className: 'gbs-spin', 'aria-hidden': true })

    /** Check glyph shown beside the success notice; the shared icon is preferred. */
    const CHECK_GLYPH = primitives !== null && typeof primitives.IconCheckOutlineRegular === 'function'
      ? h(primitives.IconCheckOutlineRegular, { size: 12 })
      : h(
        'svg',
        { viewBox: '0 0 16 16', width: 12, height: 12, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M3.4 8.4 6.6 11.4 12.6 4.8',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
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
          const [search, setSearch] = React.useState('')
          const [notice, setNotice] = React.useState(null)
          const [attempt, setAttempt] = React.useState(0)
          const alive = React.useRef(true)
          const retries = React.useRef(0)
          const refreshSeq = React.useRef(0)
          const searchRef = React.useRef(null)
          const current = snapshot.phase === 'ready' && snapshot.value.isRepo ? snapshot.value.current : ''

          React.useEffect(() => () => {
            alive.current = false
          }, [])

          /** Read the repository state again. */
          const refresh = () => {
            if (sessionId === undefined) return
            const seq = ++refreshSeq.current
            call('state', { sessionId }).then((value) => {
              if (alive.current && seq === refreshSeq.current) setSnapshot({ phase: 'ready', value })
            }).catch((error) => {
              if (alive.current && seq === refreshSeq.current) {
                setSnapshot({ phase: 'error', message: describeFailure(t, error) })
              }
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

          // Opening the menu focuses its search field on desktop; the field
          // resets whenever the menu closes, so a later branch list starts clean.
          React.useEffect(() => {
            if (!menuOpen) {
              setSearch('')
              return undefined
            }
            if (primitives !== null && typeof primitives.isMobileDevice === 'function' && primitives.isMobileDevice()) {
              return undefined
            }
            const id = setTimeout(() => {
              searchRef.current?.focus()
            }, 0)
            return () => {
              clearTimeout(id)
            }
          }, [menuOpen])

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
            setNotice({
              tone: 'pending',
              text: snapshot.value.dirty ? t('switching', { branch }) : t('switchingClean', { branch }),
            })
            try {
              const result = await call('switch', { sessionId, branch })
              if (alive.current) {
                // Show the new checkout in the same render as its success
                // notice; the Host state read below only confirms it.
                if (result.status === 'switched') {
                  // Invalidate a state read started before the switch; its
                  // answer would put the old branch back on screen.
                  refreshSeq.current += 1
                  setSnapshot(previous => previous.phase === 'ready' && previous.value.isRepo
                    ? {
                      phase: 'ready',
                      value: { ...previous.value, current: result.to, dirty: false, changed: 0 },
                    }
                    : previous)
                }
                setNotice(describe(result))
              }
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
            }, notice.tone === 'pending' ? SPINNER : notice.tone === 'success' ? CHECK_GLYPH : null,
              h('span', { className: 'gbs-noticeText' }, notice.text))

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
              status,
              h('span', { className: 'gbs-trigger', style: { cursor: 'default' }, title: snapshot.value.cwd },
                h('span', { className: 'gbs-glyph' }, GLYPH),
                h('span', { className: 'gbs-name' }, t('notRepo')))))
          }

          const branches = snapshot.value.branches
          const detached = current !== '' && !branches.includes(current) ? current : ''
          const dirty = snapshot.value.dirty
          const title = dirty ? `${t('title')} · ${t('dirty', { count: snapshot.value.changed })}` : t('title')
          const menuSide = props !== undefined && props.menuSide === 'top' ? 'top' : 'bottom'
          const needle = search.trim().toLowerCase()
          const visibleBranches = needle === '' ? branches : branches.filter(name => name.toLowerCase().includes(needle))

          const searchField = h('span', { className: 'gbs-search' },
            h('span', { className: 'gbs-searchField' },
              h('span', { className: 'gbs-searchGlyph' }, SEARCH_GLYPH),
              h('input', {
                ref: searchRef,
                className: 'gbs-searchInput',
                type: 'search',
                value: search,
                placeholder: t('search'),
                'aria-label': t('search'),
                autoComplete: 'off',
                spellCheck: false,
                onChange: (event) => {
                  setSearch(event.target.value)
                  // New results start at the top of the scrolling list.
                  const label = event.currentTarget.closest('[role="presentation"]')
                  if (label !== null && label.parentElement !== null) label.parentElement.scrollTop = 0
                },
                onKeyDown: (event) => {
                  // Let the IME own composition keys; selection must wait for the
                  // composed text, and Enter there confirms the candidate.
                  if (event.nativeEvent !== undefined && event.nativeEvent !== null
                    && (event.nativeEvent.isComposing === true || event.nativeEvent.keyCode === 229)) {
                    event.stopPropagation()
                    return
                  }
                  // The shared menu walks Home/End with the arrow keys; inside a
                  // text field those keys must keep moving the caret instead.
                  if (event.key === 'Home' || event.key === 'End' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                    event.stopPropagation()
                    return
                  }
                  if (event.key === 'Enter') {
                    // The branch menu can sit inside the composer form; keep the
                    // key from submitting the composer even when nothing matches.
                    event.preventDefault()
                    event.stopPropagation()
                    const target = visibleBranches[0]
                    if (target === undefined) return
                    if (target === current) {
                      // Enter on the checked-out branch is not a switch; say so
                      // instead of closing as if it had worked.
                      setNotice({ tone: 'muted', text: t('same', { branch: target }) })
                      return
                    }
                    setMenuOpen(false)
                    switchTo(target)
                  }
                },
              })))

          const items = []
          items.push({ type: 'label', id: '__search', text: searchField })
          if (detached !== '' && needle === '') {
            items.push({ id: '__detached', label: h('span', { className: 'gbs-option' },
              h('span', { className: 'gbs-optionNote' }, t('detached', { branch: detached }))), disabled: true })
          }
          if (branches.length === 0) {
            items.push({ id: '__empty', label: h('span', { className: 'gbs-option' },
              h('span', { className: 'gbs-optionNote' }, t('noBranches'))), disabled: true })
          }
          for (const name of visibleBranches) {
            items.push({
              id: name,
              label: h('span', { className: 'gbs-option' },
                h('span', { className: 'gbs-optionName' }, name),
                name === current ? h('span', { className: 'gbs-optionNote' }, t('current')) : null),
            })
          }
          if (needle !== '' && visibleBranches.length === 0) {
            items.push({ id: '__no-match', label: h('span', { className: 'gbs-option' },
              h('span', { className: 'gbs-optionNote' }, t('noMatch'))), disabled: true })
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
            h('span', { className: 'gbs-chevron' }, Chevron),
            dirty ? h('span', { key: 'dirty', className: 'gbs-dot', 'aria-hidden': true }) : null)

          /** Native fallback used only when the shared Menu primitive is unavailable. */
          const nativeTrigger = h('span', { className: 'gbs-trigger', title },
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
            h('span', { className: 'gbs-chevron' }, Chevron),
            dirty ? h('span', { key: 'dirty', className: 'gbs-dot', 'aria-hidden': true }) : null)

          const control = primitives !== null && typeof primitives.Menu === 'function'
            ? h(primitives.Menu, {
              open: menuOpen,
              items,
              selectedId: current === '' || !visibleBranches.includes(current) ? undefined : current,
              onSelect: (id) => {
                setMenuOpen(false)
                if (typeof id === 'string' && !id.startsWith('__')) switchTo(id)
              },
              onClose: () => setMenuOpen(false),
              side: menuSide,
              align: 'end',
              portal: true,
              listClassName: 'gbs-menu',
              anchor: trigger,
            })
            : nativeTrigger

          return h(React.Fragment, null, style, h('span', { className: 'gbs-root' },
            status,
            control))
        }

        /** Register the control into one slot key. */
        const register = (slot) => ctx.slots.inject(slot, () => ctx.slots.register({
          name: slot,
          id: 'git-branch-switcher',
          order: 2,
          locale: NS,
          label: () => (bound === null ? fallback('title') : bound('title')),
          inject: (sessionId) => ({ sessionId, menuSide: slot === DOCK_SLOT ? 'top' : 'bottom' }),
        }, GitBranchSwitcher))

        register(HERO_SLOT)
        register(DOCK_SLOT)
      },
    }
  },
})
