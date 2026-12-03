# Git branch switcher

Adds a branch control to the composer: right-aligned in the New Session row while the conversation is still empty, and in the composer status row once the conversation is docked. It always acts on the current Session's working directory and opens the shared dropdown menu, so it keeps the same skin as the workspace and preset controls.

## Behaviour

- The menu lists the repository's **local** branches and marks the checked-out one as current.
- A pinned search field filters those branches by name as you type; `Enter` switches to the first match, and the query clears when the menu closes.
- There are no local branches **and no repository** states: outside a Git repository the control says `非 Git 仓库` (`Not a Git repository`); inside one with no local branch it says `No local branch`.
- Picking a different branch:
  1. If the working tree has uncommitted changes, every change (including untracked files) is stashed as `git stash push --include-untracked -m "<branch>-<YYYYMMDD-HH:mm>"`.
  2. If the stash succeeds, the branch is checked out with `git checkout <branch>`.
  3. The control refreshes and the outcome appears beside it for 6 seconds.
- If stashing fails, nothing is switched. If the checkout fails after a stash, the message names the stash so the change is recoverable.

## Git operations

The plugin runs exactly two state-changing Git commands — the stash above and `git checkout <branch>` — plus four read-only queries that render the control and decide whether a stash is due:

| Command | Purpose |
|---|---|
| `git rev-parse --is-inside-work-tree` | is the Session directory a repository |
| `git rev-parse --abbrev-ref HEAD` | current branch |
| `git for-each-ref --format=%(refname:short) refs/heads` | local branch list |
| `git status --porcelain=v1 -z` | is the tree dirty, and how many entries |

No fetch, pull, push, merge, rebase, reset, commit, clean, tag or remote operation is performed. Nothing is unstaged or discarded: uncommitted work only moves into the stash, and the stash entry stays until you drop it yourself.

## Disable

Turn the bundle off in **Plugins**; the control disappears and the Host stops serving its `/dsh-git-branch` route.
