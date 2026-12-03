/**
 * Zai Service
 *
 * Z.ai speaks the OpenAI chat-completions format. Its endpoint can be moved
 * with Z_BASE_URL (or ZAI_BASE_URL) without a config change.
 */

import { OpenAICompatibleService } from "./base/OpenAICompatibleService.js";
import { PROVIDER_BASE_URLS } from "@/config/aiProviders/constants.js";
import type { AIServiceConfig } from "@/types/index.js";

export class ZaiService extends OpenAICompatibleService {
  constructor(config: AIServiceConfig) {
    super(config, "Zai");
  }

  protected getBaseURL(): string {
    return (
      process.env.Z_BASE_URL ||
      process.env.ZAI_BASE_URL ||
      super.getBaseURL() ||
      PROVIDER_BASE_URLS.ZAI
    );
  }
}
