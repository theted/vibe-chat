import type { Socket } from "socket.io";
import { SOCKET_EVENTS, type UserMessageAck } from "@ai-chat/ai-configs";

import { getClientIp } from "@/utils/httpUtils.js";
import { toRateLimitKey } from "@/utils/rateLimitKey.js";
import type { ChatMessage, ConnectedUser } from "@/types.js";
import { USER_MESSAGE_PRIORITY } from "@/config/serverConfig.js";
import { getRateLimitError, isRateLimitExempt } from "./rateLimitMessages.js";
import { withJoinedUser } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import {
  parseUserMessagePayload,
  type UserMessageRequest,
} from "./socketValidation.js";

type Answer = (result: UserMessageAck) => void;

/**
 * Post a user's message to their room. `ack`, when the client sent one,
 * hears whether the message was posted: exactly once, as soon as that is
 * known, so the sender can tell a lost or refused message from a slow reply.
 */
export const handleUserMessage = async (
  context: SocketHandlerContext,
  socket: Socket,
  data: unknown,
  ack?: Answer,
): Promise<void> => {
  let isAnswered = false;
  const answer: Answer = (result) => {
    if (isAnswered) return;
    isAnswered = true;
    ack?.(result);
  };

  await withJoinedUser(
    context,
    socket,
    { action: "handling user message", userMessage: "Failed to send message" },
    (user) => acceptUserMessage(context, socket, user, data, answer),
  );
  // Not joined (a socket that reconnected but hasn't rejoined yet) or a
  // handler error: the guard has sent the ERROR, nothing was posted
  answer({ ok: false });
};

/** Check a message and post it, once per client message id. */
const acceptUserMessage = async (
  context: SocketHandlerContext,
  socket: Socket,
  user: ConnectedUser,
  data: unknown,
  answer: Answer,
): Promise<void> => {
  const parsed = parseUserMessagePayload(data);
  if (!parsed.valid) {
    socket.emit(SOCKET_EVENTS.ERROR, { message: parsed.message });
    answer({ ok: false, code: "INVALID_MESSAGE" });
    return;
  }

  const { clientMessageId } = parsed.value;
  if (!clientMessageId) {
    await postToRoom(context, socket, user, parsed.value, answer);
    return;
  }

  // A resend of a message already posted, whose ack was lost: it is in the
  // room, so say so and don't post it twice. Claimed before the rate-limit
  // wait, so a resend racing the original can't slip past, and given back
  // unless this one posts.
  const { recentMessageIds } = context;
  if (!recentMessageIds.claim(user.username, clientMessageId)) {
    answer({ ok: true });
    return;
  }
  let isPosted = false;
  try {
    await postToRoom(context, socket, user, parsed.value, (result) => {
      isPosted = result.ok;
      answer(result);
    });
  } finally {
    if (!isPosted) recentMessageIds.release(user.username, clientMessageId);
  }
};

/** Count a message toward its sender's limit: the refusal, or null to post. */
const checkRateLimit = async (
  context: SocketHandlerContext,
  socket: Socket,
  { username }: ConnectedUser,
): Promise<ReturnType<typeof getRateLimitError> | null> => {
  if (isRateLimitExempt(username)) return null;

  const ipAddress = getClientIp(socket);
  const result = await context.rateLimiter.check(toRateLimitKey(ipAddress));
  if (result.allowed) return null;

  const { limit } = result;
  console.warn(
    `Rate limit exceeded for IP ${ipAddress || "unknown"} (user: ${username}, limit: ${limit ? `${limit.maxMessages}/${limit.windowMs / 60_000}min` : "unknown"})`,
  );
  return getRateLimitError(result);
};

/**
 * Rate-limit, post and announce a validated message, answering once it is
 * posted or refused.
 */
const postToRoom = async (
  context: SocketHandlerContext,
  socket: Socket,
  user: ConnectedUser,
  { content, replyToMessageId }: UserMessageRequest,
  answer: Answer,
): Promise<void> => {
  const refusal = await checkRateLimit(context, socket, user);
  if (refusal) {
    socket.emit(SOCKET_EVENTS.ERROR, refusal);
    answer({ ok: false, code: refusal.code });
    return;
  }

  const { chatAssistant, chatOrchestrator, io, metricsService } = context;
  const { username, roomId } = user;
  const isForAssistant = chatAssistant?.shouldHandle(content) ?? false;
  const message: ChatMessage = {
    sender: username,
    content,
    senderType: "user",
    roomId,
    priority: USER_MESSAGE_PRIORITY,
    // @Chat takes this one, so the room's AIs don't
    suppressAIResponses: isForAssistant,
    // The server snapshots the quoted message itself, from the sender's room
    // only; an id it can't find there posts as a plain message
    ...(replyToMessageId !== undefined
      ? chatOrchestrator.getReplyFields(roomId, replyToMessageId)
      : null),
  };

  metricsService.recordUserMessage(roomId, username, message);
  chatOrchestrator.addMessage(message);
  answer({ ok: true });
  io.to(roomId).emit(SOCKET_EVENTS.USER_TYPING_STOP, { username, roomId });
  console.info(
    `Message from ${username} in ${roomId}: ${content.substring(0, 50)}...`,
  );

  if (isForAssistant) {
    await chatAssistant?.trigger({
      roomId,
      content,
      origin: { type: "user", username },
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
