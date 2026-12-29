/**
 * Preloaded into the CLI process by runCli: replaces every AI service with a
 * scripted fake, so the real entry point runs without network or API keys.
 *
 * FAKE_AI_REPLIES  JSON array of replies in call order ("throw:<message>"
 *                  fails that call); later calls answer "Reply <n>."
 * FAKE_AI_CALLS    file that gets one JSON line per call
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

  constructor(readonly config: AIServiceConfig) {
    this.name = config.provider.name;
  }

  async initialize(): Promise<void> {}

  async generateResponse(messages: Message[]): Promise<{ content: string }> {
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
