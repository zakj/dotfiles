---
name: review
description: Review changed code for bugs and quality, then simplify. Takes one or more PR numbers or URLs (plus optional focus text), file paths, or no args for local changes. Also covers drafting PR comments and re-reviewing after the author responds.
---

Review workflow: get the diff, spawn a code-reviewer agent, then run /simplify on the changed files. Don't narrate each step — just run the tools silently and report findings at the end.

## Step 1: Get the diff

Parse `$ARGUMENTS` to determine the diff source:

- **Number or GitHub PR URL** (e.g., `123` or `https://github.com/<owner>/<repo>/pull/123`): GitHub PR. `gh` accepts either form directly. Resolve the number and URL once with `gh pr view <arg> --json number,url` (used below as `$NUM` and `$URL`), then set up the PR's workspace (see "Step 1a") and use `gh pr diff <arg>` for the diff.
- **jj revset** (prefixed with `rev`, e.g., `rev @-`, `rev trunk()..@`): Use `jj diff --git -r <revset>` for single revisions or `jj diff --git --from <from> --to <to>` for ranges.
- **File paths**: Local changes scoped to those files. Use `jj diff --from 'trunk()' --git -- <paths>`.
- **Natural language or empty**: Infer what to review from the conversation context. Identify which files were recently changed in this session and use `jj diff --git` scoped to those files. If no conversation context exists, fall back to all local changes via `jj diff --from 'trunk()' --git`.

Only PRs (number or URL) use the workspace. Every other case reviews the local working copy directly — no workspace, no fetch.

Several PRs in one call: run Steps 1a-3 for each, with its own workspace and its own reviewer agent (spawn them in parallel), then report each PR separately. Any other text in `$ARGUMENTS` (e.g. "double check the extraction patterns", "context is in <somewhere>", "this seems insane, why X") is focus: gather any context it points to, and pass it to the reviewer verbatim as the thing to dig into first.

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

## Step 2a: Existing review comments (PR reviews only)

Gather what reviewers have already said, so we don't re-flag it:
- Reviews and top-level comments: `gh pr view $NUM --json reviews,comments`
- Inline threads: `gh api --paginate repos/{owner}/{repo}/pulls/$NUM/comments` (path, line, body, author, `in_reply_to_id`)

Pass a compact digest (who said what, where, and any reply) to the reviewer.

## Step 3: Review

Spawn a **my-code-reviewer** agent with the diff, authorship context, existing comments, and any focus text from the args. Let it produce its full report.

For PR reviews, also pass the absolute path to `.workspaces/review-$NUM` and instruct the agent: **that directory is the exact PR revision — read, grep, and glob only within it, never the main working tree.** This is what keeps findings anchored to real head-revision line numbers you can drop straight onto the PR.

Report findings as a numbered list (the user picks drafts by number), approach-level findings first. Mark any finding that extends an existing thread. Mention it if the code deviates from the PR description, but don't propose a comment about the description itself.

## Step 4: Simplify

Skip this step for non-self-authored GitHub PRs (not our code to simplify).

For local changes and self-authored PRs, determine which files were changed from the diff or args, then run `/simplify` on those files.

For self-reviews, end the report with one line naming which of these have run on the current diff in this session: `/review`, `/ponytail:ponytail-review`, `/meta:code-comment-cleanup`. Name the missing ones; don't run them unasked.

## Drafting and posting comments (others' PRs)

When asked to draft:
- Draft only what's worth changing before merge. No nits, no style preferences, nothing the linter would catch. When unsure whether something clears the bar, leave it out and mention it to the user instead.
- Trust the author on facts in their domain: their data, translations, external systems, rollout plans. Don't draft questions asking them to confirm those.
- Never comment on the PR description (its accuracy, completeness, or wording). Comments are about the code.
- Keep the top-level body to a sentence or two; cut anything speculative. An approval with nothing worth saying gets no body.
- Propose a verdict: approve, comment, or request changes. Default to approve when nothing blocks merge.
- Show the exact text of every comment and the body in chat before running the command that posts them. Its permission prompt is where the user approves, so the text must already be on screen.

## Re-review after the author responds

When the user says the author responded or pushed (or asks for a re-review):
1. Re-fetch and re-point the workspace (Step 1a, steps 4 and 6).
2. Find our last review's commit: `gh pr view $NUM --json reviews` and take `commit.oid` from the latest review by the current user. Diff only what changed since: `jj diff --git --from <oid> --to '<headRefName>@<remote>'`. If the oid isn't in the repo (e.g. the author force-pushed before we ever fetched it), review the full diff and say so.
3. Re-read the inline threads (Step 2a) for replies to ours.
4. Report per earlier comment: addressed in code, answered with a reply we can accept, pushed back on, or still open. Then review the new commits as usual. Don't re-raise points the author answered reasonably.
