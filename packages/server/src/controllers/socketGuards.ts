/**
 * Guards shared by every socket handler: one place for the try/catch, the
 * "you have not joined" reply and the error wording, so no handler can let an
 * exception reach the process-level uncaughtException handler (which exits).
 */

import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { ConnectedUser } from "@/types.js";
import { logSocketError, replySocketError } from "@/utils/socketErrors.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

export const NOT_JOINED_ERROR = { message: "User not found - please rejoin" };

type GuardOptions = {
  /** What the handler was doing, for the log line ("clearing the room"). */
  action: string;
  /** Sent to the socket when the handler throws; omit to only log. */
  userMessage?: string;
};

type JoinedGuardOptions = GuardOptions & {
  /** Skip the "please rejoin" reply for events nobody waits on (typing). */
  isSilentWhenNotJoined?: boolean;
};

const reportHandlerError = (
  socket: Socket,
  { action, userMessage }: GuardOptions,
  error: unknown,
): void => {
  if (userMessage) {
    replySocketError(socket, action, error, userMessage);
  } else {
    logSocketError(action, error);
  }
};

/**
 * Run a handler, turning anything it throws (or rejects with) into a logged
 * error and, when `userMessage` is set, an ERROR reply.
 */
export const runGuarded = async (
  socket: Socket,
  options: GuardOptions,
  handler: () => void | Promise<void>,
): Promise<void> => {
  try {
    await handler();
  } catch (error) {
    reportHandlerError(socket, options, error);
  }
};

/**
 * Run a handler for a socket that has joined a room. A socket that has not
 * is told to rejoin and the handler is skipped.
 */
export const withJoinedUser = (
  context: SocketHandlerContext,
  socket: Socket,
  options: JoinedGuardOptions,
  handler: (user: ConnectedUser) => void | Promise<void>,
): Promise<void> =>
  runGuarded(socket, options, () => {
    const user = context.connectedUsers.get(socket.id);
    if (!user) {
      if (!options.isSilentWhenNotJoined) {
        socket.emit(SOCKET_EVENTS.ERROR, NOT_JOINED_ERROR);
      }
      return undefined;
    }
    return handler(user);
  });
