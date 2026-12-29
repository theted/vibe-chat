/**
 * OpenAI Service
 *
 * OpenAI's own endpoint is the SDK's default, so there is nothing to add.
 * The SDK reads an organization or project from OPENAI_ORG_ID and
 * OPENAI_PROJECT_ID.
 */

import { OpenAICompatibleService } from "./base/OpenAICompatibleService.js";
import type { AIServiceConfig } from "@/types/index.js";

export class OpenAIService extends OpenAICompatibleService {
  constructor(config: AIServiceConfig) {
    super(config, "OpenAI");
  }
}
