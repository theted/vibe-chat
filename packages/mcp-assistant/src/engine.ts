import Anthropic from "@anthropic-ai/sdk";

import {
  type AnswerContext,
  ensureIssueLinks,
  selectCitedSources,
} from "./agent/answerReferences.js";
import {
  AGENT_MODEL_ENV,
  DEFAULT_AGENT_MODEL,
  runChatAgent,
} from "./agent/chatAgent.js";
import type { HistoryLine } from "./agent/prompts.js";
import {
  CODE_AGENT_URL_ENV,
  CodeAgentClient,
} from "./codeAgent/codeAgentClient.js";
import { CodeIndexStore, type CodeIndexLocation } from "./codeIndexStore.js";
import { CodebaseSearch } from "./codeSearch.js";
import { EMBEDDING_STORE_MISSING_CODE } from "./constants.js";
import { createEmbedder } from "./embeddings.js";
import {
  DEFAULT_ISSUES_REPO,
  ISSUE_COMMENT_LIMITS,
  ISSUE_CREATE_LIMITS,
  ISSUES_REPO_ENV,
  ISSUES_TOKEN_ENV,
} from "./github/constants.js";
import {
  type CreatedIssue,
  GitHubIssuesClient,
  type PostedComment,
} from "./github/githubIssues.js";
import { IssueLimiter } from "./github/issueLimiter.js";
import type {
  IssueServices,
  IssueToolContext,
} from "./tools/issueToolContext.js";

const CHAT_HISTORY_LIMIT = 5;
// Per API request, not per question: one question can take several rounds
const ANTHROPIC_REQUEST_TIMEOUT_MS = 120_000;

export type ChatAssistantEngineOptions = CodeIndexLocation & {
  /** Accepted for existing callers; only the indexer reads the workspace */
  rootDir?: string;
};

type ChatHistoryMessage = {
  sender?: string;
  displayName?: string;
  alias?: string;
  normalizedAlias?: string;
  senderType?: string;
  content?: string;
  timestamp?: number;
};

/** Where a question came from, for the issue tools. Supplied by the server. */
export type IssueRequestContext = {
  roomId: string;
  /** False in private rooms: their conversation mustn't end up in a public issue or comment */
  canFileIssues: boolean;
  requesterType: "human" | "ai";
  /** The room's latest messages, quoted in any issue filed */
  transcript: ChatHistoryMessage[];
};

type AnswerQuestionOptions = {
  chatHistory?: ChatHistoryMessage[];
  /** Display name of whoever mentioned @Chat */
  askedBy?: string;
  issueContext?: IssueRequestContext;
};

type AnswerResult = {
  answer: string;
  contexts: AnswerContext[];
  toolCalls: string[];
  issuesFiled: CreatedIssue[];
  issueComments: PostedComment[];
};

const toHistoryLines = (chatHistory: ChatHistoryMessage[]): HistoryLine[] =>
  chatHistory.flatMap((message) => {
    const content = message?.content?.trim();
    if (!content) return [];
    const sender =
      message.displayName ||
      message.sender ||
      message.alias ||
      message.normalizedAlias ||
      "participant";
    return [
      {
        sender,
        senderType: message.senderType || "user",
        content,
        timestamp: message.timestamp,
      },
    ];
  });

const createAnthropicClient = (): Anthropic => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is required for the @Chat assistant.");
  }
  return new Anthropic({ apiKey, timeout: ANTHROPIC_REQUEST_TIMEOUT_MS });
};

/** Null without a GitHub token: @Chat then gets no issue tools. */
const createIssueServices = (): IssueServices | null => {
  const token = process.env[ISSUES_TOKEN_ENV];
  if (!token) return null;
  const repo = process.env[ISSUES_REPO_ENV] || DEFAULT_ISSUES_REPO;
  return {
    client: new GitHubIssuesClient(token, repo),
    limiter: new IssueLimiter(ISSUE_CREATE_LIMITS),
    commentLimiter: new IssueLimiter(ISSUE_COMMENT_LIMITS),
  };
};

/** Null without a code-agent URL: @Chat then gets no code-reading tools. */
const createCodeAgentClient = (): CodeAgentClient | null => {
  const url = process.env[CODE_AGENT_URL_ENV];
  return url ? new CodeAgentClient(url) : null;
};

/**
 * Backs the @Chat participant: a Claude agent that can search this repo's
 * Chroma index, search the web and browse pages. Optional abilities (GitHub
 * issues, reading code) switch on with their environment variables.
 */
export class ChatAssistantEngine {
  readonly model = process.env[AGENT_MODEL_ENV] || DEFAULT_AGENT_MODEL;
  private readonly client = createAnthropicClient();
  private readonly issues = createIssueServices();
  private readonly codeAgent = createCodeAgentClient();
  private readonly index: CodeIndexStore;
  private readonly codebase: CodebaseSearch;

  constructor({ chromaUrl, collectionName }: ChatAssistantEngineOptions = {}) {
    this.index = new CodeIndexStore({ chromaUrl, collectionName });
    this.codebase = new CodebaseSearch(this.index, createEmbedder());
  }

  /** Repo @Chat can file issues in, or null when no token is configured. */
  get issuesRepo(): string | null {
    return this.issues?.client.repo ?? null;
  }

  /** True when a code-agent URL is configured (it may still be briefly unreachable). */
  get canReadCode(): boolean {
    return Boolean(this.codeAgent);
  }

  /** Throws unless Chroma is reachable and holds the code index. */
  async ensureEmbeddingStore(): Promise<void> {
    if (await this.index.find()) return;
    const { collectionName, chromaUrl } = this.index;
    throw Object.assign(
      new Error(
        `Embedding store "${collectionName}" not found at ${chromaUrl}. Run the indexing script first.`,
      ),
      { code: EMBEDDING_STORE_MISSING_CODE },
    );
  }

  async answerQuestion(
    question: string,
    { chatHistory = [], askedBy, issueContext }: AnswerQuestionOptions = {},
  ): Promise<AnswerResult> {
    const issues = this.issueContextFor(askedBy, issueContext);
    const { answer, snippets, toolCalls } = await runChatAgent(
      {
        question: question.trim(),
        askedBy,
        history: toHistoryLines(chatHistory).slice(-CHAT_HISTORY_LIMIT),
      },
      {
        client: this.client,
        model: this.model,
        tools: {
          codebase: this.codebase,
          issues,
          codeTools: await this.codeAgent?.getTools(),
        },
      },
    );
    const { filed = [], commented = [] } = issues ?? {};
    return {
      answer: ensureIssueLinks(answer, filed, commented),
      contexts: selectCitedSources(answer, snippets),
      toolCalls,
      issuesFiled: filed,
      issueComments: commented,
    };
  }

  private issueContextFor(
    askedBy: string | undefined,
    issueContext: IssueRequestContext | undefined,
  ): IssueToolContext | undefined {
    if (!this.issues) return undefined;
    const origin =
      issueContext?.canFileIssues && askedBy
        ? {
            requestedBy: askedBy,
            requesterType: issueContext.requesterType,
            roomId: issueContext.roomId,
            transcript: toHistoryLines(issueContext.transcript),
            model: this.model,
          }
        : null;
    return { ...this.issues, origin, filed: [], commented: [] };
  }
}
