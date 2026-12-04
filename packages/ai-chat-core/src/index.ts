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
  ChatFormattingOptions,
  OpenAIMessage,
  IAIService,
  ServiceConstructor,
} from "./types/index.js";

// AI Service base & factory
export { BaseAIService } from "./services/base/BaseAIService.js";
export { AIServiceFactory } from "./services/AIServiceFactory.js";

// Individual provider services (only providers with custom logic have
// dedicated classes; the rest are data-driven entries in AIServiceFactory)
export { OpenAIService } from "./services/OpenAIService.js";
export { AnthropicService } from "./services/AnthropicService.js";
export { ZaiService } from "./services/ZaiService.js";
export { OpenAICompatibleService } from "./services/base/OpenAICompatibleService.js";
export { OpenRouterCompatibleService } from "./services/base/OpenRouterCompatibleService.js";

// AI provider configuration helpers
export {
  AI_PROVIDERS,
  DEFAULT_MODELS,
  DEFAULT_CONVERSATION_CONFIG,
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
  SHORT_RESPONSE_MAX_TOKENS,
} from "./config/aiProviders/index.js";
// The few @ai-chat/ai-configs helpers the server and CLI reach through core.
// Everything else is imported from @ai-chat/ai-configs directly.
export {
  AI_DISPLAY_INFO,
  getActiveParticipants,
  normalizeAliasKey,
  type AiDisplayInfo,
  type AiDisplayInfoMap,
} from "@ai-chat/ai-configs";

// Shared utilities
export { mapToOpenAIChat } from "./utils/aiFormatting.js";
export { streamText } from "./utils/streamText.js";
export {
  ensureDirectoryExists,
  saveConversationToFile,
  formatConversation,
  loadConversationFromFile,
} from "./utils/logger.js";

// Orchestrator utilities (for CLI/consumer usage)
export {
  createEnhancedSystemPrompt,
  type ChatAssistantPromptInfo,
} from "./utils/orchestrator/promptBuilder.js";
export { replaceLongDashes } from "./utils/orchestrator/dashes.js";

// Orchestrator components
export { ChatOrchestrator } from "./orchestrator/ChatOrchestrator.js";
export type {
  UnansweredMessage,
  UnansweredReason,
} from "./utils/orchestrator/unanswered.js";
export { runWithConcurrencyLimit } from "./utils/concurrency.js";
export { resolveServiceTimeout, runWithTimeout } from "./utils/timeout.js";
export type { ModelInitResult } from "./orchestrator/AIRegistry.js";
export type { RoomAIStatus } from "./orchestrator/AIStreakTracker.js";
export type { PromptRecord } from "./orchestrator/PromptLog.js";
export { ContextManager } from "./orchestrator/ContextManager.js";
