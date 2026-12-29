/**
 * Orchestrator Test Utilities
 *
 * Reusable helpers for testing ChatOrchestrator timing behavior with
 * mocked AI services and fake timers (@sinonjs/fake-timers).
 *
 * Key concepts:
 * - MockAIService: Tracks call count and responds instantly (no real API calls)
 * - createTestOrchestrator(): an orchestrator with N mock AIs, plus the
 *   events it emits, collected for assertions
 * - Fake clock: Replaces setTimeout, clearTimeout, Date.now so tests control time
 * - tickUntil(): Advance fake clock in steps until a condition is met
 * - Each test AI uses a unique providerKey+modelKey so the orchestrator
 *   generates distinct aiIds (format: `${providerKey}_${modelKey}`)
 *
 * Always call orchestrator.cleanup() in afterEach, then clock.uninstall().
 */

import {
  AI_PROVIDERS,
  AIServiceFactory,
  BaseAIService,
  ChatOrchestrator,
  type AIServiceConfig,
  type Message,
} from "@ai-chat/core";
import type { ServiceConstructor } from "@ai-chat/core";
import FakeTimers from "@sinonjs/fake-timers";

// ---------------------------------------------------------------------------
// Fake Clock Helpers
// ---------------------------------------------------------------------------

/**
 * Install a fake clock that replaces setTimeout, clearTimeout, and Date.
 * Must be called BEFORE creating the orchestrator so all timers are captured.
 */
export const installFakeClock = (): FakeTimers.InstalledClock =>
  FakeTimers.install({
    toFake: ["setTimeout", "clearTimeout", "Date"],
  });

/**
 * Advance the fake clock in steps until a condition is met.
 * Replaces polling-based waitFor() — deterministic and instant.
 */
export const tickUntil = async (
  clock: FakeTimers.InstalledClock,
  condition: () => boolean,
  maxMs = 10_000,
  stepMs = 50,
): Promise<void> => {
  let elapsed = 0;
  while (!condition() && elapsed < maxMs) {
    await clock.tickAsync(stepMs);
    elapsed += stepMs;
  }
  if (!condition()) {
    throw new Error(
      `tickUntil: condition not met after ${maxMs}ms of fake time`,
    );
  }
};

/**
 * Advance the fake clock until a room reaches the expected sleep state.
 */
export const tickUntilSleep = async (
  clock: FakeTimers.InstalledClock,
  orchestrator: ChatOrchestrator,
  expected: boolean,
  roomId = "default",
  maxMs = 300_000,
): Promise<void> => {
  await tickUntil(
    clock,
    () => orchestrator.getRoomAIStatus(roomId).isAsleep === expected,
    maxMs,
  );
};

// ---------------------------------------------------------------------------
// Mock AI Service
// ---------------------------------------------------------------------------

export class MockAIService extends BaseAIService {
  responseCount = 0;
  lastPrompt: Message[] = [];

  constructor(config: AIServiceConfig) {
    super(config, "MockAIService");
  }

  protected async performInitialization(): Promise<void> {
    return;
  }

  protected async performGenerateResponse(
    messages: Message[],
  ): Promise<{ content: string }> {
    this.responseCount++;
    this.lastPrompt = messages;
    // Short on purpose: the simulated typing hold grows with reply length
    return { content: `Mock response #${this.responseCount}` };
  }

  protected async performHealthCheck(): Promise<boolean> {
    return true;
  }
}

// ---------------------------------------------------------------------------
// Build pool of unique provider+model combos for multi-AI tests
// ---------------------------------------------------------------------------

const allSlots = Object.entries(AI_PROVIDERS).flatMap(
  ([providerKey, { models }]) =>
    Object.keys(models).map((modelKey) => ({ providerKey, modelKey })),
);

/** `count` provider+model pairs, each a distinct AI to the orchestrator. */
export const mockAISlots = (count: number) => {
  if (count > allSlots.length) {
    throw new Error(
      `Requested ${count} AIs but only ${allSlots.length} unique provider/model combos available.`,
    );
  }
  return allSlots.slice(0, count);
};

// ---------------------------------------------------------------------------
// Service Registry Helpers
// ---------------------------------------------------------------------------

/**
 * Override the service registry so ALL provider names resolve to `Service`
 * (MockAIService unless a test brings its own).
 * Also sets fake API keys for every provider's env var.
 * Returns a cleanup function to restore original state.
 */
export const installMockRegistry = (
  Service: ServiceConstructor = MockAIService,
): (() => void) => {
  const previous = AIServiceFactory.__getServiceRegistryForTesting();

  // Build registry override: every provider name -> Service
  const mockRegistry: Record<string, ServiceConstructor> = { ...previous };
  const envBackup = new Map<string, string | undefined>();

  for (const [, providerConfig] of Object.entries(AI_PROVIDERS)) {
    mockRegistry[providerConfig.name] = Service;
    const envKey = providerConfig.apiKeyEnvVar;
    if (!envBackup.has(envKey)) {
      envBackup.set(envKey, process.env[envKey]);
      process.env[envKey] = "test-key";
    }
  }

  AIServiceFactory.__setServiceRegistryForTesting(mockRegistry);

  return () => {
    for (const [envKey, previousValue] of envBackup.entries()) {
      if (previousValue === undefined) {
        delete process.env[envKey];
      } else {
        process.env[envKey] = previousValue;
      }
    }
    if (previous) {
      AIServiceFactory.__setServiceRegistryForTesting(previous);
    }
  };
};

// ---------------------------------------------------------------------------
// Event Collector
// ---------------------------------------------------------------------------

export type CollectedEvents = {
  aiResponses: Array<Record<string, unknown>>;
  sleepEvents: Array<Record<string, unknown>>;
  wakeEvents: Array<Record<string, unknown>>;
  generatingStart: Array<Record<string, unknown>>;
};

const createEventCollector = (
  orchestrator: ChatOrchestrator,
): CollectedEvents => {
  const events: CollectedEvents = {
    aiResponses: [],
    sleepEvents: [],
    wakeEvents: [],
    generatingStart: [],
  };

  orchestrator.on("ai-response", (data) => events.aiResponses.push(data));
  orchestrator.on("ais-sleeping", (data) => events.sleepEvents.push(data));
  orchestrator.on("ais-awakened", () =>
    events.wakeEvents.push({ time: Date.now() }),
  );
  orchestrator.on("ai-generating-start", (data) =>
    events.generatingStart.push(data),
  );

  return events;
};

/** Empty a collector in place, to assert on what happens after a point. */
export const resetEventCollector = (events: CollectedEvents): void => {
  Object.values(events).forEach((list) => {
    list.length = 0;
  });
};

// ---------------------------------------------------------------------------
// Orchestrator Factory
// ---------------------------------------------------------------------------

/** Background delays so long that background chatter never interferes. */
export const NO_BACKGROUND = {
  minBackgroundDelay: 10_000_000,
  maxBackgroundDelay: 10_000_000,
};

type TimingTestConfig = {
  aiCount?: number;
  maxAIMessages?: number;
  maxConcurrentResponses?: number;
  minUserResponseDelay?: number;
  maxUserResponseDelay?: number;
  minBackgroundDelay?: number;
  maxBackgroundDelay?: number;
  minDelayBetweenAI?: number;
  maxDelayBetweenAI?: number;
};

/**
 * Create an orchestrator with N mock AIs (MockAI-0, MockAI-1, ...), each with
 * a unique providerKey+modelKey, and collect the events it emits.
 * Default delays are very short (10-50ms) to keep tests fast.
 */
export const createTestOrchestrator = async (config: TimingTestConfig = {}) => {
  const {
    aiCount = 3,
    maxAIMessages = 10,
    maxConcurrentResponses = 2,
    minUserResponseDelay = 10,
    maxUserResponseDelay = 30,
    minBackgroundDelay = 50,
    maxBackgroundDelay = 80,
    minDelayBetweenAI = 5,
    maxDelayBetweenAI = 15,
  } = config;

  const orchestrator = new ChatOrchestrator({
    maxAIMessages,
    maxConcurrentResponses,
    minUserResponseDelay,
    maxUserResponseDelay,
    minBackgroundDelay,
    maxBackgroundDelay,
    minDelayBetweenAI,
    maxDelayBetweenAI,
  });

  await orchestrator.initializeAIs(
    mockAISlots(aiCount).map((slot, i) => ({
      ...slot,
      displayName: `MockAI-${i}`,
      alias: `MockAI-${i}`,
    })),
  );

  // The constructor calls startBackgroundConversation() before AIs are
  // initialized, causing it to schedule a 30s retry (SLEEP_RETRY_INTERVAL).
  // Restart it now so the background timer uses the actual configured delays.
  orchestrator.stopBackgroundConversation();
  orchestrator.startBackgroundConversation();

  return { orchestrator, events: createEventCollector(orchestrator) };
};

/** One of createTestOrchestrator's AIs, by its display name ("MockAI-2"). */
export const findMockAI = (
  orchestrator: ChatOrchestrator,
  displayName: string,
) => {
  const ai = [...orchestrator.aiServices.values()].find(
    <T extends { id?: string; displayName?: string }>(
      candidate: T,
    ): candidate is T & { id: string } =>
      candidate.displayName === displayName && candidate.id !== undefined,
  );
  if (!ai) throw new Error(`No AI named ${displayName}`);
  return ai;
};

// ---------------------------------------------------------------------------
// Message Simulation
// ---------------------------------------------------------------------------

export const simulateUserMessage = (
  orchestrator: ChatOrchestrator,
  roomId: string,
  content: string,
  sender = "TestUser",
) => {
  orchestrator.addMessage({
    sender,
    content,
    senderType: "user",
    roomId,
    role: "user",
  });
};
