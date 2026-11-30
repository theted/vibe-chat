import type { IssueRequestContext } from "@ai-chat/mcp-assistant";
import type { Server } from "socket.io";

import type { ChatMessage } from "@/types.js";
import type { VectorContext } from "@/utils/formatUtils.js";

export type ChatAssistantOptions = {
  mentionName?: string;
  projectRoot?: string;
  timeoutMs?: number;
};

export type ChatHistoryEntry = {
  sender: string;
  senderType: string;
  content: string;
  /** Send time (ms since epoch), so @Chat can tell recent from stale */
  timestamp?: number;
};

export type MCPAnswer = {
  answer?: string;
  contexts?: VectorContext[];
  toolCalls?: string[];
  issuesFiled?: { number: number; url: string }[];
  issueComments?: { issueNumber: number; url: string }[];
  error?: Error | null;
};

export type ErrorWithCode = Error & { code?: string };

export type LocalCodeMcpServer = {
  model: string;
  /** Repo @Chat files issues in; null without a GitHub token */
  issuesRepo: string | null;
  /** True when CODE_AGENT_URL points @Chat at the code-agent service */
  canReadCode: boolean;
  answerQuestion: (
    question: string,
    options: {
      chatHistory?: ChatHistoryEntry[];
      askedBy?: string;
      issueContext?: IssueRequestContext;
    },
  ) => Promise<MCPAnswer>;
};

export type ChatAssistantResponse = {
  question: string;
  answer: string;
  contexts?: VectorContext[];
  error?: Error | null;
};

export type ChatAssistantResponseOptions = {
  emitter?: Server | null;
  roomId?: string | null;
  chatHistory?: ChatMessage[];
  /** Display name of whoever mentioned @Chat */
  askedBy?: string;
  /** Room, asker kind and transcript, for issues @Chat may file */
  issueContext?: IssueRequestContext;
};
