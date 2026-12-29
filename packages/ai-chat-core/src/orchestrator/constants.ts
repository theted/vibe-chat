/**
 * ChatOrchestrator constants and configuration values: the tuning numbers.
 * The text models are prompted with lives in utils/orchestrator/prompts.ts
 * and is re-exported here.
 */

export {
  RESPONSE_ENERGY_INSTRUCTIONS,
  STRATEGY_INSTRUCTIONS,
  SYSTEM_PROMPT,
  TRANSCRIPT,
} from "@/utils/orchestrator/prompts.js";

// Default configuration values
export const DEFAULTS = {
  MAX_MESSAGES: 100,
  // Hard cap on AI messages in one room between two human messages. Every
  // AI message counts, @Chat's included; at the cap the room goes quiet
  // until a person posts there again.
  MAX_AI_MESSAGES: 10,
  MAX_CONCURRENT_RESPONSES: 2, // Hard limit on simultaneous AI responses
  // Reply pacing. Shortened by about a third in issue #325 (rooms felt
  // slow), not more: deep threads still need some room between replies.
  MIN_USER_RESPONSE_DELAY: 3000, // 3 seconds - delay before AI responds to user
  MAX_USER_RESPONSE_DELAY: 15000, // 15 seconds
  // The background band also sets the background tick interval and, scaled
  // by TIMING.MENTIONED_DELAY_MULTIPLIER, how long an AI waits before
  // answering another AI's @mention - most of a busy room's gaps
  MIN_BACKGROUND_DELAY: 15000, // 15 seconds - delay for background Vibe chatter
  MAX_BACKGROUND_DELAY: 50000, // 50 seconds
  MIN_DELAY_BETWEEN_AI: 4000, // 4 seconds - stagger between AI responses
  MAX_DELAY_BETWEEN_AI: 12000, // 12 seconds
  // First AI responder delay - gives conversation breathing room. Kept below
  // (MIN_USER_RESPONSE_DELAY + MIN_DELAY_BETWEEN_AI) even after tempo, so the
  // second responder is never scheduled ahead of the first.
  MIN_FIRST_RESPONDER_DELAY: 2000, // 2 seconds
  MAX_FIRST_RESPONDER_DELAY: 3500, // 3.5 seconds
} as const;

// Broker delivery order: higher goes first. A person's message is never
// queued behind AI replies, and replies to people go before background chatter.
export const MESSAGE_PRIORITY = {
  USER: 1000,
  AI_USER_RESPONSE: 500,
  AI_BACKGROUND: 0,
} as const;

// Context and message limits
export const CONTEXT_LIMITS = {
  AI_CONTEXT_SIZE: 50, // Messages to include in AI context
  RECENT_MESSAGES_FOR_STRATEGY: 8, // Messages to analyze for interaction strategy
  MAX_SENTENCES: 15, // Max sentences in AI response
  QUOTE_EXCERPT_LENGTH: 140, // Max chars when quoting a message back in instructions
} as const;

// Quote-replies (utils/orchestrator/quoteReplies.ts)
export const QUOTE_REPLY = {
  EXCERPT_LENGTH: 280, // Chars of the quoted message a reply keeps as its snapshot
} as const;

// The prompt behind each AI's latest reply per room, for /debug
// (orchestrator/PromptLog.ts). A record holds a whole context window.
export const PROMPT_LOG = {
  MAX_RECORDS: 100,
} as const;

// Rolling digest of messages evicted from the context window, so AIs can
// still reference things said before the sliding window cut-off
export const CONVERSATION_DIGEST = {
  MAX_ENTRIES: 40, // One-line entries kept before the oldest are dropped
  EXCERPT_LENGTH: 90, // Max chars per digest line
} as const;

// Timing thresholds
export const TIMING = {
  SILENCE_TIMEOUT: 120000, // 2 minutes - stop background messages after this
  SLEEP_RETRY_INTERVAL: 30000, // 30 seconds - retry interval when AIs are asleep
  MENTIONED_DELAY_MULTIPLIER: 0.35, // Respond faster when mentioned
  MIN_MENTIONED_DELAY: 400, // Minimum delay for mentioned AIs
  MIN_BACKGROUND_TICK_MS: 10, // Shortest gap between two background ticks
  TYPING_AWARENESS_DELAY: 1500, // Additional delay per typing AI (ms)
  TYPING_AWARENESS_MAX_MULTIPLIER: 3.0, // Max multiplier when AIs are typing
  TYPING_AWARENESS_STEP: 0.5, // Base-delay multiplier added per typing AI
  TYPING_AWARENESS_JITTER_MIN: 0.8, // Typing-awareness delay varies from 80%...
  TYPING_AWARENESS_JITTER_SPREAD: 0.4, // ...to 120%
} as const;

// Interaction strategy weights
export const STRATEGY_WEIGHTS = {
  AGREE_AND_EXPAND: 0.3,
  CHALLENGE_AND_DEBATE: 0.25,
  REDIRECT_TOPIC: 0.15,
  ASK_QUESTION: 0.2,
  DIRECT_RESPONSE: 0.1,
} as const;

// Weight adjustments for different contexts
export const STRATEGY_ADJUSTMENTS = {
  AI_MESSAGE_BACKGROUND_CHALLENGE: 0.2, // Increase challenge weight for AI-to-AI
  AI_MESSAGE_BACKGROUND_AGREE: 0.15, // Increase agree weight for AI-to-AI
  MANY_AI_MESSAGES_REDIRECT: 0.1, // Increase redirect when many AI messages
  MANY_AI_MESSAGES_QUESTION: 0.1, // Increase questions when many AI messages
  MANY_AI_MESSAGES_THRESHOLD: 3, // Threshold for "many" AI messages
} as const;

// Mention behavior
export const MENTION_CONFIG = {
  RANDOM_MENTION_PROBABILITY: 0.35, // 35% chance to mention when not directly mentioned
} as const;

// Response energy - varies message length per response so the chat isn't a
// uniform stream of 1-3 sentence replies
export const RESPONSE_ENERGY_WEIGHTS = {
  terse: 0.25,
  normal: 0.6,
  expansive: 0.15,
} as const;

export type ResponseEnergy = keyof typeof RESPONSE_ENERGY_WEIGHTS;

export const MENTION_LIMITS = {
  MAX_UNIQUE_PER_RESPONSE: 2,
} as const;

// Responder selection
export const RESPONDER_CONFIG = {
  USER_RESPONSE_MAX_MULTIPLIER: 0.3, // Max 30% of AIs respond to user (reduced from 45%)
  USER_RESPONSE_MIN_BASE: 1, // At least 1 AI responds to user
  USER_RESPONSE_MIN_COUNT: 1, // Minimum max responders for user messages (reduced from 2)
  // Absolute caps: with dozens of models loaded, 30% of the room would spend
  // the whole MAX_AI_MESSAGES budget on one human message
  USER_RESPONSE_MAX_COUNT: 3,
  BACKGROUND_MAX_MULTIPLIER: 0.25, // Max 25% of AIs in background conversation
  BACKGROUND_MIN_BASE: 0, // Background can have 0 responders
  BACKGROUND_MIN_COUNT: 1, // Minimum max responders for background
  BACKGROUND_MAX_COUNT: 2,
} as const;

// A private group's cast is a handful of models, so a share of the room would
// round down to a single responder - answer like a lively main room instead
export const PRIVATE_GROUP_RESPONDERS = {
  MIN: 1,
  MAX: 3,
} as const;

// Delay calculation
export const DELAY_CALC = {
  CATCH_UP_MULTIPLIER: 1500, // Randomness multiplier for catch-up delay
  CATCH_UP_POWER: 2, // Power function for catch-up delay
} as const;

// Heavy-tailed (log-normal) delay sampling - most replies land early in the
// [min, max] band with occasional stragglers, instead of an even spread
export const DELAY_DISTRIBUTION = {
  SIGMA: 0.6, // Log-normal shape; higher = more variance
  MEDIAN_BAND_POSITION: 0.35, // Median delay lands ~35% into the band
  MAX_OVERSHOOT: 1.5, // Rare stragglers may exceed max by up to 50%
} as const;

// Simulated typing after generation - message is held while the typing
// indicator stays visible, proportional to response length
export const TYPING_SIMULATION = {
  CHARS_PER_SECOND: 40,
  MIN_HOLD_MS: 600,
  MAX_HOLD_MS: 4000,
} as const;

// Per-AI temperament defaults. AIs without explicit traits in participant
// config get stable values hashed from their id within these bands, so every
// AI has a slightly different feel without hand-tuning each one.
export const TRAIT_DEFAULTS = {
  MIN_TEMPO: 0.8, // Fastest derived delay multiplier
  MAX_TEMPO: 1.3, // Slowest derived delay multiplier
  MIN_CHATTINESS: 0.7, // Least talkative derived selection weight
  MAX_CHATTINESS: 1.4, // Most talkative derived selection weight
} as const;

// Fade-out sleep - instead of a hard stop at maxAIMessages, background
// chatter gets sparser and slower as the message budget runs out
export const FADE_OUT = {
  START_RATIO: 0.6, // Fatigue level where fading begins
  MIN_RESPONSE_PROBABILITY: 0.25, // Response chance at full fatigue
  // Delay multiplier at full fatigue. The skipped rounds above already make
  // the room trail off; stretching 2x on top mostly added dead air (#325).
  MAX_DELAY_STRETCH: 1.5,
  WIND_DOWN_RATIO: 0.8, // Fatigue level where prompts start winding down
} as const;

// Silence-aware reopening - occasionally have one AI reopen a room that has
// gone quiet past the silence timeout, instead of staying silent forever
export const REOPENING = {
  PROBABILITY_PER_TICK: 0.2, // Chance per background tick during silence
  MAX_SILENCE_MS: 30 * 60_000, // Give up reopening after this much silence
  MIN_DELAY_MS: 3000, // Reopener responds fairly promptly...
  MAX_DELAY_MS: 15000, // ...the room is already quiet
} as const;

// Dead-air recovery (issue #311): when a person's message gets no AI reply at
// all (the mentioned model failed or timed out, a handle matched nobody, or
// nobody picked it up), @Chat hands it to one AI. It only fires once nothing
// is queued, generating or held for the room, so busy rooms never see it.
export const UNANSWERED = {
  QUIET_MS: 60_000, // How long a person's message may go unanswered
  RECHECK_MS: 10_000, // Look again this often while replies are still pending
  ROOM_COOLDOWN_MS: 5 * 60_000, // At most one hand-off per room per window
} as const;

// Send times in the transcript (issue #295). One fixed zone so every model
// and every room reads the same clock; the label names it explicitly.
export const TRANSCRIPT_TIME = {
  ZONE: "UTC",
} as const;
