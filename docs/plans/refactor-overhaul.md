# Refactor overhaul: handover

Written 2026-12-02 for the agent who picks this up. The audit is done for four
of five areas.

## Progress (updated 2026-12-02, second session)

Committed on `refactor/overhaul` on 2026-12-03, one commit per package.
`bun run build`, `bun run test`, `bun run lint` and `bun run format` pass.
Real test counts: core 339, server 213, client 290, ai-configs 48,
mcp-assistant 113, cli 16 (the server count used to include compiled copies
from `dist/`, see "Found on the way"; counts dropped where dead code and its
tests were deleted).

- **Phase 1 done.** `.claude/**` ignored by ESLint. The timing suite had
  rotted (it imported a helper deleted in c38aec7, and one test waited less
  than the first-responder delay); fixed, moved to
  `tests/integration/orchestratorTiming.test.ts`, so it now runs in
  `bun run test`. Handler tests added for join, disconnect, broadcast,
  dashboard events, and the client's session flow (`App.commands.test.tsx`).
- **Phase 2 done** (no owner decision taken): SRV-1, SRV-2, SRV-3 (with the
  owner check from decision 1's recommendation), SRV-4, UI-3.
  SRV-5 and SRV-6 wait on decision 2.
- **Phase 3 done:** ORCH-1 to ORCH-8, ORCH-10 to ORCH-12. ORCH-9 waits on
  decision 4. ORCH-13 is not done: forgetting a room's context when it
  empties would make a private chat's models forget it on return (only
  Redis keeps the transcript), so it needs a design, not a cleanup.
- **Phase 4 done:** SVC-1 to SVC-7, DATA-1, DATA-4, the single
  `createClient`, `config/aiProviders/registry.ts` as the one provider list.
  DATA-2 (`ZAI_ZAI_DEFAULT` duplicates GLM 5.2), DATA-3 and DATA-5 left for
  the owner: each changes what the roster shows or where a mention goes.
- **Phase 5 mostly done:** SRV-7 to SRV-15, SRV-17 to SRV-19.
  SRV-16 waits on decision 10, SRV-20 is design.
- **Phase 6 done:** UI-1 to UI-5, UI-7 to UI-14, UI-17, and two of the
  UI-18 items (picker opening inside `joe@gmail`, staying open after send).
  UI-6, UI-15 and UI-16 wait on decisions 5, 13 and 6; "guests can click
  models and nothing happens" is a design question. The private-room
  history also overwrote the guest preview, so leaving a private chat or
  logging out briefly showed it as main-room history; fixed with UI-17.
  Checked in Chromium against a local server with a fake OpenAI endpoint
  (mind #234): one join on login, room switch keeps the draft, no private
  previews reach a guest, reconnect returns to the private room, "Jump to
  latest" appears and works, dashboard round trip stays connected, logout
  reconnects as a guest.
- **Phase 7 mostly done.** Deleted, after a repo-wide grep each:
  - core: nine `ContextManager` methods (it now stores a map per room, the
    storage change ORCH-13 asked for, without the forgetting), the
    orchestrator's test-only wrappers, `isInternal`, `lastMessageTime`,
    `responseType`/`interactionStrategy` fields, the unheard
    `mention-telemetry` event, `MessageBroker`'s unused API and its
    `error` emits, `openrouterUtils.ts`, `aiDisplayInfo.ts`,
    `getRandomAIConfig`, `inlineSystemIntoFirstUser`, `toGeminiHistory`,
    `listConversations`, a dozen unused types and error classes, the
    never-set logger, `maxTokensParam` (19 models), `supportsStreaming`,
    `retryAttempts`, and core's re-exports of ai-configs that nobody used.
  - ai-configs: `mapMentionsToAiNames`, `getParticipantsByProvider`,
    `getDisplayInfo`, `getEmojiByModelId`, `SocketEventName`. Its
    hyphen-keeping `normalizeAlias` is now the internal
    `normalizeMappingKey`.
  - server: `globalState.ts`, unused `RoomManager` getters,
    `contextQuestion`, `vectorStoreReachable`, `express.json()`,
    `trust proxy`, `SocketController` pass-throughs, `MetricsService`
    extras.
  - client: `LoginView` and its test, `ThemeContext`, the socket wrapper
    methods.
  - Left: favorites (decision 9), model `systemPrompt` strings (decision
    7), admin events (decision 2), `iconPaths` glyphs and CSS (not
    checked), the four unused `PROVIDER_BASE_URLS` entries (they document
    how to go back to a direct key). `PRIVATE_CONVERSATIONS_ENABLED` is a
    documented feature flag, not dead code.
- **Phase 8 partly done:** `ResponseGenerator.generate` is a pipeline of
  named steps, with `strategyScope.ts`, `responseCleanup.ts` and
  `aiMessage.ts` extracted as pure helpers. `socketUtils.ts` split into
  `socketValidation.ts`, `rateLimitMessages.ts` and `roomScope.ts`;
  `handleJoinRoom` moved to `socketJoinHandler.ts`; `startServer` split.
  Not done: `strategyUtils.ts`, `participants.ts` (decision 12), the
  client session reducer, `constants.ts` prompt copy.
- **Phase 9 partly done.** mcp-assistant audited: the tool loop is bounded
  (six model calls at most), tool errors go back to the model, output is
  capped, and the SSRF guard pins the checked address and re-checks every
  redirect. One gap fixed: IPv6 forms that carry an IPv4 address
  (`::a9fe:a9fe`, NAT64 `64:ff9b::/96`, 6to4, Teredo) are judged by it or
  blocked. CLI: turn counts had no range check, and a trailing year in a
  positional topic became the turn count; now 1-100, else topic text.
  The rest of the CLI (`CLIOrchestratorAdapter`, `conversationHandlers`)
  and the tooling are not audited.
- **Found on the way:**
  - `runWithTimeout` aborted before rejecting, so an SDK that rejects on
    abort beat the `ServiceTimeoutError`. Fixed.
  - Server build copied `*.test.ts` into `dist/` and `bun test` ran both,
    including tests of deleted files from stale `dist/`. Build now ignores
    tests and empties `dist/` first; `test` runs `src` only.
  - Core tests that import `@ai-chat/core` get `dist/` (turbo builds before
    `test`), while `@/` imports get `src/`. Mixing them breaks `instanceof`.
    New tests import from `@/` only.
- **Owner decisions done (2026-12-03, branch `refactor/owner-decisions`,
  stacked on `refactor/overhaul`).** The owner took every recommendation in
  the table below. One commit each:
  - 2: the admin and topic socket events are removed (SRV-5, SRV-6).
  - 3: was already covered by SRV-1 and SRV-4.
  - 4: 1-1 replies no longer auto-quote (ORCH-9).
  - 5: `MESSAGE_MAX_LENGTH` (1000) now lives in ai-configs. Refused drafts
    stay in the composer, and rate-limited ones come back (UI-6).
  - 6: a command only runs on its own (UI-16).
  - 7: the per-model `systemPrompt` field is removed.
  - 8: emoji follows routing. This went past DATA-5: 19 parked-model
    aliases had the same problem.
  - 9: the favorites pages are deleted.
  - 10: the hand-off checks `ChatAssistantService.isReady` (SRV-16).
  - 11: `OPENAI_MODEL_ALLOWLIST` is removed.
  - 12: `participants/<provider>.ts` plus `participants/order.ts`.
  - 13: the localStorage transcript cache is removed (UI-15).
- **Next:** see the 2026-12-29 round below. Open owner items that the table
  does not cover: DATA-2 (`ZAI_ZAI_DEFAULT` duplicates GLM 5.2), DATA-3
  (lookups that point at parked models), DATA-6 (Grok's provider label),
  ORCH-13 and SRV-20 (design).

## Round of 2026-12-29 (branch `oc/modernize`)

Finishes phases 8 and 9: `strategyUtils.ts` and `stringUtils.ts` are gone,
the client session is one store with pure reducers, prompt copy moved to
`prompts.ts`, and the CLI, code-agent and tooling are audited and
simplified. TypeScript is strict in every package, and `bun run typecheck`
covers tests and scripts.

Found and left, most useful first:

- `start.sh` runs `down --volumes` on every start, production mode included,
  which wipes Redis, Chroma and the code-agent clone. It also refuses a
  `.env` that only has an OpenRouter key.
- `setup.sh` runs compose without the base file and fails.
- `RedisClient` logs `REDIS_URL` with any password in it.
- code-agent `workspace.ts`: a failed fetch fails every read tool, and one at
  startup exits the service. It could serve the copy it has.
- `socketMessageHandlers.ts`: a resend is acknowledged while the original
  still waits on its rate limit, and may then be refused.
- `MessageHistoryService.ts`: two tabs that carry history into the same room
  can duplicate the transcript, and history without Redis loses `replyTo`.
- `MessageBroker`'s 10 ms delay can post a reply right after `/clear`.
- `ChatOrchestrator` emits streak and unanswered events unguarded: a listener
  that throws would lose a message or crash. None throws today.
- mcp-assistant `chunkContent.ts`: `endLine` is one too high when a chunk ends on a
  newline. Fixing it needs an `INDEX_FORMAT_VERSION` bump, a paid re-index.
- code-agent `listFiles.ts`: a file given as the folder returns a blank entry,
  and lists over 300 are cut without saying so. mcp-assistant `browse.ts`: a
  body timeout reads as "failed unexpectedly".
- CLI: flags after positional arguments end up in the topic, and resuming a
  saved conversation picks the wrong next speaker after a skipped reply.
- Client: after a refused rejoin, logging in again loses the draft; a private
  room none of whose models are loaded has no way back but a reload; a message
  the server refused comes back without its quote.
- The login form's name rule (`LoginModal.tsx`) is an invalid pattern in
  Chromium, so it is not enforced there. Repairing it would refuse names with
  spaces or accents that work today: owner's call.
- Structure: `ResponseGenerator` still takes a dozen callbacks, `ChatView`
  about 25 props from `App`, and `MessageInput` has two near-identical ways to
  put text in the draft.

## Where things stand

- **The request:** a major refactor of the project. Modernise older code,
  remove duplication, improve readability, split large files into smaller
  utils, and fix the logic errors found on the way. The owner gave free rein
  over the shape of the refactor.
- **Branch:** `refactor/overhaul`, created from master at `9d507d5`. See
  Progress above for what has changed since.
- **Baseline at `9d507d5`:**
  - `bun run test` passes: core 245, server 314, client 287, mcp-assistant 96,
    ai-configs 28, cli 2.
  - `bun run lint` fails with 26 errors. All 26 are in
    `.claude/worktrees/*/tests/e2e/hello_world.e2e.js`, which are checkouts of
    other branches. The main checkout lints clean.
- **Audited:** core orchestrator, core services and provider config,
  `ai-configs`, server, client.
- **Not audited then:** `ai-chat-cli`, `mcp-assistant`, `code-agent`, and repo
  tooling. See [Not yet audited](#not-yet-audited).
- **Line numbers** in this document refer to `9d507d5`. Re-locate by symbol
  name once files start changing.

## How far to trust the findings

The findings come from four read-only audit agents. Their full reports are not
in the repo, so this document is the record.

| Area                        | Checked by                                          | Level                                                                                                 |
| --------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Core orchestrator           | Audit agent, then re-read by the handing-over agent | ORCH-1 to ORCH-11 match the code as read. Seven were also reproduced by the audit agent with scripts. |
| Core services, `ai-configs` | Audit agent only                                    | Data findings were checked by script and by running `bun run validate:models` (0 errors, 3 warnings). |
| Server                      | Audit agent only                                    | Findings marked "reproduced" were run under Bun; the rest were traced by reading.                     |
| Client                      | Audit agent only                                    | Traced by reading. Only UI-11 was run. The app and tests were not run.                                |

Rules for using them:

- Reproduce each bug with a failing test before fixing it. The audit scripts
  lived in `/tmp` and should be treated as gone.
- Anything marked "suspected" needs confirming before any change.
- Before deleting anything listed as dead, grep the whole repo again
  (`packages/*/src`, `packages/*/tests`, `scripts`, `tests`), because other
  packages import `@ai-chat/core` and `@ai-chat/ai-configs`.

## Working in this environment

- **Bun:** `bun` fails with "No version is set for shim" until you run
  `export MISE_BUN_VERSION=1.4.2` in the shell. Do not change the global mise
  config.
- **Lint:** add `.claude/**` to the `ignores` list in `eslint.config.js` first,
  so `bun run lint` becomes a usable signal.
- **Turbo cache:** the baseline test run was fully cached. Tests rerun only
  for packages whose inputs changed.
- **Shell functions:** never define shell functions or aliases in the shared
  terminal. An audit agent left a function named `git` that ran ripgrep, and
  real git printed nothing until it was removed with `unset -f git`.
- **Terminal width:** the shared sync terminal sometimes renders at about 11
  columns and interrupts commands with `^C`. Redirect output to a file under
  `/tmp` and read the file, or start a fresh background terminal.
- **Timing suite:** `packages/ai-chat-core/tests/integration-orchestrator-timing.test.ts`
  is not part of `bun run test` or CI. It runs only through
  `bun run --cwd packages/ai-chat-core test:orchestrator-timing`, and nobody
  ran it during the audit.
- **Deploys:** merging to master deploys to a 4 GB EC2 box. Deploys are
  serialised, but keep merges spaced out.

## Decisions for the owner

These change behaviour or delete features, so ask before acting on them.

| #   | Question                                                                                                                                          | Recommendation                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | Private rooms can be joined by anyone who knows the id (SRV-3). Usernames are not authenticated, so an owner check only raises the bar.           | Add the owner check now. Record a per-user secret as a follow-up.                                |
| 2   | `admin-wake-ais`, `admin-sleep-ais`, `get-ai-status`, `get-room-info` and `change-topic` have no UI. Remove them or gate them?                    | Remove. `ui-follow-ups.md` item 1 allows either for the admin pair.                              |
| 3   | `/api/stats`, `/api/rooms`, `/api/metrics` and `/api/metrics/history` have no caller in the repo and are public. Does anything external use them? | Keep them if monitoring uses them, but clamp `duration` and filter private rooms out either way. |
| 4   | Every reply in a 1-1 room quotes the user's message (ORCH-9). Intended?                                                                           | Probably not: project notes describe auto-quote for @mention answers only.                       |
| 5   | The client allows 5000 characters and the server 1000 (UI-6). Which is right?                                                                     | Share one limit from `ai-configs`.                                                               |
| 6   | `/clear some text` clears the room (UI-16). Intended?                                                                                             | Require the bare command.                                                                        |
| 7   | The 204 per-model `systemPrompt` strings are not used in chat. Delete the field or start using it?                                                | Delete, and update the "Adding a new model" steps in `AGENTS.md`.                                |
| 8   | Some bare aliases show one model's emoji but route to another (DATA-5). Intended?                                                                 | Make the emoji follow the routing.                                                               |
| 9   | Favorites pages have no route (`ui-follow-ups.md` item 7). Delete or wire up?                                                                     | Delete.                                                                                          |
| 10  | The unanswered hand-off still posts when @Chat failed to start (SRV-16). Which behaviour is wanted?                                               | Skip the hand-off, as the doc comment says.                                                      |
| 11  | `OPENAI_MODEL_ALLOWLIST` is still read and still in `.env.example`, although `AGENTS.md` says no allowlist exists.                                | Remove it.                                                                                       |
| 12  | Splitting `participants.ts` per provider changes array order, which is visible in the roster and in init order.                                   | Keep an explicit order list so nothing visible changes.                                          |
| 13  | The client caches the transcript in `localStorage` under one key for all rooms (UI-15).                                                           | Delete the cache: every connect overwrites it with server history.                               |
| 14  | One PR per phase, or one long branch?                                                                                                             | One PR per phase, to keep each deploy small and reviewable.                                      |

## Suggested order

Bug fixes go first, each with a test. Deletions and structural splits come
after, so the splits are done on code that is already correct.

1. **Safety net.** Fix the lint ignore. Run the timing suite, and if it passes
   move it into `tests/integration/`. Add the missing handler tests the later
   phases depend on: `handleJoinRoom`, `handleBroadcastMessage`, the dashboard
   socket events, and the client socket handlers.
2. **Server security and crash fixes.** SRV-1 to SRV-6, with UI-3 as the
   client half of SRV-2.
3. **Core orchestrator correctness.** ORCH-1 to ORCH-8 and ORCH-10, using the
   shared helpers from the duplication list (`pickWeighted`, `replaceMentions`).
4. **Services.** SVC-1 to SVC-7 and DATA-1 to DATA-4, then the single
   `createClient` and the provider registry.
5. **Server lifecycle and state.** SRV-7 to SRV-19, with the `withJoinedUser`
   wrapper.
6. **Client fixes.** UI-1, UI-2, UI-4 to UI-13.
7. **Dead code.** Delete what the "Dead code" lists name, one package at a
   time.
8. **Structural splits.** `ResponseGenerator.generate`, `strategyUtils.ts`,
   `participants.ts`, the client session reducer. These are the riskiest and
   gain the most from the tests added earlier.
9. **CLI, mcp-assistant, tooling.** Audit first, then apply the same order.

House rules are in `AGENTS.md` and `CLAUDE.md`. Two that matter here: every
behaviour change gets a test, and dropped models or features leave a short
dated comment where the convention asks for one.

---

## Core orchestrator

Paths are relative to `packages/ai-chat-core/src`.

### Bugs

- **ORCH-1. `isGenerating` is one boolean shared by concurrent generations.**
  - Where: `orchestrator/ResponseGenerator.ts` L115 sets it, L353 clears it.
  - Problem: one AI can generate in two rooms at once (a 1-1 room ignores the
    flag, `ResponseScheduler.ts` L328-L333). The first reply to finish clears
    the flag for both, so `getIdleAIs` (L204-L210) can queue a second reply and
    `isRoomBusy` (`ChatOrchestrator.ts` L324-L326) goes false too early.
  - Fix: count in-flight generations per AI, derive the flag from the count,
    decrement in `finally`. Add a two-room test.
- **ORCH-2. Strategy weights are not normalised.**
  - Where: `utils/orchestrator/strategyUtils.ts` L117-L125.
  - Problem: the roll is `Math.random()` in [0, 1), but the adjustments at
    L93-L105 push the weight sum to 1.2-1.55. In a background reply to an AI
    the split is agree 45%, challenge 45%, redirect 10%, and "question" and
    "direct" are never chosen. The `MANY_AI_MESSAGES_*` bumps do nothing there.
  - Fix: roll `Math.random() * totalWeight`, as `sampleResponseEnergy` already
    does at L40-L52. Add a distribution test.
- **ORCH-3. A throwing listener leaks a queue slot.**
  - Where: `ResponseGenerator.ts` L114-L119 emits `ai-generating-start` before
    the `try`. `ResponseQueue.ts` L178 drops the promise from `onDispatch`.
    `ChatOrchestrator.ts` L229-L231 calls async `handleMessage` with no catch.
  - Problem: if a listener throws, `onResponseComplete` never runs. Two leaks
    stall every AI reply (`MAX_CONCURRENT_RESPONSES` is 2). Unlikely today,
    because the server's listeners are simple emits.
  - Fix: move the emit and flag inside the `try`, and add `.catch` at both
    call sites.
- **ORCH-4. `MessageBroker.processQueue` can wedge for good.**
  - Where: `orchestrator/MessageBroker.ts` L85-L88.
  - Problem: the `catch` emits `error` on the broker, which has no listener,
    so `EventEmitter` rethrows inside the `catch`. `isProcessing` stays true
    and no message is delivered again. The same unlistened emit at L38 throws
    out of `enqueueMessage` when the queue is full.
  - Fix: reset `isProcessing` in a `finally` and drop the `error` emits.
- **ORCH-5. `||` fallbacks discard an explicit 0.**
  - Where: `ChatOrchestrator.ts` L98, L103, L113-L123, L150.
  - Problem: the CLI passes 0 for all six delays
    (`ai-chat-cli/src/conversation/CLIOrchestratorAdapter.ts` L112-L117) and
    gets the defaults. Low impact today, because the CLI does not use the
    scheduler.
  - Fix: `??` for the delays; validate the three counts as at least 1.
- **ORCH-6. `truncateResponse` flattens formatting when it truncates.**
  - Where: `utils/orchestrator/responseUtils.ts` L28-L39.
  - Problem: it splits into sentences and rejoins with a space, so a reply
    over `MAX_SENTENCES` loses its newlines. Lists become one line and a code
    fence is glued to the text before it.
  - Fix: find the end offset of the last kept sentence and slice the original
    string.
- **ORCH-7. E-mail addresses count as @mentions.**
  - Where: `utils/stringUtils.ts` L49, regex `/@([^\s@]+)/g`.
  - Problem: only `correctNearMissMentions` guards against e-mails and URLs.
    `parseMentions`, `stripAIMentions` and `limitMentionsInResponse` do not.
    Two addresses in a reply use up the cap of two mentions, so the real
    `@claude` after them is demoted to plain text and nobody is summoned.
  - Suspected, related: `@claude's` normalises to `claudes` and routes to
    nobody.
  - Fix: one shared token walker with the guard (see Duplication).
- **ORCH-8. The background loop can start twice, and `stop` does not stick.**
  - Where: `orchestrator/BackgroundConversationLoop.ts` L32-L66;
    `ChatOrchestrator.ts` L285-L287 and L520-L522.
  - Problem: `start()` overwrites `this.timer` without checking it, so a
    second call leaves a timer chain that `stop()` cannot cancel. The two
    blocks in `ChatOrchestrator` restart the loop on the next human message or
    wake, undoing `stopBackgroundConversation()`. Several unit tests call
    `stopBackgroundConversation()` and then post messages.
  - Fix: `if (this.timer) return;` in `start()`, and delete both restart
    blocks. The loop no longer stops on its own, so they are leftovers.
- **ORCH-9. Every 1-1 reply quotes the user's message.** Needs decision 4.
  - Where: `ResponseScheduler.ts` L351 sets `isMentioned: true` so the reply
    survives the purge at `ChatOrchestrator.ts` L290-L292.
    `ResponseGenerator.ts` L283-L285 reads the same flag as "quote the
    trigger".
  - Fix: split `isMentioned` into separate flags (purge-exempt, quote-trigger)
    and add a test for whichever behaviour is wanted.
- **ORCH-10. A reply dropped by `/clear` still spends a budget slot.**
  - Where: `ResponseGenerator.ts` L308 claims the turn; the clear check is at
    L327.
  - Fix: also check `wasClearedSince` before claiming.
- **ORCH-11. `AIRegistry.initialize` duplicates ids on a second call.**
  - Where: `orchestrator/AIRegistry.ts` L85 always pushes to `activeIds`.
  - Not reachable today: there is one production call site. Fix: skip the push
    when the id is present.
- **ORCH-12. `findAIByNormalizedAlias` prefers iteration order over an exact
  alias.** Suspected.
  - Where: `utils/orchestrator/aiLookup.ts` L53-L59.
  - Problem: an earlier AI whose display name, `name` or model key matches
    beats a later AI whose alias matches exactly. Routing
    (`ResponseScheduler.ts` L213-L224) matches the alias only, so the two
    paths can disagree on what `@x` means. To confirm: check whether `name`
    (`service.getName()`) is shared by all of a provider's models.
  - Fix: match exact aliases across all AIs first, and drop the `name` match.
- **ORCH-13. Per-room state is never released.** Suspected, operational.
  - Where: `AIStreakTracker.rooms`, both `RoomScope` maps,
    `UnansweredWatch.lastReportAt`, `ContextManager.clearedAtByRoom`, and the
    messages themselves. `ContextManager` keeps all rooms in one array and
    scans it on every `addMessage` and `getContext`.
  - Fix: store `Map<roomId, ContextMessage[]>` and add a `forgetRoom`, called
    by the server when a room empties (see SRV-12).

### Duplication

1. **Weighted random pick** is written three times: `strategyUtils.ts` L40-L52
   and L117-L125, `responseScheduling.ts` L16-L43. Extract `pickWeighted(items,
weightOf)` to `utils/orchestrator/random.ts`. This fixes ORCH-2.
2. **Mention token walking** (`replace(createMentionTokenRegex(), …)` plus
   `normalizeAlias(resolveMentionTarget(token))`) appears in `stringUtils.ts`
   L61-L75 and four times in `mentionUtils.ts`. Extract
   `replaceMentions(text, callback)` with the e-mail guard. This fixes ORCH-7.
3. **"Which room AIs does this message mention"**: `ResponseScheduler.ts`
   L213-L224 and `utils/orchestrator/unanswered.ts` L36-L44.
4. **AI service record construction**: `AIRegistry.ts` L63-L83 and
   `CLIOrchestratorAdapter.ts` L189-L201 (with an `as unknown as` cast). The
   server re-declares the type in `server/src/utils/aiServiceUtils.ts` L8-L20.
   Export `createAIServiceRecord` and the `OrchestratorAIService` type.
5. **Room AI resolution** has four variants that differ on the `isActive`
   filter: `ChatOrchestrator.ts` L140-L143, L324-L326, L334-L336 and
   `ResponseScheduler.ts` L197-L202.
6. **Reply construction** (delay × tempo, then `scheduledTime`) three times in
   `ResponseScheduler.ts`: L283-L298, L340-L353, L376-L390.
7. **`aiService.displayName || aiService.name`** five times in
   `ResponseGenerator.ts`; `getAIDisplayName` exists with a different fallback
   chain.
8. **Self alias and `mentionsCurrentAI`** are computed twice in
   `strategyUtils.ts` (L107-L111, L199-L203), although the decision carries
   the value.
9. **Renamed re-exports** in `stringUtils.ts` L18-L31. Core's internal
   `normalizeAlias` is the strict one, but `index.ts` L76 re-exports a
   different `normalizeAlias` from `ai-configs` (see also SVC duplication 7).
10. **Room id normalisation** is repeated on every comparison in
    `ContextManager`, while `RoomScope` delegates do not normalise at all.
    Normalise once at the public boundary.

### Dead code

Grep again before deleting.

- **`ChatOrchestrator`:** `scheduleAIResponses` and `getFatigue` have no
  callers. `createEnhancedSystemPrompt`, `determineInteractionStrategy` and
  `limitMentionsInResponse` are wrappers used only by
  `tests/unit/ChatOrchestratorMention.test.ts`. Keep `findAIByNormalizedAlias`,
  `getAIDisplayName`, `getMentionTokenForAI`, `wasRoomClearedSince` and
  `clearRoomAllowedAIs`: the server calls them.
- **`ContextManager`:** `getAllMessages`, `hasMessages`, `getMessagesBySender`,
  `getMessagesByRole`, `getRecentContext`, `updateConfig`, `getMetrics`,
  `getMessagesWithMentions`, `getContextSummary` (L246-L398, about 110 lines).
  Config fields `includeMetadata` and `preserveMentions` are never read.
  `getContextForAI` is an alias of `getContext`, but the server, the CLI and
  many tests call it, so renaming it touches all three.
- **`MessageBroker`:** `getQueuedMessagesForRoom`, `updateConfig`, `getConfig`,
  `getMetrics`, `pauseProcessing`, `resumeProcessing`, `removeMessages` and the
  priority-distribution helpers. Nothing listens to `message`,
  `message-queued`, `processing-*`, `queue-*`, `messages-removed` or `error`.
  The class is exported but never constructed outside the orchestrator.
- **Fields:** `isInternal` is never set. `isActive` is never set to false, so
  its checks are always true. `lastMessageTime`, `responseType` and
  `interactionStrategy` are written and never read.
- **Events and constants:** `mention-telemetry` has no listener.
  `RECENT_MESSAGES_FOR_PROMPT` and `QUEUE_RETRY_INTERVAL` are unused.
  `ResponseQueue.enqueue` is test-only.
- **Redundant parameters:** `selectRespondingAIs` takes `activeAIs` and
  `candidateList` and is always given the same list twice.
  `determineInteractionStrategy` takes two lookup callbacks that are always
  the same two functions.
- **Utils:** `utils/openrouterUtils.ts` is referenced only by the index
  export. `inlineSystemIntoFirstUser`, `toGeminiHistory` and
  `listConversations` likewise. `streamText` opens a readline interface it
  never uses.
- **Types:** `types/orchestrator/mentions.ts` and
  `types/orchestrator/participants.ts` are unused. In `types/index.ts`, about
  a dozen types are referenced only by their re-export (`StreamTextOptions`,
  `LogLevel`, `ConversationContext`, `MessageBrokerEvent`, `ServiceRegistry`,
  `DeepPartial`, the three error classes, and others).
- **Stale comments:** the `stripAIMentions` doc and its `isOtherAI` parameter
  name; `@param roomAIs` in `unanswered.ts` L47; the "(reduced from …)" notes
  in `constants.ts`.

### Structure

- **`ChatOrchestrator.ts`** (654 lines, 122-line constructor): move option
  resolution to `orchestrator/orchestratorOptions.ts` (fixes ORCH-5), move
  `heldRooms` into `RoomScope`, and add a typed event map in
  `orchestrator/events.ts`. `emit` is `(event: string, payload: unknown)`
  today and the server re-declares the payload shapes.
- **`ResponseGenerator.generate`** (about 280 lines, five concerns): keep it
  as the pipeline and extract `resolveStrategy`, `buildPrompt`, `callModel`,
  `buildAIMessage` and `postAfterTypingHold`. Move `cleanResponse` and
  `getKnownHandles` to a pure `utils/orchestrator/responseCleanup.ts`.
- **`ResponseScheduler.schedule`** (six early returns): split into
  `scheduleMentioned` and `scheduleOpenRound`.
- **`strategyUtils.ts`** (312 lines, two functions of about 115 lines): split
  into `strategy/selectStrategy.ts`, `strategy/mentionTarget.ts` and
  `strategy/turnInstruction.ts`, keeping `strategyUtils.ts` as a re-export.
- **`constants.ts`** (301 lines): move the prompt copy (`SYSTEM_PROMPT`,
  `STRATEGY_INSTRUCTIONS`, `TRANSCRIPT`, `RESPONSE_ENERGY_INSTRUCTIONS`) to
  `orchestrator/prompts.ts`, re-exported from `constants.ts`.
- **Magic numbers:** `0.8 + Math.random() * 0.4` and `typingAICount * 0.5`
  (`responseScheduling.ts` L160-L164); broker priorities `500`, `0` and
  `1000`; the context limit `50` (`ContextManager.ts` L233).
- **Types:** `OrchestratorAIService` is all-optional, which forces casts such
  as `message.aiId as string`. Make a strict registered type.
- **Logging:** every generation logs unconditionally with emoji
  (`ResponseGenerator.ts` L120, L277). Gate it behind the verbose flag.

### Test gaps

- `MessageBroker` has no tests.
- Strategy weight selection and the turn-note branches (reopen, wind-down,
  private chat, private group, energy).
- `ResponseGenerator`: concurrent generations for one AI, budget claim
  refused, empty reply, a throwing listener, start/stop events always paired.
- `truncateResponse`, `calculateResponseDelay`, `sampleConversationalDelay`,
  `calculateTypingHold`.
- `ChatOrchestrator` option resolution, the purge-except-mentioned rule,
  `changeTopic`, `cleanup`, `removeAI` dropping queued replies.
- Mentions with e-mails, URLs and possessives.

---

## Core services, provider config, `ai-configs`

Paths are relative to `packages/`.

### Bugs

- **SVC-1. Anthropic health-check failures lose their reason.**
  - Where: `ai-chat-core/src/services/base/BaseAIService.ts` L250-L275 and
    L232.
  - Problem: the base `healthCheck` catch logs to `this.logger`, but
    `setLogger` has no caller, so nothing is logged. The stored error is the
    literal "Health check failed", which the server records before removing
    the model. A wrong model id shows no detail.
  - Fix: set `this.lastValidationError` in the base catch, as
    `OpenAICompatibleService.ts` L360-L363 already does.
- **SVC-2. Chat-completions errors drop the provider's message.**
  - Where: `ai-chat-core/src/services/base/OpenAICompatibleService.ts`
    L234-L251 and L374-L411.
  - Problem: the wrapper throws "API request failed with status N" and stores
    the original in `apiError`, which `extractAPIErrorMessage` never reads.
    The Responses path (L153-L195) does not wrap at all, so the two paths
    throw different types for the same failure.
  - Fix: one `toServiceAPIError(error)` used by both paths.
- **SVC-3. `parseResponse` mislabels three response shapes.** Confirmed in
  code; how often they occur in production is unknown.
  - Where: `OpenAICompatibleService.ts` L257-L268.
  - Problem: a missing `choices` throws a raw `TypeError` (OpenRouter can
    answer 200 with `{ error }`). An empty string is reported as "missing
    content". Array-typed content gives "trim is not a function".
  - Fix: `choices?.[0]`, surface `apiResponse.error?.message`, separate empty
    from malformed, join the text parts of an array. Write the tests first.
- **SVC-4. `AnthropicService` has no request timeout or abort.**
  - Where: `ai-chat-core/src/services/AnthropicService.ts` L102 and L176.
  - Problem: the orchestrator bounds the wait but passes no signal, so a
    timed-out Claude call keeps running and is still billed. The server's
    background health check has no bound for Anthropic.
  - Fix: move `withRequestTimeout` to `BaseAIService` and pass `{ signal }`.
- **SVC-5. `||` on temperature, and three meanings of "no temperature".**
  - Where: `OpenAICompatibleService.ts` L122.
  - Problem: 0 becomes 0.7 (latent, no model declares 0). A model that omits
    temperature gets 0.7 on chat completions, while the Responses path and
    Anthropic send none. `sakana.ts` L9-L10 says its model takes no
    temperature, yet 0.7 is sent.
  - Fix: `??` at least. Better: omit when undefined everywhere, with a
    provider-level default for the 151 models that want 0.7.
- **SVC-6. Base URL, headers and timeout differ per `createClient`.**
  - Where: four implementations in `OpenAIService.ts` L17-L47,
    `base/OpenRouterCompatibleService.ts` L50-L69, `ZaiService.ts` L27-L34,
    `serviceClassFactory.ts` L43-L51.
  - Problem: some ignore `options.baseURL`, some ignore `defaultHeaders` and
    `config.timeout`. `this.baseURL` is undefined for DeepSeek, Grok, Cohere
    and Llama, so verbose health logs print the OpenAI URL for them.
  - Fix: one concrete `createClient` in `OpenAICompatibleService`, with
    subclasses supplying `getBaseURL()`, `getDefaultHeaders()` and
    `getClientOptions()`. `ZaiService` becomes a registry entry.
- **SVC-7. Prototype keys leak through plain-object lookups.** Low.
  - Where: `ai-configs/src/lookups.ts` L414, L430, L456, L466.
  - Problem: `resolveMentionTarget("constructor")` returns the `Object`
    function. Callers stringify it, so nothing crashes.
  - Fix: `Object.hasOwn` or a `Map`.
- **SVC-8. `resolveEmoji` fallback takes the first inserted substring key.**
  Low. `lookups.ts` L417-L420: "zebra" gets the Z.ai emoji. In-repo callers
  pass exact keys only.

Checked and found sound: `runWithTimeout`, `runWithConcurrencyLimit`, no
mutation of shared provider objects, role conversion on the main path.

### Data

204 participants, 146 active, 43 providers. No duplicate ids, aliases or
handles; every participant has a provider model and the reverse.

- **DATA-1. `@command-r,` reaches the wrong model.** `lookups.ts` L148
  (`commandr: "cohere"`) and L153 (`"command-r": "command-r"`) both normalise
  to `commandr`, and the strict lookup keeps the first. Exact `@command-r`
  works; `@command-r,` or `@Command-R!` goes to the other Cohere model. Fix:
  point `commandr` at `command-r` or delete it, and add a collision check to
  the validator. `client/src/constants/chat.test.ts` L98 and L187 pin the
  current value.
- **DATA-2. Two active participants serve one API id.** `ZAI_ZAI_DEFAULT`
  (`zai.ts` L129-L130) duplicates `ZAI_ZAI_GLM_5_2`. The validator warns.
- **DATA-3. 30 lookup entries resolve to inactive participants**, so the
  mention waits 60 s for the hand-off. Bare names with no active model:
  `baidu`, `ernie`, `arcee`, `trinity`, `wizardlm`, `inception`, `mercury`,
  `sakana`, `fugu`, `fugu-ultra`, `meituan`, `longcat`, `poolside`, `laguna`.
  The rest are identity entries for parked models.
- **DATA-4. Dangling and unreachable keys.** `lookups.ts` L307 points at an
  alias no participant has. The keys `"gemini 3"` and `"gemini 3.1"` (L133,
  L135) can never match, because tokens contain no spaces.
- **DATA-5. Emoji and routing disagree.** Needs decision 8. `kimi`/`moonshot`,
  `qwen`, `perplexity`/`pplx` (`lookups.ts` L371-L378) show one model's emoji
  and route to another. Client tests pin these (`utils/ai.test.ts` L65,
  L80-L81).
- **DATA-6. Provider label differs within one provider.** Grok participants
  say "xAI" (`participants.ts` L224, L234, L242, L250) and "Grok" (L1318,
  L1326, L1461). The client groups by this field, so two UI groups are
  suspected.
- **DATA-7. 12 providers have no active model**, so their `DEFAULT_MODELS`
  entry is parked. Only the CLI reads `DEFAULT_MODELS`.
- **DATA-8. `llama.ts` uses OpenRouter-style ids against a direct base URL.**
  Suspected; could not be checked offline.

### Duplication

1. **`createClient` ×4** (SVC-6).
2. **Responses call built twice** in `OpenAICompatibleService.ts` (L153-L195,
   L331-L351). Use one `requestCompletion(messages, context?)` for generate
   and health check.
3. **The provider list is kept in four places:**
   `ai-chat-core/src/config/aiProviders/index.ts` L22-L113, `defaults.ts`
   L7-L117, `services/AIServiceFactory.ts` L21-L58, and `PROVIDER_ENV_VARS` in
   `server/src/config/aiModels.ts`. Add `config/aiProviders/registry.ts`,
   derive the OpenRouter list by filtering on `apiKeyEnvVar`, and have the
   server read `provider.apiKeyEnvVar`.
4. **Model boilerplate:** all 204 models repeat `maxTokens`, 151 repeat
   `temperature: DEFAULT_TEMPERATURE`. Add optional `modelDefaults` on
   `AIProvider` or a `defineProvider()` helper.
5. **Role alternation:** `AnthropicService.ts` L58-L100 repeats what
   `buildTranscript` already guarantees.
6. **Mention token regex ×4:** core `stringUtils.ts` L49,
   `ai-configs/src/mentionHandles.ts` L23, `lookups.ts` L427 (a different
   shape), and the client's `utils/mentions.ts`. Home: `ai-configs`.
7. **`normalizeAlias` is three functions.** `ai-configs/src/lookups.ts` L7
   keeps hyphens; core's and the server's are strict. Rename the `ai-configs`
   one (for example `normalizeMappingKey`) and keep a deprecated alias.
8. **`resolveEmoji` ×2:** `lookups.ts` L411 and `client/src/utils/ai.ts` L21.
   Keep the client's longest-match logic, in `ai-configs`.
9. **`ServiceConstructor`** is declared in both `types/index.ts` L163 and
   `types/services.ts` L103.

### Dead code

- **Never read:** `maxTokensParam` (set on 19 models); the `context` argument
  of `generateResponse` and everything behind it (`reasoningEffort`, the
  Responses overrides); `this.defaultHeaders` and the OpenAI-Beta block;
  `supportsStreaming`; `retryAttempts`; `config.timeout`; `setLogger` and its
  nine `this.logger?.` calls.
- **Model `systemPrompt`** (204 strings): needs decision 7.
- **Exports with no importer:** `getRandomAIConfig`,
  `inlineSystemIntoFirstUser`, `toGeminiHistory`, `mapMentionsToAiNames`,
  `getParticipantsByProvider` (also broken: it compares the display label),
  `getDisplayInfo`, `getEmojiByModelId`, `SocketEventName`, four
  `PROVIDER_BASE_URLS` entries, and `config/aiDisplayInfo.ts`.
- **Test-only:** `resetConnection`, `getConfig`, `isInitialized`,
  `BaseAIService.getMetadata`, `isProviderSupported`, `getParticipantByAlias`.
- **Unreachable:** lazy init at `AnthropicService.ts` L42-L44; the `sender`
  prefixes at L65-L67 and L79-L83.
- **Stale comments:** `serviceClassFactory.ts` L8-L9 names classes deleted on
  2026-10-15; `lookups.ts` L451 and L376; `participants.ts` L4.
- **Validator** (`scripts/validate-ai-models.ts`): checks 1, 4 and 5 are
  tautological now that the enabled list is derived. Check 7 flags emoji reuse
  globally, against the per-provider rule in `AGENTS.md`. The
  `participantsById` map hides duplicate ids.

### Structure

- **`participants.ts`** (1820 lines): split into `participants/<provider>.ts`
  with an index that concatenates, keeping `participants.ts` as the barrel.
  Needs decision 12. Derive `provider` from one label constant per file, which
  fixes DATA-6.
- **`lookups.ts`** (467 lines, about 350 of data): move the mappings to
  `mentionMappings.ts` and the emoji lookup to `emojiLookup.ts`.
- **`OpenAICompatibleService.ts`** (444 lines): move error handling to
  `services/base/apiErrors.ts` and the Responses path to `openaiResponses.ts`.
- **The validator** is one 300-line top-level script. Split it into check
  functions that return a list of problems, so tests can call them.
- **Magic numbers:** `300000` in `BaseAIService.ts` L256 and
  `config/aiProviders/constants.ts` L45-L46; a localhost referer in
  `OpenRouterCompatibleService.ts` L14 that is sent in production when
  `OPENROUTER_APP_URL` is unset.

### Test gaps

- `AnthropicService` has no tests.
- `OpenAICompatibleService`: `parseResponse`, error mapping, health check.
- Client construction: OpenRouter headers, OpenAI org and project, Z.ai base
  URL.
- Nothing asserts that every `AI_PROVIDERS` entry has a factory class.
- Lookups: strict collisions, dangling targets, unreachable keys.

---

## Server

Paths are relative to `packages/server/src`.

### Bugs: high

- **SRV-1. One socket packet kills the server.** Reproduced.
  - Where: `controllers/socketDashboardEvents.ts` L38-L46 and
    `services/metricsUtils.ts` L221-L223.
  - Problem: `duration` is untrusted and unbounded, and the dashboard handlers
    are the only ones without a try/catch. Any connected socket, joined or
    not, can emit `get-metrics-history {duration: 1e16}`. That throws
    `RangeError` into the `uncaughtException` handler (`app.ts` L207-L210),
    which exits. `{duration: 3e14}` blocks the event loop instead. The HTTP
    twin is `GET /api/metrics/history?duration=…`.
  - Fix: clamp inside `createMetricsHistory` to the one-hour window the store
    holds, and wrap the dashboard handlers.
- **SRV-2. Every private-room message is pushed to all guests.**
  - Where: `controllers/socketBroadcastHandler.ts` L18-L24.
  - Problem: the preview emit is unconditional. The other two preview
    emitters restrict it to the main room. Every socket that has connected but
    not joined receives private messages and AI replies.
  - Fix: emit the preview only for `DEFAULT_ROOM_ID`, through a shared
    `getRoomAudience(roomId, previewRoomId)`.
- **SRV-3. `join-room` accepts any `roomId`.** Traced, not executed. Needs
  decision 1.
  - Where: `controllers/socketRoomHandlers.ts` L51-L90.
  - Problem: no type, length, normalisation, reserved-name or ownership check.
    - Another user's private room can be joined, read, posted into, cleared
      and inspected with `/debug`.
    - An array `roomId` subscribes the socket to every listed room.
    - `"default "` is a separate server room that shares the main room's AI
      context (the orchestrator trims the id), so `/clear` from it wipes the
      main room's context with no cooldown and no notice.
    - Reserved rooms (`dashboard`, `preview-default-room`, another socket's
      id) can be joined.
  - Fix: one `parseJoinRoomPayload` at the boundary: string, trimmed, length
    cap, character set, reserved ids rejected, owner match for private ids.
- **SRV-4. Private room ids and socket ids are handed out.**
  - Where: `controllers/socketConnectionLifecycle.ts` L20-L24 sends
    `availableRooms` to every connection (the client never reads it).
    `routes/roomsRoutes.ts` L13-L21 serves the same list unauthenticated.
    `controllers/SocketController.ts` L229-L235 returns every room id seen
    since boot. `managers/RoomManager.ts` L92-L96 stores `socketId` on
    participants, which are emitted as they are.
  - Fix: drop `availableRooms`, filter private rooms from the list and status,
    map participants to `{username, joinedAt}` before emitting.
- **SRV-5. Admin events are still unauthenticated.** Needs decision 2.
  - Where: `controllers/socketAdminHandlers.ts` L25-L66.
  - Problem: the only check is that the socket has joined. `wakeUpAIs` resets
    the room's AI count, so a loop keeps background chatter going with no
    human message. This is item 1 in `ui-follow-ups.md`.
- **SRV-6. `change-topic` bypasses the message rate limit.** Needs decision 2.
  - Where: `controllers/socketRoomHandlers.ts` L160-L204.
  - Problem: each call enqueues a `System` message with 100 characters of user
    text into the AI context, Redis and the room. No client component calls
    it.

### Bugs: medium

- **SRV-7. Re-joining the room you are alone in orphans it.** Reproduced.
  `managers/RoomManager.ts` L72-L100 looks the room up, then leaves it (which
  deletes it), then writes to the detached object. Double-clicking a model in
  the sidebar triggers it. Fix: return early when already in that room.
- **SRV-8. Switching rooms never tells the old room.**
  `controllers/socketRoomHandlers.ts` L84-L89 only calls `socket.leave`.
  `USER_LEFT` and typing-stop are emitted on disconnect only. Fix: a shared
  `leaveRoom(context, socket, user)` for switch and disconnect.
- **SRV-9. Graceful shutdown hangs while any client is connected.**
  Reproduced. `utils/serverLifecycle.ts` L47-L56 waits on `server.close`, and
  nothing closes `io`. SIGTERM ends in SIGKILL with no metrics flush. Fix:
  `io.close()` plus a hard timeout.
- **SRV-10. Metrics go to every socket, twice to the dashboard.**
  `services/MetricsService.ts` L212-L228 emits to all sockets and then to the
  `dashboard` room, on an interval whose handle is discarded. The payload
  includes up to 200 raw provider error strings. Fix: emit to `dashboard`
  only, keep the handle, add `stop()`.
- **SRV-11. The `daily` bucket always equals `hourly`.** Reproduced.
  `services/MetricsStateStore.ts` L156-L161 counts over a day, but the history
  is pruned to one hour (L111). The client reads neither field.
- **SRV-12. Limiter and room state never expire.** Reproduced for
  `RateLimiter`. `services/RateLimiter.ts` L168-L178 stores empty arrays and
  never deletes keys. `controllers/ChatAssistantHandler.ts` L41 keeps one
  entry per room for ever. The server never tells the orchestrator when a
  room empties (ORCH-13).
- **SRV-13. Late `RECENT_MESSAGES` can overwrite the room the user moved
  to.** Suspected. `controllers/socketRoomHandlers.ts` L139-L143 sends history
  without checking the socket is still in that room.

### Bugs: low

- **SRV-14.** `services/aiOrchestrator.ts` L35-L36 and
  `services/ChatAssistantService.ts` L67-L70 parse flags by hand, so
  `AI_CHAT_SKIP_HEALTHCHECK=1` is ignored. Use `parseBooleanFlag`.
- **SRV-15.** `services/modelHealthCache.ts` L37-L38 uses `??` on an env var.
  An empty `MODEL_HEALTH_PATH=` gives the path `""`. This is the one place
  where `||` is right.
- **SRV-16.** The unanswered hand-off still posts when @Chat failed to start
  (`controllers/ChatAssistantHandler.ts` L50-L52, L208). The
  `chatAssistantService = null` writes at `app.ts` L99-L103 happen after the
  reference was passed on and change nothing. Needs decision 10.
- **SRV-17.** `/clear` reports success when the Redis delete failed
  (`services/MessageHistoryService.ts` L181-L193).
- **SRV-18.** `@Chat` matches inside other tokens
  (`services/ChatAssistantService.ts` L65): "mail bob@chat.io" triggers an
  agent run.
- **SRV-19.** Validators assume strings (`controllers/socketUtils.ts`
  L40-L89): a non-string `content` throws on `.trim()`. Username length is
  checked after trimming; message and topic length before.
- **SRV-20.** Usernames have no reserved names (`System`, `Chat`, AI display
  names). Suspected, design. Duplicate names are item 8 in
  `ui-follow-ups.md`.

Checked and found sound: every async socket handler has a try/catch;
`getClientIp` takes the rightmost public forwarded address; provider stats are
not double-counted.

### Duplication

1. **Joined-user lookup and the "please rejoin" reply** appear eight times
   across `socketMessageHandlers.ts`, `socketRoomHandlers.ts`,
   `socketCommandHandlers.ts` and `socketAdminHandlers.ts`. Extract
   `withJoinedUser(context, socket, options, fn)` to
   `controllers/socketGuards.ts`, and fold the per-handler try/catch into it.
   Apply it to the dashboard handlers (SRV-1).
2. **Three validators with one shape** (`socketUtils.ts` L40-L89): extract
   `validateText(value, { label, maxLength, pattern })` with a `typeof` check.
3. **Preview audience** is computed in two places and missing in the third
   (SRV-2).
4. **Room snapshot payload** is built four times: `socketRoomHandlers.ts`
   L98-L110 and L219-L224, `socketRecentMessages.ts` L39-L47,
   `socketBroadcastHandler.ts` L19-L24. Extract `buildRoomSnapshot`, which is
   also where `socketId` gets stripped (SRV-4).
5. **`describeError`** exists in `utils/socketErrors.ts` but is re-inlined
   about ten times.
6. **Helpers copied from `ai-configs`:** `normalizeRoomAiToken` is
   `normalizeAliasKey`; the literal `"default"` is used instead of
   `DEFAULT_ROOM_ID` in five files.
7. **Participant id** `${providerKey}_${modelKey}` is built in four places.
   Add `toParticipantId()` to `ai-configs`.
8. **`"internal_chat_assistant"`** appears in two server files and in the
   client. Export it from `ai-configs`.
9. **`MetricsService` mutators:** six methods repeat the same three lines. Add
   a private `commit()`.

### Dead code

- **Socket events with no client counterpart:** `CONNECTION_ESTABLISHED`,
  `GET_ROOM_INFO`/`ROOM_INFO`, `GET_AI_STATUS`/`AI_STATUS`, the admin events
  and `ADMIN_ACTION`, `METRICS_HISTORY`, `CHANGE_TOPIC`.
- **`SocketController`:** eleven `handleX` pass-through methods (L115-L203),
  the `chatAssistantService` and `chatAssistantMetadata` getters, and
  `triggerChatAssistant`.
- **`RoomManager`:** `getUserRoom`, `isUserInRoom`, `getUserRoomId`.
- **`MetricsService`:** `addMessageToHistory`, `pruneMessageHistory`,
  `updateMessagesPerMinute`, `resetMetrics`, and `extends EventEmitter`.
- **Fields:** `vectorStoreReachable` is never read; `contextQuestion` travels
  on the wire and into Redis and is read nowhere; `clientUrl` is only printed.
- **`app.ts`:** `express.json()` serves no route that reads a body;
  `trust proxy` is never consulted; the two `chatAssistantService = null`
  writes have no effect.
- **`utils/globalState.ts`** stores two instances on `globalThis` for routers
  that could take them directly.

### Structure

- **`handleJoinRoom`** (about 110 lines): split into
  `controllers/socketJoinHandler.ts` with `parseJoinRoomPayload`,
  `switchSocketRooms`, `describeScopeProblem` and `sendJoinHistory`.
- **`ChatAssistantHandler.trigger`** (about 125 lines): extract `shouldSkip`
  and `runAgent`; move message building to `chatAssistantMessages.ts`.
- **`socketUtils.ts`** (four concerns): split into `socketValidation.ts`,
  `rateLimitMessages.ts` and `roomScope.ts`.
- **`startServer`** in `app.ts` (about 135 lines): extract
  `startChatAssistant` and `registerShutdown`.
- **`initializeAISystem`** in `services/aiOrchestrator.ts`: extract
  `classifyInitResults` and `runBackgroundRevalidation`.
- **Magic numbers:** priorities `1000` and `800`, `50` max participants, the
  metrics intervals and Redis key strings, the hard-coded repo URL in
  `utils/formatUtils.ts` L11.

### Test gaps

- `handleJoinRoom` has no test. The "room membership on join" block in
  `socketUtils.test.ts` L132-L152 re-implements the swap locally instead of
  calling the handler.
- `handleDisconnect`, `handleTopicChange`, `handleUserTyping`, the admin
  handlers and `handleBroadcastMessage` have no tests.
- `handleUserMessage`: only quote-replies are covered.
- `MetricsService`, `MetricsStateStore`, `metricsUtils` and
  `metricsPersistence` have no tests.
- `RateLimiter`: the Redis path, the fallback and key eviction.
- `aiOrchestrator.ts` and `serverLifecycle.ts`.

---

## Client

Paths are relative to `packages/client/src`.

### Bugs

- **UI-1. Scroll tracking never attaches.** `hooks/useScrollToBottom.ts`
  L17-L30 runs its effect once while `ChatView` is not yet rendered, so the
  ref is null and "Jump to latest" never shows. Scrolling up in a busy room
  is undone by the next message. Fix: own the scroll hooks where the
  container renders. `ChatView` remounts on every join (UI-8), so a plain
  re-attach is not enough.
- **UI-2. Connection state is lost between chat and dashboard.**
  `services/SocketService.ts` L42-L53 emits status only on connect and
  disconnect, and both screens start from `connected: false`. Dashboard shows
  "Reconnecting" for ever; going back leaves the composer disabled until a
  reload. Fix: seed state from `socketService.isConnected()`, or disconnect
  when the last consumer unmounts.
- **UI-3. Guests are shown other people's private chats.** Client half of
  SRV-2. `hooks/socketEventHandlers.ts` L101-L132 never reads `roomId` on
  preview payloads. Fix: drop payloads for other rooms.
- **UI-4. A reconnect moves a private chat into the main room.** `App.tsx`
  L154-L171 rejoins `DEFAULT_ROOM_ID`, so the next message is posted
  publicly. Fix: rejoin the last room.
- **UI-5. Reconnection gives up after 5 attempts.** `SocketService.ts`
  L27-L33. A deploy longer than about 20 s kills every open tab. The
  `reconnect*` listeners are attached to the Socket, but socket.io-client 4
  emits them on the Manager. Fix: unlimited attempts with a capped delay.
- **UI-6. Rejected drafts are lost.** `components/MessageInput.tsx` L33 and
  L85-L86 clear the draft on send. The client allows 5000 characters and the
  server 1000, so a long message is rejected and gone. The same happens on
  rate limits and on unknown slash commands such as "/tmp is full". Needs
  decision 5.
- **UI-7. Logout is client-only.** `App.tsx` L223-L236 emits nothing, so the
  server keeps the socket in its room and the client keeps receiving its
  messages. Fix: disconnect and reconnect on logout, and reset room state.
- **UI-8. Every room join unmounts `ChatView`.** `hooks/useSocketEvents.ts`
  L239 sets `isAuthLoading`, which gates the whole view. The draft, reply
  target, search text and scroll position are lost. Fix: a separate
  "switching room" flag.
- **UI-9. Manual login joins twice; after a failed join every keystroke
  joins.** `App.tsx` L214-L221 writes the saved-name flag before the server
  answers, which re-runs the auto-join effect. Fix: set the flag on
  `ROOM_JOINED`, clear loading on `ERROR`.
- **UI-10. Typing indicators stick.** `hooks/useTypingSignal.ts` L34-L39
  captures a stale `isTyping` in its timeout, so the stop is never sent after
  a single change event. Typing state is also not cleared on disconnect or
  join. Fix: keep `isTyping` in a ref, and clear typing state on both events.
- **UI-11. Unlabelled multi-line code fences render as inline code.** Run and
  confirmed. `components/MarkdownCodeBlock.tsx` L59-L61 relies on
  `node.type`, which is always `"element"` in react-markdown 9. Fix: treat as
  a block when there is a language or a newline. Same file: any code span
  starting with `@` (for example `@types/node`) becomes a mention chip.
- **UI-12. The error banner never clears, and error toasts render as info.**
  `hooks/useSocketEvents.ts` L202-L208; `ToastType` has no `"error"`.
- **UI-13. Joined clients never refresh the model roster.** The server
  broadcasts `AI_PARTICIPANTS`, but only the dashboard subscribes, so a model
  dropped by the health check stays in the sidebar.
- **UI-14. Each new message remounts code blocks in every row.** Performance.
  `components/MessageList.tsx` L31-L34 creates a new mentions array per
  message, which gives the markdown `components` a new identity. Fix: stable
  mentions through context and `React.memo` on `ChatMessage`.
- **UI-15. The `localStorage` transcript uses one key for every room.**
  `hooks/useMessagePersistence.ts` L21-L35. Needs decision 13.
- **UI-16. `/clear` with trailing text still clears.** `utils/slashCommands.ts`
  L8. Needs decision 6.
- **UI-17. Stale `RECENT_MESSAGES` can overwrite the current room.**
  Suspected; client half of SRV-13. One "current room" guard in the handlers
  would also cover `NEW_MESSAGE` and typing events.
- **UI-18. Smaller defects.** The mention picker opens mid-word
  ("joe@gmail"). It stays open after send when there are zero matches. Guests
  can click models and nothing happens.

Checked and found sound: no `dangerouslySetInnerHTML`, links carry
`rel="noopener noreferrer"`, no duplicate listeners after reconnect, no state
mutation, no dynamic Tailwind classes.

Two traps to know about: `useSocket.on` keeps one callback per event, so a
second hook listening to the same event silently replaces the first; and
`SocketService.on` before `connect()` drops the listener.

### Duplication

- **Modal shell** in `LoginModal.tsx`, `SettingsModal.tsx`,
  `PromptViewerModal.tsx` and partly `ParticipantsDrawer.tsx`. Extract
  `components/ModalShell.tsx`.
- **Avatar tile** in six components. Extract one `Avatar` with a size prop.
- **Accent and icon button classes** in about eight places. Extract to
  `constants/buttonStyles.ts`.
- **AI matching by id, alias or name** is written five times:
  `hooks/usePrivateConversation.ts` L44-L51, `utils/messageSender.ts`
  L14-L47, `utils/participants.ts` L53-L65, `hooks/useParticipantTyping.ts`
  L26-L49, `utils/mentions.ts` L144-L147. Replace with one indexed lookup.
- **Preview state** duplicates `messages`, `participants` and
  `aiParticipants` plus three refs (`hooks/usePreviewState.ts`). Joined
  sockets leave the preview room, so one set of state plus `isJoined` is
  enough.
- **Mention boundary rules** live in three places that disagree:
  `utils/mentions.ts`, `utils/mentionSuggestions.ts`,
  `hooks/useMentionDetection.ts`.
- **Wire types** are declared separately on each side: the client's dashboard
  types mirror the server's `MetricsSnapshot` family, and payloads are inline
  casts. They belong in `ai-configs/src/wireTypes.ts` as typed event maps.

### Dead code

- **`components/LoginView.tsx`** and its 238-line test have no importer.
- **The favorites chain:** `FavoritesView`, `FavoriteSnippetCard`,
  `StarIcon`, `useFavorites`. Needs decision 9.
- **Socket layer:** nine wrapper callbacks in `hooks/useSocket.ts` L54-L104;
  the chat methods, `disconnect`, `reconnect` and the write-only `listeners`
  map in `SocketService.ts` L144-L213; a debug `console.log` on every
  listener registration.
- **`ThemeContext`** is provided but never consumed; the theme is prop-drilled.
- **`Message.modelName` and `Message.aiEmoji`:** the server never sends them.
- **`config/iconPaths.ts`:** five glyphs and every `classic` variant are
  unused, about half the file.
- **`PRIVATE_CONVERSATIONS_ENABLED`** is always on.
- **CSS:** the `--color-primary-*` scale, `.border-voice`, and
  `.markdown-content strong code`.

### Structure

- **Session state** (`App.tsx` with 14 `useState` and 28 props to `ChatView`;
  `useSocketEvents` with 24 options): move to a pure reducer in
  `hooks/chatSession/chatSessionReducer.ts`, wired by `useChatSession.ts` and
  exposed through `context/ChatSessionContext.tsx`. This is the largest client
  change. Do it after the handler tests exist.
- **Prop drilling:** `aiParticipants` travels six levels. A `RosterContext`
  removes it and enables the fix for UI-14.
- **`ChatView.tsx`** (250 lines): extract `ChatFooter.tsx` and
  `Transcript.tsx`, which would own the scroll hooks (UI-1).
- **`types/index.ts`** (352 lines): split into `types/chat.ts`,
  `dashboard.ts`, `ui.ts` and `icons.ts`.
- **`index.css`** (496 lines): split along the lines of the existing
  `circuit.css`.
- **`strict: false`** in the client `tsconfig.json` hides at least two type
  errors.

### Test gaps

- The scroll hooks, which is why UI-1 went unnoticed.
- Socket handlers: `PREVIEW_MESSAGE` with a `roomId`, typing start and stop,
  `ERROR`, disconnect followed by rejoin.
- The login flow: exactly one `JOIN_ROOM` on submit, logout, failed join.
- `useTypingSignal`, `usePrivateConversation`, `MarkdownCodeBlock`.

---

## Not yet audited

Done in the round of 2026-12-29; kept for what the audit was asked to look at.

`packages/ai-chat-cli`, `packages/mcp-assistant`, `packages/code-agent` (check
`git ls-files packages/code-agent` first; it may hold no tracked source), and
repo tooling (`turbo.json`, the tsconfig files, `eslint.config.js`, each
`package.json`, `scripts/`). The audit agent for this area hit a rate limit
before it started.

What is already known:

- The CLI is the oldest code and is suspected to re-implement orchestration
  that now lives in core. `conversation/CLIOrchestratorAdapter.ts` (553
  lines) builds its own AI service records with an `as unknown as` cast and
  calls `contextManager.getContextForAI(50)` with no room.
- The CLI has two tests.
- `handlers/conversationHandlers.ts` (494 lines) and `utils/argParser.ts`
  (238 lines) are the other large files.

What the audit should look for:

- **CLI:** flags that swallow the next argument, numeric flags without range
  checks, `||` where `??` is needed, a process that never exits, missing
  signal handling.
- **mcp-assistant:** a tool-use loop with no iteration cap, tool errors not
  returned to the model, unbounded tool output in context, URL validation in
  the browse tool (private and loopback addresses, non-http schemes,
  redirects), secrets reaching logs or model-visible text, races in the
  Chroma index rebuild.
- **Tooling:** dependencies listed but never imported, tsconfig options not
  inherited from `tsconfig.base.json`, turbo inputs and outputs, scripts that
  point at missing paths.
