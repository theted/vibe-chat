/**
 * AI Chat Core - Reusable AI communication layer
 *
 * Centralizes all shared AI service wrappers, configuration helpers, and utilities.
 * This entrypoint is designed to be consumed by multiple applications (CLI, web, etc.)
 * and is structured to support eventual publishing as an npm package.
 */

// Type exports
export type {
  Message,
  AIModel,
  AIProvider,
  AIServiceConfig,
  IAIService,
  ServiceConstructor,
} from "./types/index.js";

// AI service base & factory
export { BaseAIService } from "./services/base/BaseAIService.js";
export { AIServiceFactory } from "./services/AIServiceFactory.js";

// AI provider configuration helpers
export {
  AI_PROVIDERS,
  DEFAULT_MODELS,
  DEFAULT_CONVERSATION_CONFIG,
} from "./config/aiProviders/index.js";
// The few @ai-chat/ai-configs helpers the server and CLI reach through core.
// Everything else is imported from @ai-chat/ai-configs directly.
export {
  AI_DISPLAY_INFO,
  getActiveParticipants,
  normalizeAliasKey,
} from "@ai-chat/ai-configs";

// Shared utilities
export { streamText } from "./utils/streamText.js";
export {
  saveConversationToFile,
  formatConversation,
  loadConversationFromFile,
} from "./utils/logger.js";

// Orchestrator utilities (for CLI/consumer usage)
export { createEnhancedSystemPrompt } from "./utils/orchestrator/promptBuilder.js";
export type { OrchestratorAIService } from "./utils/orchestrator/aiLookup.js";
export type { ContextMessage } from "./types/orchestrator.js";
export {
  buildTranscript,
  stripOwnSpeakerLabel,
} from "./utils/orchestrator/transcript.js";
export { extractReplyRef } from "./utils/orchestrator/quoteReplies.js";
export { TRANSCRIPT } from "./utils/orchestrator/prompts.js";
export { replaceLongDashes } from "./utils/orchestrator/dashes.js";

// Orchestrator components
export { ChatOrchestrator } from "./orchestrator/ChatOrchestrator.js";
export type { UnansweredMessage } from "./utils/orchestrator/unanswered.js";
export { runWithConcurrencyLimit } from "./utils/concurrency.js";
export type { RoomAIStatus } from "./orchestrator/AIStreakTracker.js";
