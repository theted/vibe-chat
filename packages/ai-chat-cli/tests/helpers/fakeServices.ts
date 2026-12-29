/**
 * Preloaded into the CLI process by runCli: replaces every AI service with a
 * scripted fake, so the real entry point runs without network or API keys.
 *
 * FAKE_AI_REPLIES  JSON array of replies in call order ("throw:<message>"
 *                  fails that call); later calls answer "Reply <n>."
 * FAKE_AI_CALLS    file that gets one JSON line per call
 * FAKE_AI_MISSING_KEY  API key variable to treat as not set
 */

import fs from "fs";
import {
  AIServiceFactory,
  type AIServiceConfig,
  type IAIService,
  type Message,
} from "@ai-chat/core";

const THROW_PREFIX = "throw:";

const replies = JSON.parse(process.env.FAKE_AI_REPLIES ?? "[]") as string[];
let callCount = 0;

class FakeAIService implements IAIService {
  readonly name: string;
  private isReady = false;

  constructor(readonly config: AIServiceConfig) {
    this.name = config.provider.name;
  }

  async initialize(
    ...[options]: Parameters<IAIService["initialize"]>
  ): Promise<void> {
    if (process.env.FAKE_AI_MISSING_KEY === this.config.provider.apiKeyEnvVar) {
      throw new Error(
        `Failed to initialize ${this.name}: ${this.config.provider.apiKeyEnvVar} environment variable is not set`,
      );
    }
    if (options?.validateOnInit !== false) {
      throw new Error("The CLI must not pay for a health check");
    }
    this.isReady = true;
  }

  async generateResponse(messages: Message[]): Promise<{ content: string }> {
    // As the real services do
    if (!this.isReady) {
      throw new Error(
        `Service ${this.name} is not initialized. Call initialize() first.`,
      );
    }
    const reply = replies[callCount] ?? `Reply ${callCount + 1}.`;
    callCount += 1;
    fs.appendFileSync(
      process.env.FAKE_AI_CALLS!,
      `${JSON.stringify({ model: this.getModel(), messages })}\n`,
    );
    if (reply.startsWith(THROW_PREFIX)) {
      throw new Error(reply.slice(THROW_PREFIX.length));
    }
    return { content: reply };
  }

  isConfigured(): boolean {
    return true;
  }

  getName(): string {
    return this.name;
  }

  getModel(): string {
    return this.config.model.id;
  }

  async validateConfiguration(): Promise<boolean> {
    return true;
  }
}

AIServiceFactory.__setServiceRegistryForTesting(
  Object.fromEntries(
    AIServiceFactory.getAvailableProviders().map((name) => [
      name,
      FakeAIService,
    ]),
  ),
);
