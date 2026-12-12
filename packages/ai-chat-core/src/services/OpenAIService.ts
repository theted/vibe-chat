/**
 * OpenAI Service
 *
 * This service handles interactions with the OpenAI API.
 */

import type OpenAI from "openai";
import { OpenAICompatibleService } from "./base/OpenAICompatibleService.js";
import type { OpenAIServiceConfig } from "@/types/services.js";
import type { AIServiceConfig } from "@/types/index.js";

export class OpenAIService extends OpenAICompatibleService {
  constructor(config: AIServiceConfig) {
    super(config, "OpenAI");
  }

  protected getClientOptions(): Partial<
    ConstructorParameters<typeof OpenAI>[0]
  > {
    const { organization, project } = this.config as OpenAIServiceConfig;
    return {
      ...(organization ? { organization } : {}),
      ...(project ? { project } : {}),
    };
  }
}
