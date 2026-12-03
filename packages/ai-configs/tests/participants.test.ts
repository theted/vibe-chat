import { describe, it, expect } from "bun:test";

import {
  DEFAULT_AI_PARTICIPANTS,
  getActiveParticipants,
  getParticipantByAlias,
} from "../src/participants.js";
import { resolveEmoji, resolveMentionTarget } from "../src/lookups.js";

/** The participant a mention of `alias` reaches, if it names one. */
const routedTo = (alias: string) =>
  getParticipantByAlias(resolveMentionTarget(alias));

describe("participants", () => {
  it("uses unique ids and aliases", () => {
    const ids = new Set<string>();
    const aliases = new Set<string>();

    for (const participant of DEFAULT_AI_PARTICIPANTS) {
      expect(ids.has(participant.id)).toBe(false);
      expect(aliases.has(participant.alias)).toBe(false);
      ids.add(participant.id);
      aliases.add(participant.alias);
    }
  });

  // A parked model's alias may point at its successor; it then shows the
  // successor's emoji, as everywhere else the emoji follows routing
  it("shows the emoji of the model an alias reaches", () => {
    for (const participant of DEFAULT_AI_PARTICIPANTS) {
      const target = routedTo(participant.alias) ?? participant;
      expect(resolveEmoji(participant.alias)).toBe(target.emoji);
    }
  });

  it("never hands an active model's own alias to another model", () => {
    for (const participant of getActiveParticipants()) {
      expect(routedTo(participant.alias)?.id ?? participant.id).toBe(
        participant.id,
      );
    }
  });
});
