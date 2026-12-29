/**
 * OpenRouter-Compatible Service Base Class
 *
 * Shared implementation for providers accessed via OpenRouter's OpenAI-compatible API.
 */

import { OpenAICompatibleService } from "./OpenAICompatibleService.js";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_OPENROUTER_APP_NAME = "AI Chat Application";

export class OpenRouterCompatibleService extends OpenAICompatibleService {
  protected getBaseURL(): string {
    return OPENROUTER_BASE_URL;
  }

  /**
   * OpenRouter's optional app attribution. The referer is sent only when
   * OPENROUTER_APP_URL names the app: a made-up default (it used to be
   * http://localhost:3000) attributed production traffic to nobody.
   */
  protected getDefaultHeaders(): Record<string, string> {
    const appUrl = process.env.OPENROUTER_APP_URL?.trim();
    const appName = process.env.OPENROUTER_APP_NAME?.trim();
    return {
      ...(appUrl ? { "HTTP-Referer": appUrl } : {}),
      "X-Title": appName || DEFAULT_OPENROUTER_APP_NAME,
    };
  }
}
