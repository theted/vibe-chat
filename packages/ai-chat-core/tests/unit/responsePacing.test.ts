/**
 * Reply pacing with the default delays (issue #325): rooms got chattier, but
 * replies must stay staggered - AIs never all answer at once, and never
 * answer each other instantly.
 */

import { describe, expect, it, spyOn } from "bun:test";
import {
  DEFAULTS,
  FADE_OUT,
  TIMING,
  TRAIT_DEFAULTS,
} from "@/orchestrator/constants.js";
import { resolveOrchestratorOptions } from "@/orchestrator/orchestratorOptions.js";
import { calculateResponseDelay } from "@/utils/orchestrator/responseScheduling.js";
import {
  makeTestScheduler,
  roomMessage,
} from "../helpers/schedulerTestUtils.js";

const SAMPLES = 2_000;
const SEED = 325;
const NOW = 1_000_000;
// An AI answering another AI never starts sooner than this, whatever its tempo
const MIN_AI_TO_AI_REPLY_MS = 4_000;

const { delays: DEFAULT_DELAYS } = resolveOrchestratorOptions();

/** mulberry32: a seeded Math.random stand-in, so failures reproduce. */
const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};

/** Run with Math.random (and optionally Date.now) stubbed, then restore. */
const withStubs = <T>(random: () => number, run: () => T, now?: number): T => {
  const randomSpy = spyOn(Math, "random").mockImplementation(random);
  const nowSpy =
    now === undefined ? null : spyOn(Date, "now").mockReturnValue(now);
  try {
    return run();
  } finally {
    randomSpy.mockRestore();
    nowSpy?.mockRestore();
  }
};

const sampleDelays = (
  options: Partial<Parameters<typeof calculateResponseDelay>[0]>,
) =>
  withStubs(seededRandom(SEED), () =>
    Array.from({ length: SAMPLES }, () =>
      calculateResponseDelay({ index: 0, ...DEFAULT_DELAYS, ...options }),
    ),
  );

describe("default pacing", () => {
  // Pinned so a later tweak is a deliberate choice, not drift
  it.each([
    ["MIN_USER_RESPONSE_DELAY", DEFAULTS.MIN_USER_RESPONSE_DELAY, 3_000],
    ["MAX_USER_RESPONSE_DELAY", DEFAULTS.MAX_USER_RESPONSE_DELAY, 15_000],
    ["MIN_BACKGROUND_DELAY", DEFAULTS.MIN_BACKGROUND_DELAY, 15_000],
    ["MAX_BACKGROUND_DELAY", DEFAULTS.MAX_BACKGROUND_DELAY, 50_000],
    ["MIN_DELAY_BETWEEN_AI", DEFAULTS.MIN_DELAY_BETWEEN_AI, 4_000],
    ["MAX_DELAY_BETWEEN_AI", DEFAULTS.MAX_DELAY_BETWEEN_AI, 12_000],
    ["MIN_FIRST_RESPONDER_DELAY", DEFAULTS.MIN_FIRST_RESPONDER_DELAY, 2_000],
    ["MAX_FIRST_RESPONDER_DELAY", DEFAULTS.MAX_FIRST_RESPONDER_DELAY, 3_500],
    ["TYPING_AWARENESS_DELAY", TIMING.TYPING_AWARENESS_DELAY, 1_500],
    ["FADE_OUT.MAX_DELAY_STRETCH", FADE_OUT.MAX_DELAY_STRETCH, 1.5],
  ])("%s is %p", (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });

  it("the orchestrator picks the default delays up", () => {
    expect(DEFAULT_DELAYS).toEqual({
      minUserResponseDelay: DEFAULTS.MIN_USER_RESPONSE_DELAY,
      maxUserResponseDelay: DEFAULTS.MAX_USER_RESPONSE_DELAY,
      minBackgroundDelay: DEFAULTS.MIN_BACKGROUND_DELAY,
      maxBackgroundDelay: DEFAULTS.MAX_BACKGROUND_DELAY,
      minDelayBetweenAI: DEFAULTS.MIN_DELAY_BETWEEN_AI,
      maxDelayBetweenAI: DEFAULTS.MAX_DELAY_BETWEEN_AI,
    });
  });
});

describe("replies to a person", () => {
  it("the first responder answers within the first-responder band", () => {
    const delays = sampleDelays({ index: 0, isUserResponse: true });

    expect(Math.min(...delays)).toBeGreaterThanOrEqual(
      DEFAULTS.MIN_FIRST_RESPONDER_DELAY,
    );
    expect(Math.max(...delays)).toBeLessThanOrEqual(
      DEFAULTS.MAX_FIRST_RESPONDER_DELAY,
    );
  });

  it("the second responder is never scheduled before the slowest first responder", () => {
    const first = sampleDelays({ index: 0, isUserResponse: true });
    const second = sampleDelays({ index: 1, isUserResponse: true });

    // Worst case: the second AI has the fastest tempo, the first the slowest
    expect(Math.min(...second) * TRAIT_DEFAULTS.MIN_TEMPO).toBeGreaterThan(
      Math.max(...first) * TRAIT_DEFAULTS.MAX_TEMPO,
    );
  });

  it.each([1, 2, 3])(
    "responder #%p waits at least one minimum stagger per place in line",
    (index) => {
      const delays = sampleDelays({ index, isUserResponse: true });

      expect(Math.min(...delays)).toBeGreaterThanOrEqual(
        DEFAULTS.MIN_USER_RESPONSE_DELAY +
          index * DEFAULTS.MIN_DELAY_BETWEEN_AI,
      );
    },
  );
});

describe("replies to another AI", () => {
  it("an AI answering another AI's @mention never starts instantly", () => {
    const delays = sampleDelays({ isUserResponse: false, isMentioned: true });
    const floor =
      DEFAULTS.MIN_BACKGROUND_DELAY * TIMING.MENTIONED_DELAY_MULTIPLIER;

    expect(Math.min(...delays)).toBeGreaterThanOrEqual(floor);
    expect(floor * TRAIT_DEFAULTS.MIN_TEMPO).toBeGreaterThanOrEqual(
      MIN_AI_TO_AI_REPLY_MS,
    );
  });

  it("background chatter keeps at least the minimum background delay", () => {
    const delays = sampleDelays({ isUserResponse: false });

    expect(Math.min(...delays)).toBeGreaterThanOrEqual(
      DEFAULTS.MIN_BACKGROUND_DELAY,
    );
  });
});

describe("typing awareness", () => {
  // Every random draw is 0.5, so two schedules differ only by who is typing
  const mentionReplyDelay = (generating: string[]) =>
    withStubs(
      () => 0.5,
      () => {
        const { scheduler, services, pending } = makeTestScheduler();
        generating.forEach((aiId) => {
          services.get(aiId)!.isGenerating = true;
        });

        scheduler.scheduleMentionReplies(
          "default",
          roomMessage({
            senderType: "ai",
            aiId: "AI_ONE",
            mentionsNormalized: ["aithree"],
          }),
        );

        expect(pending.map((reply) => reply.aiId)).toEqual(["AI_THREE"]);
        return pending[0].scheduledTime - NOW;
      },
      NOW,
    );

  it("doesn't count the AI whose message is being posted as typing", () => {
    // AI_ONE stays flagged as generating while its own message is delivered
    expect(mentionReplyDelay(["AI_ONE"])).toBe(mentionReplyDelay([]));
  });

  it("still waits for another AI that is typing", () => {
    expect(mentionReplyDelay(["AI_ONE", "AI_TWO"])).toBe(
      mentionReplyDelay([]) + TIMING.TYPING_AWARENESS_DELAY,
    );
  });
});
