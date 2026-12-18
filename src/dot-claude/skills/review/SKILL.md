---
name: review
description: Review changed code for bugs and quality, then simplify. Takes one or more PR numbers or URLs (plus optional focus text), file paths, or no args for local changes. Also covers drafting PR comments and re-reviewing after the author responds.
---

Review workflow: get the diff, spawn a code-reviewer agent, then run /simplify on the changed files. Don't narrate each step; run the tools and report findings at the end.

## Get the diff

Parse `$ARGUMENTS` to determine the diff source:

- **Number or GitHub PR URL** (e.g., `123` or `https://github.com/<owner>/<repo>/pull/123`): GitHub PR. Do the PR setup below, and use `gh pr diff <arg>` for the diff.
- **jj revset** (prefixed with `rev`, e.g., `rev @-`, `rev trunk()..@`): Use `jj diff --git -r <revset>` for single revisions or `jj diff --git --from <from> --to <to>` for ranges.
- **File paths**: Local changes scoped to those files. Use `jj diff --from 'trunk()' --git -- <paths>`.
- **Natural language or empty**: Infer what to review from the conversation context. Identify which files were recently changed in this session and use `jj diff --git` scoped to those files. If no conversation context exists, fall back to all local changes via `jj diff --from 'trunk()' --git`.

Only PRs use a workspace. Every other case reviews the local working copy directly: no workspace, no fetch.

Several PRs in one call: sweep once (PR setup step 3), then do the rest of PR setup and Review for each, with its own workspace and its own reviewer agent (spawn them in parallel), then report each PR separately. Any other text in `$ARGUMENTS` (e.g. "double check the extraction patterns", "context is in <somewhere>", "this seems insane, why X") is focus: gather any context it points to, and pass it to the reviewer verbatim as the thing to dig into first.

## PR setup

Give the reviewer the exact PR revision as real files, without polluting `jj log`. **Never `gh pr checkout` or create a local bookmark**: a local (mutable) bookmark leaves the whole PR chain stuck as a visible head. Fetching as a remote-tracking bookmark keeps it immutable and hidden.

Each review gets its own workspace, `review-$NUM-$SID`, where `$SID` is the first 8 hex characters of this session's id (`mcp__ccd_session_mgmt__get_session` with `"self"`; strip the `local_` prefix). If that call fails or the id isn't `local_<hex>`, stop and say so. The suffix names the owning session, so the sweep can remove workspaces whose session is archived without touching anyone else's. Run commands from the main repo root, `$ROOT`: `jj workspace root` run in the main checkout. Not `jj workspace root --name default`, which fails in repos whose default workspace predates jj recording workspace paths.

1. **PR metadata**, in one call: `gh pr view <arg> --json number,url,headRefName,isCrossRepository,headRepository,author,reviews,comments`. This gives `$NUM` and `$URL`, plus everything the steps below need. If `<arg>` is a URL whose `owner/repo` differs from `gh repo view --json nameWithOwner`, stop and say so: the fetch below resolves the number against this checkout's repo.
2. **Bind the PR to this session** with `mcp__ccd_pr__bind_pr` and `$URL`, so the PR bar and auto-archive track it. If binding fails, say so in one line and continue.
3. **Sweep** stale review workspaces, once per `/review` call and before any fetch (the sweep can remove a `pr-N` remote). Call `mcp__ccd_session_mgmt__list_sessions` with `limit: 200` (unarchived only, the default; it omits this session). If it fails, returns 200 sessions, or any id isn't `local_<hex>`, skip the sweep rather than guess. Otherwise run `~/.claude/skills/review/review-sweep $SID <sid8 of each listed session>`, copying every id exactly: a dropped one gets that session's workspace removed. It removes review workspaces whose owner isn't listed, and the fork remotes only they used. Workspaces created or re-pointed in the last 10 minutes are kept.
4. Run these in parallel:
   - **Fetch** the head as an immutable remote-tracking bookmark:
     - Same-repo (`isCrossRepository: false`): `jj git fetch -b <headRefName>` → `<headRefName>@origin`
     - Fork: if `jj git remote list` lacks `pr-$NUM`, `jj git remote add pr-$NUM https://github.com/<headRepository.nameWithOwner>.git`; then `jj git fetch --remote pr-$NUM -b <headRefName>` → `<headRefName>@pr-$NUM`
   - **Existing comments**: `~/.claude/bin/pr-threads $URL` for inline threads. With `reviews` and `comments` from step 1, build a compact digest (who said what, where, and any reply) for the reviewer.
5. **Workspace** at `$ROOT/.workspaces/review-$NUM-$SID`. If `jj workspace list` already has it (a re-review), point it at the new head from inside it: `(cd <path> && jj new '<headRefName>@<remote>')`, running `jj workspace update-stale` first if jj says it's stale. Otherwise create it per the jj skill's Workspaces section, with `-r '<headRefName>@<remote>'`. Write the name, path and revision out literally, one `jj workspace add` per PR, never built in a shell loop: the Bash tool runs zsh, which doesn't word-split `$var`, so `set -- $p` puts the whole string in `$1` and the workspace name gets a space. If the add fails with "Destination path exists and is not an empty directory", an interrupted run left a stale dir: move it aside with `mv <path> "$(mktemp -d)/"` and add again.

Leave the workspace in place after the review; follow-up questions in this session may read it again. A later `/review` in any session sweeps it once this session is archived.

**Authorship:** compare `author.login` from step 1 with `gh config get user -h github.com` and tell the reviewer either "This is a self-review of your own code." or "This is a review of someone else's code."

## Review

Spawn a **my-code-reviewer** agent with the diff, authorship, the existing-comment digest, and any focus text from the args. For PRs, also pass the workspace's absolute path and instruct the agent: **that directory is the exact PR revision; read, grep, and glob only within it, never the main working tree.** That keeps findings anchored to head-revision line numbers you can drop straight onto the PR.

Report its findings as a numbered list (the user picks drafts by number), approach-level findings first. Mention it if the code deviates from the PR description.

## Simplify

Skip this for others' PRs (not our code to simplify). For local changes and self-authored PRs, run `/simplify` on the changed files.

For self-reviews, end the report with one line naming which of `/review`, `/ponytail:ponytail-review`, and `/meta:code-comment-cleanup` have run on the current diff in this session. Name the missing ones; don't run them unasked.

## Drafting and posting comments (others' PRs)

When asked to draft (load the pr-voice skill for tone):
- Draft what's worth the author's attention before merge. Use judgment on nits: one that genuinely helps is fine, pedantry and anything a linter would catch isn't. When unsure whether something clears the bar, leave it out and mention it to the user instead.
- Trust the author on facts in their domain: their data, translations, external systems, rollout plans. Don't draft questions asking them to confirm those.
- Never comment on the PR description (its accuracy, completeness, or wording). Comments are about the code.
- Keep the top-level body to a sentence or two; cut anything speculative. An approval with nothing worth saying gets no body.
- Propose a verdict: approve, comment, or request changes. Default to approve when nothing blocks merge.
- Show the exact text of every comment and the body as the last thing in the turn, then stop. Post only after the user replies; the permission prompt can appear before they've read text sent alongside it.

## Re-review after the author responds

When the user says the author responded or pushed (or asks for a re-review):
1. Find the commit we last reviewed, before anything re-points the workspace: if this session's workspace exists, it's that workspace's `@-` (`jj log -r 'review-$NUM-$SID@-' --no-graph -T commit_id`). Otherwise, from `reviews`, take `commit.oid` of the current user's latest review that has a body or a state of APPROVED or CHANGES_REQUESTED. (Thread replies also create reviews, at whatever head existed at reply time, so the latest review alone can skip commits.) If neither gives a commit, review the full diff.
2. Redo PR setup steps 1, 4, and 5 (skip the sweep); step 5 re-points the existing workspace. Diff from the last-reviewed commit: `jj diff --git --from <oid> --to '<headRefName>@<remote>'`. If the oid isn't in the repo, review the full diff and say so. After a force-push, that diff also includes rebase noise; say so if it does.
3. Report per earlier comment: addressed in code, answered with a reply we can accept, pushed back on, or still open. Then review the new commits as usual. Don't re-raise points the author answered reasonably.
