import type { Socket } from "socket.io";
import { SOCKET_EVENTS, type UserMessageAck } from "@ai-chat/ai-configs";

import { getClientIp } from "@/utils/httpUtils.js";
import { toRateLimitKey } from "@/utils/rateLimitKey.js";
import type {
  ChatMessage,
  ConnectedUser,
  RateLimitResult,
  UserMessagePayload,
} from "@/types.js";
import { USER_MESSAGE_PRIORITY } from "@/config/serverConfig.js";
import { getRateLimitError, isRateLimitExempt } from "./rateLimitMessages.js";
import { withJoinedUser } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import {
  parseClientMessageId,
  validateMessageContent,
} from "./socketValidation.js";

const EXEMPT_RESULT: RateLimitResult = {
  allowed: true,
  remaining: Number.POSITIVE_INFINITY,
};

/**
 * Post a user's message to their room. `ack`, when the client sent one,
 * hears whether the message was posted: exactly once, as soon as that is
 * known, so the sender can tell a lost or refused message from a slow reply.
 */
export const handleUserMessage = async (
  context: SocketHandlerContext,
  socket: Socket,
  data: UserMessagePayload,
  ack?: (result: UserMessageAck) => void,
): Promise<void> => {
  let isAnswered = false;
  const answer = (result: UserMessageAck) => {
    if (isAnswered) return;
    isAnswered = true;
    ack?.(result);
  };

  await postUserMessage(context, socket, data, answer);
  // Not joined (a socket that reconnected but hasn't rejoined yet) or a
  // handler error: the guard has sent the ERROR, nothing was posted
  answer({ ok: false });
};

type Answer = (result: UserMessageAck) => void;

const postUserMessage = (
  context: SocketHandlerContext,
  socket: Socket,
  data: UserMessagePayload,
  answer: Answer,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "handling user message", userMessage: "Failed to send message" },
    async (user) => {
      const contentValidation = validateMessageContent(data?.content);
      if (!contentValidation.valid) {
        socket.emit(SOCKET_EVENTS.ERROR, {
          message: contentValidation.message,
        });
        answer({ ok: false, code: "INVALID_MESSAGE" });
        return;
      }
      const content = contentValidation.value;

      const clientMessageId = parseClientMessageId(data?.clientMessageId);
      if (!clientMessageId) {
        await postToRoom(context, socket, user, data, content, answer);
        return;
      }
      // A resend of a message already posted, whose ack was lost: it is in
      // the room, so say so and don't post it twice. Claimed before the
      // rate-limit wait, so a resend racing the original can't slip past,
      // and given back unless this one posts.
      const { recentMessageIds } = context;
      if (!recentMessageIds.claim(user.username, clientMessageId)) {
        answer({ ok: true });
        return;
      }
      let isPosted = false;
      try {
        await postToRoom(context, socket, user, data, content, (result) => {
          isPosted = result.ok;
          answer(result);
        });
      } finally {
        if (!isPosted) recentMessageIds.release(user.username, clientMessageId);
      }
    },
  );

/**
 * Rate-limit, post and announce a validated message, answering once it is
 * posted or refused.
 */
const postToRoom = async (
  context: SocketHandlerContext,
  socket: Socket,
  user: ConnectedUser,
  data: UserMessagePayload,
  content: string,
  answer: Answer,
): Promise<void> => {
  const ipAddress = getClientIp(socket);
  const rateLimitResult = isRateLimitExempt(user.username)
    ? EXEMPT_RESULT
    : await context.rateLimiter.check(toRateLimitKey(ipAddress));

  if (!rateLimitResult.allowed) {
    const rateLimitError = getRateLimitError(rateLimitResult);
    socket.emit(SOCKET_EVENTS.ERROR, rateLimitError);
    answer({ ok: false, code: rateLimitError.code });
    const { limit } = rateLimitResult;
    console.warn(
      `Rate limit exceeded for IP ${ipAddress || "unknown"} (user: ${user.username}, limit: ${limit ? `${limit.maxMessages}/${limit.windowMs / 60_000}min` : "unknown"})`,
    );
    return;
  }

  // The server snapshots the quoted message itself, from the sender's room
  // only; an id it can't find there posts as a plain message
  const replyFields =
    typeof data?.replyToMessageId === "string"
      ? context.chatOrchestrator.getReplyFields(
          user.roomId,
          data.replyToMessageId,
        )
      : null;

  const message: ChatMessage = {
    sender: user.username,
    content,
    senderType: "user",
    roomId: user.roomId,
    priority: USER_MESSAGE_PRIORITY,
    suppressAIResponses: false,
    ...replyFields,
  };

  const isChatAssistantQuery = context.chatAssistant.shouldHandle(content);
  if (isChatAssistantQuery) {
    message.suppressAIResponses = true;
  }

  context.metricsService.recordUserMessage(user.roomId, user.username, message);

  if (isChatAssistantQuery) {
    console.info(
      `[ChatAssistant] User "${user.username}" mentioned @${context.chatAssistant.service?.name} with question:`,
      message.content,
    );
  }

  context.chatOrchestrator.addMessage(message);
  answer({ ok: true });
  context.io.to(user.roomId).emit(SOCKET_EVENTS.USER_TYPING_STOP, {
    username: user.username,
    roomId: user.roomId,
  });
  console.info(
    `Message from ${user.username} in ${user.roomId}: ${content.substring(0, 50)}...`,
  );

  if (isChatAssistantQuery) {
    await context.chatAssistant.trigger({
      roomId: user.roomId,
      content: message.content,
      origin: { type: "user", username: user.username },
    });
  }
};

export const handleUserTyping = (
  context: SocketHandlerContext,
  socket: Socket,
  isTyping: boolean,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "handling user typing state", isSilentWhenNotJoined: true },
    ({ username, roomId }) => {
      const eventName = isTyping
        ? SOCKET_EVENTS.USER_TYPING_START
        : SOCKET_EVENTS.USER_TYPING_STOP;
      context.io.to(roomId).emit(eventName, { username, roomId });
    },
  );
