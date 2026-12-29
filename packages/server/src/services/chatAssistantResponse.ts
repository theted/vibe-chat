/** One @Chat answer: typing indicator, agent run, source links. */
import type { IssueRequestContext } from "@ai-chat/mcp-assistant";
import type { Server } from "socket.io";

import type { ChatMessage } from "@/types.js";
import { enhanceAnswerWithLinks } from "@/utils/formatUtils.js";
import type { ChatAssistantService } from "./ChatAssistantService.js";

export type ChatAssistantResponse = {
  question: string;
  answer: string;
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

export const ASSISTANT_AI_ID = "internal_chat_assistant";

const emitTyping = (
  { emitter, roomId = null }: ChatAssistantResponseOptions,
  event: "ai-generating-start" | "ai-generating-stop",
  payload: Record<string, unknown>,
): void => {
  if (!emitter) return;
  const target = roomId ? emitter.to(roomId) : emitter;
  target.emit(event, { roomId, aiId: ASSISTANT_AI_ID, ...payload });
};

const runAgent = async (
  service: ChatAssistantService,
  question: string,
  { chatHistory, askedBy, issueContext }: ChatAssistantResponseOptions,
): Promise<string> => {
  if (!service.server) {
    throw new Error("assistant not initialised");
  }
  await service.codeIndex?.settle();

  const result = await service.server.answerQuestion(question, {
    chatHistory,
    askedBy,
    issueContext,
  });
  const filed = result.issuesFiled.map(({ number }) => `#${number}`);
  const commented = result.issueComments.map(
    ({ issueNumber }) => `#${issueNumber}`,
  );
  console.info(
    `[ChatAssistant] Answered with tools [${result.toolCalls.join(", ")}]` +
      (filed.length ? `, filed ${filed.join(", ")}` : "") +
      (commented.length ? `, commented on ${commented.join(", ")}` : ""),
  );

  return enhanceAnswerWithLinks(
    result.answer ||
      `I looked into "${question}" but couldn't put an answer together.`,
    result.contexts,
  );
};

/** Answers the question in `content`; null when it holds none. */
export const createChatAssistantResponse = async (
  service: ChatAssistantService,
  content: string,
  options: ChatAssistantResponseOptions = {},
): Promise<ChatAssistantResponse | null> => {
  const question = service.extractQuestion(content);
  if (!question) return null;

  console.info(`[ChatAssistant] Generating answer for question: "${question}"`);
  emitTyping(options, "ai-generating-start", {
    displayName: service.displayName,
    alias: service.alias,
  });

  try {
    const answer = await runAgent(service, question, options);
    return { question, answer, error: null };
  } catch (error) {
    console.error("[ChatAssistant] Failed to answer:", error);
    return {
      question,
      answer:
        "I couldn't look that up just now - something went wrong on my side. Try asking again in a bit.",
      error: error instanceof Error ? error : new Error(String(error)),
    };
  } finally {
    emitTyping(options, "ai-generating-stop", {});
  }
};
