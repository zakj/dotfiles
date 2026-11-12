---
name: review-cleanup
description: Remove all PR review workspaces (.workspaces/review*) regardless of session state. Rarely needed; /review sweeps workspaces whose sessions are archived. Use for a full reset.
disable-model-invocation: true
---

Tear down every PR review workspace created by the `review` skill, and the `pr-*` fork remotes. Idempotent.

Normally you don't need this: each `/review` sweeps workspaces whose owning session is archived.

**Cross-session caution:** this removes workspaces other sessions may be reading. `jj workspace list` shows them as `review-<pr>-<sid8>`; the suffix is the first 8 hex characters of the owner's session id. Call `mcp__ccd_session_mgmt__list_sessions`, and if any listed session owns one, confirm with the user before proceeding.

Then run `~/.claude/skills/review/review-sweep --all` from the repo and report what it removed.

Remote-tracking bookmarks under `@origin` stay; they're immutable and never show in the default `jj log`.
