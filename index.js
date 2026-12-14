/**
 * Host half of the Git branch switcher.
 *
 * The plugin performs exactly two state-changing Git operations:
 *   `git stash push --include-untracked -m <name>`
 *   `git checkout <branch>`
 * Everything else it runs is a read-only query needed to draw the dropdown and
 * to decide whether a stash is due: `rev-parse`, `for-each-ref`, `status`.
 *
 * The browser half talks to this half over one authenticated JSON route
 * (`/dsh-git-branch/<endpoint>`), registered on the Host web carrier.
 */

/** Prefix of the JSON route served to this bundle's page half. */
const CHANNEL = '/dsh-git-branch'
/** Largest request body accepted on that route. */
const MAX_BODY_BYTES = 1024 * 1024
/** Collected stdout/stderr budget per query; Git messages are far smaller. */
const MAX_BYTES = 64 * 1024
/** Termination grace after a cancelled query. */
const GRACE_MS = 2000
/** Accepted endpoint segments. */
const ENDPOINT_NAME = /^[a-z][a-z-]*$/

/**
 * Read one collected stream as text.
 * @param reader - collected reader, or undefined when the stream was not collected.
 * @returns the retained output.
 */
function readOutput(reader) {
  return reader === undefined ? '' : reader.readFrom(0).text
}

/**
 * Describe an unknown thrown value.
 * @param error - rejected or thrown value.
 * @returns its message.
 */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Compose the stash message: current branch, a dash, then local date and time.
 * @param branch - branch checked out before the stash.
 * @param now - local clock reading.
 * @returns the stash message.
 */
function stashName(branch, now) {
  const pad = value => String(value).padStart(2, '0')
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  return `${branch}-${date}-${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/**
 * Count entries in NUL-separated `status --porcelain=v1 -z` output.
 * @param output - collected status output.
 * @returns number of changed entries.
 */
function countEntries(output) {
  return output.split('\u0000').filter(part => part !== '').length
}

/**
 * Read a request body as UTF-8 text within the size budget.
 * @param req - incoming request.
 * @returns the body text.
 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('request body is too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

/**
 * Host plugin body: serve the branch route whenever the web carrier exists.
 * @param ctx - plugin context.
 */
export function apply(ctx) {
  ctx.inject(['webServer', 'subprocess'], (child) => {
    /**
     * Run one Git command in `cwd` and collect its bounded output.
     * @param cwd - repository directory.
     * @param argv - arguments after `git`.
     * @param signal - caller cancellation.
     * @returns exit code and collected streams.
     */
    async function git(cwd, argv, signal) {
      let handle
      try {
        handle = child.subprocess.spawn({
          argv: ['git', ...argv],
          cwd,
          stdio: {
            stdin: 'ignore',
            stdout: { maxBytes: MAX_BYTES },
            stderr: { maxBytes: MAX_BYTES },
          },
          graceMs: GRACE_MS,
          signal,
        })
      } catch (error) {
        throw new Error(`git is unavailable: ${messageOf(error)}`)
      }
      let outcome
      try {
        outcome = await handle.done
      } catch (error) {
        throw new Error(`git ${argv[0]} did not finish: ${messageOf(error)}`)
      }
      return {
        code: outcome.exitCode ?? -1,
        stdout: readOutput(handle.collected.stdout),
        stderr: readOutput(handle.collected.stderr),
      }
    }

    /**
     * Resolve the directory the Session is working in.
     * @param sessionId - Session named by the page.
     * @param signal - caller cancellation.
     * @returns absolute working directory.
     */
    async function resolveCwd(sessionId, signal) {
      if (typeof sessionId !== 'string' || sessionId === '') throw new Error('missing session id')
      const agents = child.get('agents')
      const workingDirectory = child.get('workingDirectory')
      const agent = agents === undefined ? undefined : agents.get(sessionId)
      if (agent !== undefined && workingDirectory !== undefined) return workingDirectory.get(agent.session)
      const persistence = child.get('sessionPersistence')
      const snapshot = persistence === undefined
        ? undefined
        : await persistence.stat(sessionId, { signal })
      const cwd = snapshot?.header?.cwd
      if (typeof cwd !== 'string' || cwd === '') throw new Error('the Session has no stored working directory')
      return cwd
    }

    /** Read the repository state the dropdown renders. */
    async function readState(payload, signal) {
      const cwd = await resolveCwd(payload?.sessionId, signal)
      const inside = await git(cwd, ['rev-parse', '--is-inside-work-tree'], signal)
      if (inside.code !== 0 || inside.stdout.trim() !== 'true') {
        return { isRepo: false, cwd }
      }
      // The three read-only queries are independent; overlapping their Git
      // process startup is much faster than running them one after another.
      const [head, refs, status] = await Promise.all([
        git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'], signal),
        git(cwd, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'], signal),
        git(cwd, ['status', '--porcelain=v1', '-z'], signal),
      ])
      const current = head.code === 0 ? head.stdout.trim() : ''
      const branches = refs.code === 0
        ? refs.stdout.split('\n').map(line => line.trim()).filter(line => line !== '')
        : []
      const changed = status.code === 0 ? countEntries(status.stdout) : 0
      return { isRepo: true, cwd, current, branches, dirty: changed > 0, changed }
    }

    /** Stash the working tree when needed, then check out one listed local branch. */
    async function switchBranch(payload, signal) {
      const cwd = await resolveCwd(payload?.sessionId, signal)
      const target = typeof payload?.branch === 'string' ? payload.branch : ''
      // Git ref names may contain Unicode and punctuation; the list below is
      // the authoritative check. Only an empty name, a NUL, or a leading dash
      // (which checkout would read as an option) is rejected up front.
      if (target === '' || target.startsWith('-') || target.includes('\u0000')) {
        return { status: 'invalid', from: '', to: target, stashName: null, detail: '' }
      }
      const [refs, head, status] = await Promise.all([
        git(cwd, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'], signal),
        git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'], signal),
        git(cwd, ['status', '--porcelain=v1', '-z'], signal),
      ])
      if (refs.code !== 0) {
        return { status: 'invalid', from: '', to: target, stashName: null, detail: refs.stderr.trim() }
      }
      const branches = refs.stdout.split('\n').map(line => line.trim()).filter(line => line !== '')
      if (!branches.includes(target)) {
        return { status: 'invalid', from: '', to: target, stashName: null, detail: '' }
      }
      const from = head.code === 0 ? head.stdout.trim() : ''
      if (from === target) {
        return { status: 'same', from, to: target, stashName: null, detail: '' }
      }
      const changed = status.code === 0 ? countEntries(status.stdout) : 0
      let name = null
      if (changed > 0) {
        const pending = stashName(from === '' ? 'HEAD' : from, new Date())
        const stash = await git(cwd, ['stash', 'push', '--include-untracked', '-m', pending], signal)
        if (stash.code !== 0) {
          return {
            status: 'stash-failed',
            from,
            to: target,
            stashName: null,
            changed,
            detail: (stash.stderr || stash.stdout).trim(),
          }
        }
        name = pending
      }
      const checkout = await git(cwd, ['checkout', target], signal)
      if (checkout.code !== 0) {
        return {
          status: 'failed',
          from,
          to: target,
          stashName: name,
          changed,
          detail: (checkout.stderr || checkout.stdout).trim(),
        }
      }
      return { status: 'switched', from, to: target, stashName: name, changed }
    }

    /** Dispatch one endpoint of this bundle's route. */
    async function dispatch(endpoint, payload, signal) {
      if (endpoint === 'state') return readState(payload, signal)
      if (endpoint === 'switch') return switchBranch(payload, signal)
      throw new Error(`unknown endpoint ${JSON.stringify(endpoint)}`)
    }

    /** Endpoint segment of one request path, or undefined when it is not ours. */
    function endpointOf(rawUrl) {
      let pathname
      try {
        pathname = new URL(rawUrl ?? '', 'http://localhost').pathname
      } catch {
        return undefined
      }
      if (!pathname.startsWith(`${CHANNEL}/`)) return undefined
      const segment = pathname.slice(CHANNEL.length + 1)
      return ENDPOINT_NAME.test(segment) ? segment : undefined
    }

    /**
     * Answer one request: decode, dispatch, reply.
     *
     * The route declares `auth: 'required'`, so the Host WebServer admits the
     * request (source fence and Cookie check) before calling this handler and
     * passes the admitted Peer. Calling `connection.admit` again here failed
     * on DSH 0.3.0-rc.1: `admit` reads the caller-scoped
     * `connection.authentication` service, which a plugin context that did not
     * inject it may not read.
     *
     * @param req - incoming request.
     * @param res - response owned to completion.
     * @param peer - the Peer the WebServer admitted for this request.
     */
    async function handle(req, res, peer) {
      if (peer === undefined) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('forbidden')
        return
      }
      const endpoint = endpointOf(req.url)
      if (req.method !== 'POST' || endpoint === undefined) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('not found')
        return
      }
      let payload
      try {
        payload = JSON.parse(await readBody(req))
      } catch {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('invalid body')
        return
      }
      const controller = new AbortController()
      const onClose = () => {
        controller.abort()
      }
      res.on('close', onClose)
      let body
      try {
        body = { ok: true, value: await dispatch(endpoint, payload, controller.signal) }
      } catch (error) {
        body = { ok: false, error: { message: messageOf(error) } }
      } finally {
        res.off('close', onClose)
      }
      if (res.writableEnded || res.destroyed) return
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(body))
    }

    const route = { kind: 'prefix', path: CHANNEL, auth: 'required', handler: handle }
    child.effect(() => child.webServer.register(route), 'git-branch-switcher: branch route')
  })
}
