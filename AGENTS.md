# Vibe Chat – Contributor Guidance

Welcome! This document gives automated agents and humans a quick reference for how the repository is organized and how to make consistent changes. Treat the notes below as the default rules for every file in this project.

## Repository structure

This is a monorepo with multiple packages under `/packages/`:

### Core packages

- `/packages/ai-configs/` – Shared AI participant configurations and emoji/mention mappings.
- `/packages/ai-chat-core/` – Reusable AI service wrappers, configuration helpers, and orchestration utilities. The `@ai-chat/core` package is consumed by all other packages.
- `/packages/mcp-assistant/` – The @Chat agent: a Claude tool-use loop with Chroma code search, web search and a browse tool. The code index rebuilds itself when files change (`bun run chat:index` to build it by hand). The same index is an MCP server for Claude Code (`vibe-chat` in `.mcp.json`, tool `search_codebase`): use it to find where a concept lives before grepping.
- `/packages/code-agent/` – MCP server (Streamable HTTP, own Docker service `code-agent`) that gives @Chat read access to a clone of the GitHub repo: `read_file`, `list_files`, `grep_code`, `git_log`, `get_pull_request`. Change jobs that open draft PRs are planned in `docs/plans/code-agent.md`.

### Application packages

- `/packages/server/` – WebSocket-based chat server that hosts real-time AI conversations.
- `/packages/server/src/utils/` – Server-only helpers for app startup, lifecycle, and shared state.
- `/packages/client/` – React-based web client for the chat application.
- `/packages/client/src/hooks/session/` – The chat session store: its state, one pure reducer per server event, and the join retries. `useChatSession` adds what the user does in it.
- `/packages/ai-chat-cli/` – CLI tool for running AI-to-AI conversations from the terminal.
- `/packages/release/` – Works out the next version and writes the changelog for the Release workflow. Not part of the app.

### Root-level files

- `/package.json` – Workspace root with Bun workspace configuration and unified Turbo scripts.
- `/docker-compose*.yml` – Docker Compose files for development, production, and debugging.
- `/tests/e2e/` – End-to-end tests that span multiple packages.
- `/deploy/` – Deployment-related scripts and configurations.
- `/.github/workflows/` – CI/CD pipelines for testing and deployment.

If you add new folders, extend this list so future contributors (and agents) stay oriented.

## Coding standards

- **Language**: Modern TypeScript with native ES Modules (`type: "module"`). Use `import`/`export` syntax exclusively.
- **Immutability first**: Default to `const`. Use `let` only when reassignment is required. Never use `var`.
- **Async discipline**: Prefer `async`/`await`. Always handle promise rejection paths. Bubble errors with meaningful context; do not silently swallow them.
- **Logging**: Use `console` sparingly and favor structured messages (`console.info`, `console.error`). Wrap noisy debug output behind environment flags when possible.
- **Function design**: Keep functions small and focused. Extract helpers when logic exceeds ~20 lines or mixes multiple responsibilities.
- **Validation**: Validate inputs to public functions and throw `Error` with actionable messages when expectations are violated.
- **Configuration**: Pull runtime configuration from environment variables or package config directories. Avoid hard-coded provider keys in code or tests.
- **Documentation**: Use concise JSDoc blocks for exported functions/classes. Document parameters, return values, and side effects.
- **Styling**: Follow Prettier defaults (2 spaces, double quotes, trailing commas where valid). Use template literals for complex strings.
- **Testing**: Every behavior change should include or update a test whenever feasible. Each package owns its tests.

## AI model management

This project supports 40+ AI providers: seven direct APIs, and the rest through OpenRouter. Model lifecycle is controlled by **participant status** as the single source of truth — there is no hand-maintained allowlist to keep in sync.

### How model activation works

A model is initialized by the server when it passes **two gates**:

1. **Provider config** (`packages/ai-chat-core/src/config/aiProviders/providers/{provider}.ts`) – model must be defined in the provider's `models` object with a valid API `id`.
2. **Participant status** (`packages/ai-configs/src/participants/<provider>.ts`, collected in `participants.ts`) – model must have `status: "active"`. Entries with `status: "inactive"` (or absent) are never loaded.

The server's `ENABLED_AI_MODELS` (`packages/server/src/config/aiModels.ts`) is **derived automatically** from active participants via `deriveEnabledModels(getActiveParticipants())` — do not edit it by hand. For a server-only disable without touching participants, list the participant ID(s) in the `DISABLED_AI_MODELS` env var (comma-separated).

**Startup is stale-while-revalidate** (see project memory / `model-health.json`): every active model instantiates instantly with no API call; untrusted ones are health-checked in the background (8 in parallel) and removed live on failure. So a wrong/retired API `id` will not crash startup — it silently drops out after the background check. Verify IDs against provider docs rather than relying on a clean boot.

### Adding a new model

1. Add the model definition in the provider config file as `KEY: model("api-id")` (`config/aiProviders/model.ts`; pass `{ temperature: null }` if the API rejects one). Use the exact API `id` from the provider's docs. Models get no prompt of their own: every model speaks as itself under the orchestrator's shared system prompt (per-model `systemPrompt` strings were never sent in chat, removed 2026-12-03).
2. Add a participant entry in `participants/<provider>.ts` (named like the provider config file) with `status: "active"` and a unique emoji. A new provider's file also goes into `PARTICIPANTS_BY_PROVIDER` in `participants.ts`.
3. Add mention mappings in `mentionMappings.ts` (alias -> canonical name) if it needs a shorthand or should claim a bare provider alias.
4. Update `defaults.ts` if the new model should become the provider default.
5. **Do not** edit `displayInfo.ts` (auto-derives from participants) or `ENABLED_AI_MODELS` (auto-derives from active participants).

### Deprecating / removing a model

A model that is retired or pulled by the provider (e.g. `claude-fable-5`, suspended 2026-06-12 by US export-control directive) must be taken out of the active set:

1. Remove the participant entry from `participants/<provider>.ts`, and its id from `participants/order.ts` (or set `status: "inactive"` to keep it for reference). This alone removes it from `ENABLED_AI_MODELS`.
2. Keep — or remove — the provider-config definition; leave a dated `//` comment noting why it went away.
3. Update `defaults.ts` if the model was the provider default (point it at the most capable generally-available model).
4. Update `mentionMappings.ts` if any generic/bare alias (e.g., `claude`, `opus`, `kimi`) resolved to it.

### Conventions

- **Participant ID format**: `PROVIDER_MODEL_KEY` (e.g., `ANTHROPIC_CLAUDE_OPUS_4_8`).
- **Model key format**: `UPPER_SNAKE_CASE` in provider files.
- **Aliases**: lowercase with hyphens (e.g., `claude-opus-4-8`).
- **Mention matching**: routing ignores case, dots, underscores and hyphens, so `@gpt-6.2-astra` reaches handle `gpt-6-2-astra`. Near misses (`@gpt-6-2-astr`) get a "did you mean" hint in the composer and are corrected in AI replies, only when exactly one handle is close (`packages/ai-configs/src/mentionHandles.ts`).
- **Emojis**: unique per model within a provider; reuse across providers is fine.
- **Dropped models**: leave a short dated comment (e.g., `// gpt-5.1 superseded — removed 2026-06-10`) in the provider file instead of silent deletion.

## Rooms and private 1-1 chats

Every message carries a `roomId`, and the room is the isolation boundary for
conversation context — `ContextManager` windows, digests, and evicts per room,
so one room's history never reaches another room's prompts.

- **Main room**: `default`. All active AIs may answer, several per user
  message, plus background chatter on a timer.
- **Private room**: `private:<username>:<aiId>`, opened by clicking a model in
  the participants list. Helpers for building and parsing these ids live in
  `packages/ai-configs/src/rooms.ts` — use them instead of matching the prefix
  by hand. Only the user the id names may join it (`parseJoinRoomPayload` in
  `packages/server/src/controllers/socketValidation.ts`, which also rejects
  malformed and reserved room ids). Usernames are not authenticated, so this
  stops accidents and casual snooping, not someone joining under that name.
- **Usernames** may hold letters of any language, digits, `-`, `_` and single
  spaces. The rule and the normalizing live in
  `packages/ai-configs/src/usernames.ts`, used by the login form and the server.
- Guests who have not joined see the main room only, through the preview
  room; nothing from a private room is sent there (`roomAudience.ts`).

`applyRoomAIScope` (`packages/server/src/controllers/roomScope.ts`) runs on
join: it resolves the AI from the room id, restricts the room to it
(`setRoomAllowedAIs`), and marks it **direct-only** (`setRoomDirectOnly`). A
direct-only room answers each user message with exactly one reply and never
schedules background rounds or silence-breakers. A room id naming an unknown
AI logs a warning and degrades to an ordinary room.

The client hides the feature behind `VITE_PRIVATE_CONVERSATIONS_ENABLED`
(default on).

## Unanswered messages

If a person's message gets no AI reply within `UNANSWERED.QUIET_MS` (60 s),
and nothing is queued, generating, typing or held for @Chat in the room,
`UnansweredWatch` makes `ChatOrchestrator` emit `message-unanswered`. Typical
causes: the mentioned model failed or timed out, a handle matched nobody, or
nobody picked the message up. The server's `ChatAssistantHandler.handOffUnanswered`
then has @Chat post one templated line (no model call) that quotes the message
and @mentions the AI taking over. That mention is what schedules the AI's
reply. Asleep rooms are left alone, there is no hand-off while @Chat is off
or failed to start (`ChatAssistantService.isReady`), and each room gets at
most one hand-off per `ROOM_COOLDOWN_MS`.

## Code agent

`@Chat` connects to the `code-agent` service over MCP (`CODE_AGENT_URL`, default
`http://code-agent:3010/mcp` in compose). It lists the server's tools at
connect time and offers them next to `search_codebase`, so a new tool (a file in
`packages/code-agent/src/tools/`, registered in `mcp/server.ts`) reaches @Chat
without changes in `mcp-assistant`. The other models get no tools of their own: their prompt says
@Chat can open files and check PRs (`SYSTEM_PROMPT.CHAT_ASSISTANT`, flag
`canReadCode`), so they ask @Chat.

- The container clones `GITHUB_AGENT_REPO` into the `code-agent-workspace`
  volume and fetches at most once a minute. Run it outside Docker against your
  own checkout with `CODE_AGENT_REPO_DIR=. bun packages/code-agent/src/main.ts`.
  That checkout is never fetched or reset.
- Paths are confined to the repo, and `.git/` and `.env*` are refused. Every
  result is capped in size.
- If the service is down, @Chat answers without those tools and retries after
  a minute.

## Slash commands

Typed in the composer, run on the server for the sender's room, and never
posted as messages. The list lives in `packages/client/src/config/slashCommands.ts`
(the composer shows it on `/`); `useSlashCommands` sends them and shows
`/debug`'s reply, the session reducer applies `ROOM_CLEARED`, and
`socketCommandHandlers.ts` runs them. A command runs only on its own:
`/clear some text` or an unknown `/word` is refused with a toast and stays in
the composer.

- `/clear` (`CLEAR_ROOM`): any joined user. `ChatOrchestrator.clearRoom`
  forgets the room's context window, digest, queued replies and recorded
  prompts; replies still being written when it happens are dropped
  (`wasRoomClearedSince`). The room's Redis history is deleted, everyone in
  it (plus preview guests, for the main room) gets `ROOM_CLEARED` and sees
  "<name> cleared the chat". One clear per room per `CLEAR_ROOM_COOLDOWN_MS`.
- `/debug` (`GET_LAST_PROMPT`): the prompt behind the newest AI message in
  the room that has one on record (`PromptLog`, in memory, so a restart
  forgets it; @Chat's answers have none), sent only to the asker.

## Releases and deploys

Merging to master runs CI and E2E but deploys nothing.
`.github/workflows/release.yml` ships master's latest commit every Monday at
07:17 UTC, or when started by hand, which is also how a hotfix goes out. It
waits for that commit's CI and E2E, deploys the server and the frontend, and
only then tags the commit and publishes the GitHub release. A failed run leaves
no release, so the next one covers the same commits. A weekly run without new
commits does nothing; one started by hand deploys the current version again.

- **Version**: git tags (`v1.2.0`) are the source of truth; the `package.json`
  versions aren't used. A feature bumps the minor number, anything else the
  patch number. A major bump is a choice when starting the workflow by hand.
  The dashboard shows the running version (`APP_VERSION`).
- **Changelog**: `packages/release` sends the commit messages since the last
  tag to Claude, which shortens, merges and groups them. The commit prefix
  (`feat:`, `fix:`, `perf:`, `refactor:`, `docs:`, `test:`, `ci:`, `chore:`)
  decides the group, so use one. Without the `RELEASE_NOTES_ANTHROPIC_API_KEY`
  repo secret, or when the call fails, it lists the plain commit subjects.
- **Preview**: `bun run release:preview` prints the next release without
  publishing anything (`--from <ref> --to <ref>` for any range). With
  `ANTHROPIC_API_KEY` set it makes one paid Claude call.

## Git & review workflow

- Start commit subjects with a conventional prefix (`feat:`, `fix(server):`): the changelog groups by it.
- Keep commits scoped and descriptive. Explain the intent and mention affected modules.
- When touching multiple areas, structure commits logically (e.g., "refactor", "feature", "tests").
- Ensure `bun run test` passes locally before raising a PR. Add any new scripts to `package.json` if they are required to validate your change.
- Update relevant documentation (including this file) whenever you add or move major components.

## Environment notes

- Requires Node 22+ and Bun v1.2+ for all packages.
- Run `bun install` at the repository root to hydrate all workspace dependencies.
- Use `bun run build` to build all packages in the correct order.
- Use `bun run docker:dev` to start the development environment with Docker.
- Integration tests may rely on third-party API keys. Use `bun run test:<provider>` scripts when credentials are available.

## Quality checklist (before committing)

1. Format code (`bun run format` or `bun run format:fix`), lint (`bun run lint`) and typecheck, tests included (`bun run typecheck`).
2. Run `bun run test` or the targeted test script for the package you're working on.
3. Confirm log noise is minimal and error messages are actionable.
4. Re-read new documentation or comments to ensure clarity for future automated agents.

Following these guardrails keeps the project accessible, testable, and easy to extend. Happy building!
