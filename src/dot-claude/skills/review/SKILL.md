---
name: review
description: Review changed code for bugs and quality, then simplify. Takes a PR number or URL, file paths, or no args for local changes.
---

Review workflow: get the diff, spawn a code-reviewer agent, then run /simplify on the changed files. Don't narrate each step — just run the tools silently and report findings at the end.

## Step 1: Get the diff

Parse `$ARGUMENTS` to determine the diff source:

- **Number or GitHub PR URL** (e.g., `123` or `https://github.com/<owner>/<repo>/pull/123`): GitHub PR. `gh` accepts either form directly. Resolve the number and URL once with `gh pr view <arg> --json number,url` (used below as `$NUM` and `$URL`), then set up the PR's workspace (see "Step 1a") and use `gh pr diff <arg>` for the diff.
- **jj revset** (prefixed with `rev`, e.g., `rev @-`, `rev trunk()..@`): Use `jj diff --git -r <revset>` for single revisions or `jj diff --git --from <from> --to <to>` for ranges.
- **File paths**: Local changes scoped to those files. Use `jj diff --from 'trunk()' --git -- <paths>`.
- **Natural language or empty**: Infer what to review from the conversation context. Identify which files were recently changed in this session and use `jj diff --git` scoped to those files. If no conversation context exists, fall back to all local changes via `jj diff --from 'trunk()' --git`.

Only PRs (number or URL) use the workspace. Every other case reviews the local working copy directly — no workspace, no fetch.

## Step 1a: PR workspace setup (PR arg only)

Give the reviewer the exact PR revision as real files, without polluting `jj log`. **Never `gh pr checkout` or create a local bookmark**: a local (mutable) bookmark leaves the whole PR chain stuck as a visible head. Fetching as a remote-tracking bookmark keeps it immutable and hidden.

Each PR gets its own workspace, `review-$NUM`, so parallel reviews in different sessions don't fight over one tree. A workspace lives as long as some unarchived session is bound to its PR; the sweep in step 2 removes the rest. Run all `jj` commands below from the main repo root (`$ROOT`, from `jj workspace root` in the session's cwd), not from inside another workspace.

1. **Bind the PR to this session** before anything else: call `mcp__ccd_pr__bind_pr` with `$URL` (load it with ToolSearch `select:mcp__ccd_pr__bind_pr` if needed). The sweep and the app's auto-archive both rely on the session knowing its PR, and the PR bar alone misses review PRs. If binding fails (e.g. the PR's repo isn't this checkout's origin), say so in one line and continue; that workspace will need `/review-cleanup` later.
2. **Sweep stale review workspaces.** Call `mcp__ccd_session_mgmt__list_sessions` with `limit: 200` (unarchived only, the default) and collect every `prNumber`. For each `review-<N>` in `jj workspace list` where `<N>` is not `$NUM` and not in that set, remove it:
   - `jj workspace forget review-<N>`
   - `mv "$ROOT/.workspaces/review-<N>" "$(mktemp -d)/"` (never forget without moving the dir aside; `rm -rf` is denied)
   - `jj git remote remove pr-<N>` if that remote exists.
   If the session list call fails, skip the sweep rather than guess.
   A legacy shared `review` workspace (no number) belongs to no PR: remove it the same way.
3. Metadata: `gh pr view $NUM --json headRefName,isCrossRepository,headRepositoryOwner`
4. Fetch the head as an immutable remote-tracking bookmark:
   - Same-repo (`isCrossRepository: false`): `jj git fetch -b <headRefName>` → `<headRefName>@origin`
   - Fork (`isCrossRepository: true`): add a throwaway remote if `jj git remote list` doesn't already have `pr-$NUM`, then fetch:
     - `jj git remote add pr-$NUM https://github.com/<headRepositoryOwner>/<repo>.git`
     - `jj git fetch --remote pr-$NUM -b <headRefName>` → `<headRefName>@pr-$NUM`
5. Ensure the `review-$NUM` workspace exists:
   - Ignore it locally without touching the team's tracked `.gitignore`: if `.workspaces/` isn't in `.git/info/exclude`, append it. (jj honors `.git/info/exclude`.)
   - If `jj workspace list` already has `review-$NUM` (a re-review, or another session on the same PR), skip to step 6 and re-point it.
   - Otherwise: `mkdir -p "$ROOT/.workspaces"` (jj won't create the parent), then `jj workspace add "$ROOT/.workspaces/review-$NUM"`.
   - If the add fails with "Destination path exists and is not an empty directory", an interrupted run left a stale dir. Move it aside and retry: `mv "$ROOT/.workspaces/review-$NUM" "$(mktemp -d)/"`, then add again.
6. Point the workspace at the PR head; this auto-abandons its previous (empty) working-copy commit. jj selects the workspace from the cwd, so run this inside it:
   - `(cd "$ROOT/.workspaces/review-$NUM" && jj new '<headRefName>@<remote>')`
   - If jj reports the workspace is stale, run `jj workspace update-stale` from inside it first.
7. The PR tree now lives at `$ROOT/.workspaces/review-$NUM`. Note that absolute path; it's what you hand the reviewer in Step 3.

Leave the workspace in place after the review; follow-up questions in this session may read it again. It's removed by a later `/review`'s sweep once this session is archived.

## Step 2: Detect authorship (PR reviews only)

For PR reviews, run `gh pr view $NUM --json author --jq .author.login` and compare against the current user (`gh config get user -h github.com`; avoids the `gh api` approval prompt). Pass this context to the agent:
- Same user → "This is a self-review of your own code."
- Different user → "This is a review of someone else's code."

## Step 3: Review

Spawn a **my-code-reviewer** agent with the diff and authorship context. Let it produce its full report.

For PR reviews, also pass the absolute path to `.workspaces/review-$NUM` and instruct the agent: **that directory is the exact PR revision — read, grep, and glob only within it, never the main working tree.** This is what keeps findings anchored to real head-revision line numbers you can drop straight onto the PR.

## Step 4: Simplify

Skip this step for non-self-authored GitHub PRs (not our code to simplify).

For local changes and self-authored PRs, determine which files were changed from the diff or args, then run `/simplify` on those files.
