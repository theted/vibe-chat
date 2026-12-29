# UI follow-ups

Ideas from the design review on 2026-10-15 (after PR #258, dashboard + mobile
redesign). Items 1-3 of that review shipped on `feat/room-roster-voices`:
"Talking" list in sidebar, AI rest notice, per-model voice colours. Rest below,
most valuable first. Tick off / delete as they land.

## 1. Done: anyone could reset the AI cap

Done 2026-12-03: the `admin-wake-ais` / `admin-sleep-ais` socket events,
along with `get-ai-status`, `get-room-info` and `change-topic`, had no UI and
were removed from the server.

## 2. Collapse long AI replies

On a phone one reply can fill the whole screen. Clamp AI messages to ~8 lines
with a "more" toggle (`ChatMessage.tsx`). Keep code blocks and quotes intact;
expanded state per message only.

## 3. Punctuation-tolerant @mentions in the client

Live example: `@Nex-N2.5-Pro` got a chip, `@nex-n2-5-pro` stayed plain text.
`findMentionMatches` (`client/src/utils/mentions.ts`) prefix-matches names
literally. Server parsing goes through `normalizeAliasKey` (drops all
punctuation), so routing probably already works. Add a core test to confirm,
then match the client on normalized text too.

## 4. Done: one join bar for guests

Done 2026-12-29: guests get one "Join to talk" bar (`JoinBar`) where the
notice and the disabled composer were. The composer only shows under it when
it holds a draft, after a refused rejoin or a logout. Left: hide the header's
join button on phones (`ChatHeader.tsx`).

## 5. Done: empty room starters

Done 2026-12-29: an empty room offers three openers (`config/roomStarters.ts`)
that go into the composer without being sent. Guests are asked to join
instead: joining remounts the chat, so a pick made before it would be lost.

## 6. Dashboard: one per-model table

Replace the 141-card "Enabled models" grid and the provider table (empty until
there's traffic) with one sortable table per model: messages, errors, mean
response time, last spoke. Filter by lab. Server already tracks per-provider
stats (`ProviderModelStats`); may need per-model keys.

## 7. Done: unreachable pages

Done 2026-12-03: `FavoritesView`, `FavoriteSnippetCard`, `StarIcon` and
`useFavorites` had no route or entry point and were deleted
(`GlassPlayground` had gone earlier).

## 8. Same name can join twice

The server lets one username join several times (e.g. two tabs), so the
People list shows duplicates and React warns about duplicate keys
(`UserParticipantsSection` keys by username). Dedupe per name server-side, or
key the list by socket/participant id.

## 9. Voice colours, if 6-8 isn't enough

Per-model hues are spread so the 8 most recent speakers stay >=38° apart; 6
always fit, usually 7-8 (`config/voices.ts`, `utils/voice.ts`). If busier
rooms need more, add lightness as a second channel (needs `--voice-l` offset
in `index.css`). Greens/teals look closer in the light theme (sRGB gamut
clipping at L 50%), so check there first.
