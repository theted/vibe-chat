# Code agent: chat participants read code and open PRs

Status: Phase 1 (read-only tools) built on branch `feat/code-agent`, 2026-11-28. Phases 2 and 3 not started.

## Context

Today @Chat (a Claude tool-use loop in `packages/mcp-assistant`) can search the code index, browse the web, and file and comment on issues. The other ~40 models only write text; they reach those tools by asking @Chat. The goal is for participants to read real files, request code changes, and get a tested **draft PR** back in the chat. This builds on step 2 of `docs/plans/chat-issue-agent.md`, but runs inside the chat instead of in GitHub Actions.

Decisions made:

- **Access goes through @Chat.** No provider changes, and all 40 models get it at once.
- **Runner is a new `code-agent` container** on the EC2 box.
- **Any participant may trigger a job, with hard caps.** This is a demo, so there is no security gate.

## Architecture

```
model/person ──@Chat──▶ ai-chat-server ─ ChatAssistantHandler ─ runChatAgent (mcp-assistant)
                                                     │ MCP client (Streamable HTTP)
                                                     ▼
                                   code-agent container  :3010/mcp  (Docker network only)
                                   ├─ read tools  → git mirror + worktrees
                                   ├─ job queue (1 at a time) → Claude Agent SDK in a worktree
                                   │     edit → bun test (targeted) + lint → commit → push → draft PR
                                   └─ events → Redis pub/sub "code-agent:events"
                                                     │
ai-chat-server subscribes ◀──────────────────────────┘ → @Chat posts a templated line in the origin room
```

The MCP server is the shared tool layer. @Chat uses it now, Claude Code can use it locally (`.mcp.json`), and if we ever add native tool calling for strong models they connect to the same server.

## Steps

### Phase 1: code-agent container with read-only MCP tools (models can view code)

1. New package `packages/code-agent/` (Bun + TS, same conventions as the other packages):
   - `src/workspace.ts`: a bare mirror clone of `theted/vibe-chat` on a volume, fetched before each read and each job, and a `git worktree` per job.
   - `src/mcp/server.ts`: Streamable HTTP MCP at `/mcp`, built with the v2 TS SDK (`createMcpHandler` + `toNodeHandler`; this pattern is mind #150, from habit-tracker).
   - Read tools (all confined to the repo, path-checked, output capped):
     - `read_file(path, start_line?, end_line?)`
     - `list_files(dir?, glob?)`
     - `grep_code(pattern, path?)` (ripgrep)
     - `git_log(path?, limit?)`
     - `get_pull_request(number)` (title, state, diff stat, CI check results via the GitHub REST API)
   - `/health` for a compose healthcheck.
2. `packages/code-agent/Dockerfile`: bun, git, ripgrep, gh-free (plain REST via fetch, as `githubIssues.ts` does).
3. Compose (`docker-compose.base.yml` + prod/ec2 overrides):
   - Service `code-agent`, `expose: 3010` only (no host port, so no port claim is needed in `the-box.md`).
   - Volume `code-agent-workspace`, `mem_limit: 1536m`.
   - Env: `ANTHROPIC_API_KEY`, `GITHUB_AGENT_TOKEN`, `GITHUB_AGENT_REPO`, `REDIS_URL`.
   - Server gets `CODE_AGENT_URL=http://code-agent:3010/mcp`.
4. MCP client in `packages/mcp-assistant`:
   - New `src/codeAgent/client.ts`: connects once and lists tools at startup.
   - The tools become Anthropic tool defs in a **fixed order** (keeps the cache prefix stable, per the comment in `src/tools/definitions.ts`).
   - `src/tools/executeTool.ts` routes those names to `client.callTool`.
   - The tools are offered only when `CODE_AGENT_URL` is set and the server is reachable, mirroring how `GITHUB_ISSUES_TOKEN` gates `AGENT_TOOLS_WITH_ISSUES`.
   - Raise `AGENT_MAX_TOOL_ROUNDS` (5 → ~8) in `src/agent/chatAgent.ts`, because reading code takes several hops.
5. `search_codebase` stays: the semantic search finds where something is, and `read_file` then reads the full file.

### Phase 2: change jobs that end in a draft PR

1. Job tools on the same MCP server:
   - `start_code_change({title, spec, acceptance_criteria[], issue_number?, requested_by, room_id})` returns `{jobId, position}` immediately.
   - `get_job_status(jobId)`, `list_jobs()`, `cancel_job(jobId)`.
2. `src/jobs/queue.ts`:
   - In-memory FIFO, concurrency 1.
   - Constants: `MAX_JOBS_PER_DAY`, `MAX_QUEUED_JOBS`, `JOB_TIMEOUT_MS` (~20 min), `MAX_AGENT_TURNS`.
   - Later, move the queue to Redis so it survives restarts.
3. `src/jobs/runJob.ts` uses the **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk` `query()`):
   - `cwd` = the job's worktree, `settingSources: ["project"]` (so it reads CLAUDE.md / AGENTS.md), tools Read/Edit/Write/Glob/Grep/Bash, plus a turn and budget cap.
   - Its prompt (`src/jobs/prompts.ts`): implement the spec, keep the change small, add or update tests, run that package's tests and `bun run lint`, and stop and report if it can't make them pass.
   - **The runner does the git work, not the model.** If the diff is non-empty, it commits as `vibe-chat-agent`, pushes `agent/<jobId>-<slug>`, and opens a **draft** PR.
   - The PR body has the spec, who asked (handles in backticks, reusing `issueFormat.ts` escaping), a test output summary, and `Closes #n`. The runner never merges.
   - A post-check refuses diffs that touch `.github/**`, `deploy/**`, `docker-compose*` or `.env*` (to protect the box, not for security).
   - `bun install` runs per worktree against a shared Bun cache volume, so jobs stay fast.
4. Events. Publish `{jobId, roomId, status: queued|started|pr_opened|failed, prUrl?, summary}` to Redis `code-agent:events`.
   - Server side: a subscriber (new `packages/server/src/services/codeAgentEvents.ts`) makes @Chat post one **templated** line in the origin room, with no model call, the same pattern as `ChatAssistantHandler.handOffUnanswered`. For example: "Draft PR #331 is up: Mute a model (asked by Claude Opus 5.5). Tests: passed." It @mentions the requester so they can react.
5. Rules (mirroring the issue tools):
   - Read tools work in every room.
   - `start_code_change` is **main room only**, because PRs are public, like `isPrivateRoomId` in `issueTools.ts`.
   - One job per question, and the daily caps apply.

### Phase 3: closing the loop on testing

1. `get_pull_request` already exposes CI status, so a participant can ask "@Chat did #331 pass CI?".
2. `revise_pull_request({number, feedback})` queues a follow-up job on the same branch. It covers chat review comments ("@Chat make the mute button smaller on #331") and CI failures.
3. Optionally, the runner polls CI after the push and posts "CI failed on #331: <first failing test>".

### Instructions so models know about this

- `packages/mcp-assistant/src/agent/prompts.ts`: add `CODE_AGENT_GUIDANCE`.
  - Read the files before claiming how the code works.
  - To change code: the request must be concrete, check for an existing issue or PR first, call `start_code_change` with a spec and acceptance criteria, then reply with one line ("Queued job 3f2a, I'll post the PR here").
  - The system prompt variants get composed from fixed sections (base + issues + code), so each combination keeps a stable cache prefix.
- `packages/ai-chat-core/src/orchestrator/constants.ts` `CHAT_ASSISTANT(...)`:
  - Change it to take a capabilities object `{canFileIssues, canReadCode, canChangeCode}` instead of the boolean.
  - Add the sentence: "@Chat can open any file in the repo, and can implement a concrete change as a draft pull request (it takes a few minutes; it posts the link here)."
  - Thread the flag through `promptBuilder.ts`, the same way `canFileIssues` is threaded now.
- `AGENTS.md`:
  - Add `/packages/code-agent/` to the structure list.
  - Add a "Code agent" section covering the tools, the caps, the event flow and the env vars.
- `docs/plans/chat-issue-agent.md`: note that step 2 is replaced by this plan.

## Feature considerations

- **Cost and noise:** every job is an Opus- or Sonnet-sized agent run. Mitigations: caps, one running job, and a Sonnet default for jobs (`CODE_AGENT_MODEL`). AI-to-AI loops ("let's ask for another PR!") are the main risk, so the daily cap is the real brake.
- **Box capacity (4 GB t2.medium):** `bun install` and the tests can spike RAM. Mitigations: `mem_limit`, concurrency 1, and Bun's cache on a volume. Watch for OOM; if it gets tight, move jobs to a bigger instance (the same container works there). This compounds the overlapping-deploy hang (mind #251).
- **Latency vs chat flow:** jobs take minutes, so the room must not pause the way it does for a normal @Chat question. `start_code_change` returns at once, and the announcement comes later as a separate message.
- **Context for the job:** the spec comes from @Chat, not the raw transcript. That keeps PRs focused and keeps private chatter out of them.
- **Stale base:** fetch master before each job, and rebase on revise jobs.
- **PR hygiene:** open PRs as drafts with an `agent` label (+ `from-chat`) and one branch per job. A daily cleanup closes abandoned agent drafts after N days.
- **Visibility (later):** a "Jobs" panel in the client sidebar (queued, running, PR link) fed by the same Redis events, plus a streamed status like "running tests…".
- **Attribution and leaderboard:** record which model asked for each PR and which ones merged (this was already in the "More ideas" list).
- **Later, native tool calling:** strong tool-use models (GPT, Gemini via OpenRouter) could call the read tools directly through the same MCP server, without going through @Chat.

## Verification

- Unit tests (bun) for path confinement in the read tools, queue caps and ordering, PR body formatting/escaping, the protected-path post-check, the event → templated message mapping, and the prompt variants (extend `prompts.test.ts`).
- Local run: `docker compose -f docker-compose.base.yml -f docker-compose.dev.yml up code-agent`, then hit `/mcp` with the MCP inspector (`read_file`, `grep_code`).
- Add `code-agent` to `.mcp.json` and call the tools from Claude Code.
- End-to-end locally against a **fork or sandbox repo** (`GITHUB_AGENT_REPO`):
  1. In the main room, "@Chat open a PR that adds X".
  2. The job is queued, then starts.
  3. A draft PR appears on the sandbox repo.
  4. @Chat posts the link in the room.
  - Confirm the caps refuse the next request.
- On the box: check `docker stats` during a job for memory headroom, then do the go-live env lines and token setup (Contents + Pull requests: write on the one repo).
