/**
 * useMessageDelivery - sends chat messages and makes sure none is lost or
 * posted twice. The composer clears on send, so a message lost to a dropped
 * connection used to vanish without a trace.
 *
 * Each send waits for the server's ack. A refusal, or a send attempted while
 * offline, goes straight back to the composer. A lost ack says nothing about
 * the message: Socket.IO fails pending acks the moment the connection drops,
 * and a slow server (a stalled rate-limit check) can answer after the
 * timeout. So such a message is handed back only if it doesn't turn up in
 * the room: in the history that follows the rejoin, or, on a live
 * connection, within UNCONFIRMED_MESSAGE_GRACE_MS. Every message carries an
 * id that a resend of the same text reuses, so the server drops a resend of
 * one that did post (and was missed here).
 */

import { useCallback, useEffect, useRef } from "react";
import { SOCKET_EVENTS, type UserMessageAck } from "@ai-chat/ai-configs";
import {
  MESSAGE_ACK_TIMEOUT_MS,
  UNCONFIRMED_MESSAGE_GRACE_MS,
} from "@/constants/chat";
import { SocketOfflineError } from "@/services/SocketService";
import type { Message } from "@/types";

export const MESSAGE_NOT_SENT =
  "Message not sent. It's back in the composer to send again.";

type EmitWithAck = (
  event: string,
  data: unknown,
  timeoutMs: number,
) => Promise<unknown>;

interface PendingSend {
  messageId: string;
  content: string;
  /**
   * The user's own messages already seen when this was sent, so an earlier
   * message with the same text isn't taken for this one
   */
  earlierIds: ReadonlySet<string>;
  /** Its ack was lost: whether it posted is settled by the room */
  isUnconfirmed: boolean;
}

interface UseMessageDeliveryOptions {
  emitWithAck: EmitWithAck;
  usernameRef: React.MutableRefObject<string>;
  /** Set while rejoining: a lost ack then waits for the room's history. */
  isRejoiningRef: React.MutableRefObject<boolean>;
  /** The message was not posted: hand it back to the composer. */
  onUndelivered: (content: string) => void;
  showToast: (message: string, type?: string) => void;
}

const isRefusal = (ack: unknown) =>
  (ack as UserMessageAck | null | undefined)?.ok === false;

// randomUUID exists only in secure contexts; plain-http dev hosts get this
const createMessageId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const useMessageDelivery = ({
  emitWithAck,
  usernameRef,
  isRejoiningRef,
  onUndelivered,
  showToast,
}: UseMessageDeliveryOptions) => {
  const pendingRef = useRef(new Map<string, PendingSend>());
  const ownMessageIdsRef = useRef(new Set<string>());
  // Ids of handed-back messages, by text: sending that text again reuses
  // the id, so the server can drop it if the first try did post after all
  const retryIdsRef = useRef(new Map<string, string>());
  const graceTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = graceTimersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const isOwn = useCallback(
    ({ sender, senderType }: Message) =>
      senderType === "user" && sender === usernameRef.current,
    [usernameRef],
  );

  const isThisSend = useCallback(
    (send: PendingSend, message: Message) =>
      isOwn(message) &&
      message.content === send.content &&
      !send.earlierIds.has(message.id),
    [isOwn],
  );

  const handBack = useCallback(
    (send: PendingSend, isToasted: boolean) => {
      pendingRef.current.delete(send.messageId);
      retryIdsRef.current.set(send.content, send.messageId);
      onUndelivered(send.content);
      if (isToasted) showToast(MESSAGE_NOT_SENT, "error");
    },
    [onUndelivered, showToast],
  );

  /** On a live connection, the message gets a little longer to show up. */
  const awaitInRoom = useCallback(
    (send: PendingSend) => {
      const timers = graceTimersRef.current;
      const wait = () => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          if (!pendingRef.current.has(send.messageId)) return;
          // Rejoining: the history after the rejoin should settle it, so
          // wait again; a history that never comes still ends in a hand-back
          if (isRejoiningRef.current) wait();
          else handBack(send, true);
        }, UNCONFIRMED_MESSAGE_GRACE_MS);
        timers.add(timer);
      };
      wait();
    },
    [handBack, isRejoiningRef],
  );

  const sendMessage = useCallback(
    (content: string, replyToMessageId?: string) => {
      const pending = pendingRef.current;
      const messageId = retryIdsRef.current.get(content) ?? createMessageId();
      retryIdsRef.current.delete(content);
      const send: PendingSend = {
        messageId,
        content,
        earlierIds: new Set(ownMessageIdsRef.current),
        isUnconfirmed: false,
      };
      pending.set(messageId, send);

      emitWithAck(
        SOCKET_EVENTS.USER_MESSAGE,
        { content, replyToMessageId, clientMessageId: messageId },
        MESSAGE_ACK_TIMEOUT_MS,
      )
        .then((ack) => {
          if (!pending.has(messageId)) return;
          // A refusal's reason arrives as an ERROR event, with its own toast
          if (isRefusal(ack)) handBack(send, false);
          else pending.delete(messageId);
        })
        .catch((error: unknown) => {
          // Already seen in the room
          if (!pending.has(messageId)) return;
          if (error instanceof SocketOfflineError) {
            handBack(send, true);
            return;
          }
          send.isUnconfirmed = true;
          awaitInRoom(send);
        });
    },
    [emitWithAck, handBack, awaitInRoom],
  );

  /** A new message in the room: one of the user's own confirms its send. */
  const confirmDelivery = useCallback(
    (message: Message) => {
      if (!isOwn(message)) return;
      ownMessageIdsRef.current.add(message.id);
      const send = [...pendingRef.current.values()].find((candidate) =>
        isThisSend(candidate, message),
      );
      if (send) pendingRef.current.delete(send.messageId);
    },
    [isOwn, isThisSend],
  );

  /**
   * The room's history after a join: each send whose ack was lost either
   * is in it, or was not posted and goes back to the composer.
   */
  const reconcileDelivery = useCallback(
    (messages: Message[]) => {
      messages.filter(isOwn).forEach(({ id }) => {
        ownMessageIdsRef.current.add(id);
      });
      // One message in the history confirms one send, so two sends of the
      // same text aren't both settled by the one that posted
      const usedIds = new Set<string>();
      [...pendingRef.current.values()]
        .filter(({ isUnconfirmed }) => isUnconfirmed)
        .forEach((send) => {
          const posted = messages.find(
            (message) => !usedIds.has(message.id) && isThisSend(send, message),
          );
          if (posted) {
            usedIds.add(posted.id);
            pendingRef.current.delete(send.messageId);
          } else {
            handBack(send, true);
          }
        });
    },
    [handBack, isOwn, isThisSend],
  );

  /** No room to check against (the rejoin was refused): hand them back. */
  const handBackUnconfirmed = useCallback(() => {
    [...pendingRef.current.values()]
      .filter(({ isUnconfirmed }) => isUnconfirmed)
      .forEach((send) => handBack(send, true));
  }, [handBack]);

  return {
    sendMessage,
    confirmDelivery,
    reconcileDelivery,
    handBackUnconfirmed,
  };
};
