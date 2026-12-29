import { describe, it, expect } from "bun:test";

import {
  DEFAULT_AI_PARTICIPANTS,
  PARTICIPANTS_BY_PROVIDER,
  getActiveParticipants,
} from "../src/participants.js";
import { PARTICIPANT_ORDER } from "../src/participants/order.js";
import { resolveEmoji, resolveMentionTarget } from "../src/lookups.js";

/** The participant a mention of `alias` reaches, if it names one. */
const routedTo = (alias: string) => {
  const target = resolveMentionTarget(alias).toLowerCase();
  return DEFAULT_AI_PARTICIPANTS.find((p) => p.alias.toLowerCase() === target);
};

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

  it("keeps each participant in its provider's file", () => {
    for (const [providerKey, participants] of Object.entries(
      PARTICIPANTS_BY_PROVIDER,
    )) {
      for (const { id } of participants) {
        expect(id.startsWith(`${providerKey}_`)).toBe(true);
      }
    }
  });

  it("orders participants by PARTICIPANT_ORDER, which names only real ones", () => {
    const ids = DEFAULT_AI_PARTICIPANTS.map(({ id }) => id);

    expect(new Set(PARTICIPANT_ORDER).size).toBe(PARTICIPANT_ORDER.length);
    expect(PARTICIPANT_ORDER.filter((id) => !ids.includes(id))).toEqual([]);
    expect(ids.slice(0, PARTICIPANT_ORDER.length)).toEqual([
      ...PARTICIPANT_ORDER,
    ]);
  });
});
