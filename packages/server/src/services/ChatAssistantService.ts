import path from "path";
import { fileURLToPath } from "url";
import { normalizeAliasKey, parseBooleanFlag } from "@ai-chat/ai-configs";
import {
  createLocalCodeMcpServer,
  DEFAULT_CHROMA_URL,
  DEFAULT_COLLECTION_NAME,
  findWorkspaceRoot,
} from "@ai-chat/mcp-assistant";

import type { ChatAssistantMetadata } from "@/types.js";
import {
  ASSISTANT_AI_ID,
  createChatAssistantResponse,
  type ChatAssistantResponse,
  type ChatAssistantResponseOptions,
} from "./chatAssistantResponse.js";
import { CodeIndex } from "./codeIndex.js";

const MENTION_NAME = "Chat";
const CHAT_HISTORY_LIMIT = 5;

/** CHAT_ASSISTANT_ROOT, else the workspace above this file or the cwd. */
const findProjectRoot = (): string | null => {
  const configured = process.env.CHAT_ASSISTANT_ROOT?.trim();
  if (configured) return path.resolve(configured);
  return (
    findWorkspaceRoot(path.dirname(fileURLToPath(import.meta.url))) ||
    findWorkspaceRoot(process.cwd())
  );
};

/**
 * Handles @Chat requests: a Claude agent with code search over the Chroma
 * index, web search and a browse tool (see @ai-chat/mcp-assistant).
 */
export class ChatAssistantService {
  readonly name = MENTION_NAME;
  readonly displayName = `@${MENTION_NAME}`;
  readonly alias = MENTION_NAME.toLowerCase();
  readonly chatHistoryLimit = CHAT_HISTORY_LIMIT;
  // Not inside another token: "bob@chat.io" is an address, not a question
  readonly mentionRegex = new RegExp(`(?<![\\w@.])@${MENTION_NAME}\\b`, "i");
  /** The agent; null until initialised. */
  server: ReturnType<typeof createLocalCodeMcpServer> | null = null;
  codeIndex: CodeIndex | null = null;

  async initialise(): Promise<void> {
    const rootDir = findProjectRoot();
    if (!rootDir) {
      throw new Error(
        "Unable to locate project root. Set CHAT_ASSISTANT_ROOT explicitly.",
      );
    }

    const chromaUrl = process.env.CHROMA_URL || DEFAULT_CHROMA_URL;
    const collectionName =
      process.env.CHAT_ASSISTANT_COLLECTION || DEFAULT_COLLECTION_NAME;
    const autoIndex = parseBooleanFlag(process.env.CHAT_ASSISTANT_AUTO_INDEX);

    this.server = createLocalCodeMcpServer({
      rootDir,
      chromaUrl,
      collectionName,
    });
    this.codeIndex = new CodeIndex({
      rootDir,
      chromaUrl,
      collectionName,
      autoIndex,
    });

    console.info("[ChatAssistant] Initialised:", {
      projectRoot: rootDir,
      chromaUrl,
      collectionName,
      model: this.server.model,
      autoIndex,
      // null: no GITHUB_ISSUES_TOKEN, so @Chat can't file issues
      issuesRepo: this.server.issuesRepo,
    });

    await this.codeIndex.refresh();
  }

  /** Whether @Chat can answer: false while starting and after a failed start. */
  get isReady(): boolean {
    return this.server !== null;
  }

  /** False until initialised, or when no GITHUB_ISSUES_TOKEN is set. */
  get canFileIssues(): boolean {
    return Boolean(this.server?.issuesRepo);
  }

  /** False until initialised, or when no CODE_AGENT_URL is set. */
  get canReadCode(): boolean {
    return Boolean(this.server?.canReadCode);
  }

  getMetadata(): ChatAssistantMetadata {
    return {
      sender: this.displayName,
      displayName: this.displayName,
      alias: this.alias,
      normalizedAlias: normalizeAliasKey(this.alias),
      aiId: ASSISTANT_AI_ID,
      aiName: this.displayName,
    };
  }

  shouldHandle(input: unknown): boolean {
    // Not initialised (e.g. a missing API key): let the other AIs answer
    // instead of swallowing the mention
    if (!this.server) return false;
    const content =
      typeof input === "string"
        ? input
        : (input as { content?: unknown } | null)?.content;
    return typeof content === "string" && this.mentionRegex.test(content);
  }

  createResponseFromContent(
    content: string,
    options: ChatAssistantResponseOptions = {},
  ): Promise<ChatAssistantResponse | null> {
    return createChatAssistantResponse(this, content, options);
  }

  /**
   * The whole message minus the @Chat token. AIs often put the mention at
   * the end ("...how does routing work, @Chat?"), so "text after the
   * mention" would lose the question.
   */
  extractQuestion(content = ""): string | null {
    if (!content || !this.mentionRegex.test(content)) {
      return null;
    }

    // Takes the comma/colon that usually follows the mention with it
    const globalMention = new RegExp(`${this.mentionRegex.source}[,:]?`, "gi");
    const cleaned = content
      .replace(globalMention, "")
      .replace(/\s+([,.?!;])/g, "$1") // "work ?" -> "work?"
      .replace(/,([.?!])/g, "$1") // "work,?" -> "work?"
      .replace(/^[\s,:;-]+|[\s,:;-]+$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    return cleaned || null;
  }
}
