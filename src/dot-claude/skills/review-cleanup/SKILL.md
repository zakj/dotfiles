---
name: review-cleanup
description: Remove all PR review workspaces (.workspaces/review-*) regardless of session state. Rarely needed; /review sweeps workspaces whose sessions are archived. Use for a full reset or a workspace whose PR couldn't be bound to a session.
disable-model-invocation: true
---

Tear down every PR review workspace created by the `review` skill. Idempotent.

Normally you don't need this: each `/review` sweeps `review-<N>` workspaces whose PR no unarchived session is bound to. Run this for a full reset, or for a workspace the sweep can't see (its PR failed to bind).

**Cross-session caution:** this removes workspaces other sessions may be reading. Before proceeding, call `mcp__ccd_session_mgmt__list_sessions` and list any unarchived session bound to a PR with a workspace here; confirm with the user before removing those.

Forget and move-aside are a package: `jj workspace forget` clears `jj log`, but the on-disk dir remains, and a later `jj workspace add` refuses a non-empty existing path. Never forget without also moving the dir aside. Run from the main repo root (`$ROOT`).

1. Collect every workspace in `jj workspace list` named `review` or `review-<N>`. If none, report there's nothing to clean up and stop.
2. For each: `jj workspace forget <name>`, then `mv "$ROOT/.workspaces/<name>" "$(mktemp -d)/"`. (Don't use `rm -rf`; it's denied by the permission policy. `mv` to a temp dir has the same effect for the repo; the OS reaps the temp copy.)
3. Remove throwaway fork remotes: for each remote named `pr-*` in `jj git remote list`, run `jj git remote remove <name>`.
4. Report what was removed.

Leave the `<branch>@origin` / `<branch>@pr-N` remote-tracking bookmarks alone; they're immutable and never show in the default `jj log`, so they cost nothing.
