/**
 * Fakes for unit tests that drive a real ChatOrchestrator on real timers,
 * with no provider registry: an AI whose reply the test controls, a
 * person's message, and the small waits and gates such tests need.
 */

import type { ChatOrchestrator } from "@/orchestrator/ChatOrchestrator.js";
import type { IAIService } from "@/types/index.js";
import type { ContextMessage } from "@/types/orchestrator.js";

export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** A promise that only settles when the test releases it. */
export const createGate = <T = void>() => {
  let release: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

type FakeAIOptions = {
  /** What the model answers; may wait, or throw like a failing provider. */
  reply?: () => string | Promise<string>;
  /** The service's own call timeout in ms (see resolveServiceTimeout). */
  timeout?: number;
};

/**
 * Register an AI the way AIRegistry would, minus the provider: its alias is
 * its lower-cased id, and it answers with `reply` ("Hi." by default).
 */
export const addFakeAI = (
  orchestrator: ChatOrchestrator,
  id: string,
  { reply = () => "Hi.", timeout }: FakeAIOptions = {},
): void => {
  const service: IAIService = {
    config: {
      provider: { name: id, apiKeyEnvVar: "FAKE_AI_KEY" },
      model: { id: `${id}-model` },
      timeout,
    },
    name: id,
    initialize: async () => undefined,
    generateResponse: async () => ({ content: await reply() }),
    isConfigured: () => true,
    getName: () => id,
    getModel: () => `${id}-model`,
    validateConfiguration: async () => true,
  };
  orchestrator.aiServices.set(id, {
    id,
    name: id,
    displayName: id,
    alias: id.toLowerCase(),
    normalizedAlias: id.toLowerCase().replace(/[^a-z0-9]/g, ""),
    isActive: true,
    service,
  });
  orchestrator.activeAIs.push(id);
};

/** A message from a person, as the server hands it to the orchestrator. */
export const fromPerson = (
  content: string,
  extra: Partial<ContextMessage> = {},
): ContextMessage => ({
  sender: "Ada",
  displayName: "Ada",
  senderType: "user",
  content,
  roomId: "default",
  ...extra,
});

/**
 * A person's message that schedules no replies (as when @Chat takes it), for
 * tests that generate replies directly.
 */
export const fromPersonUnanswered = (
  content: string,
  roomId = "default",
): ContextMessage => fromPerson(content, { roomId, suppressAIResponses: true });
