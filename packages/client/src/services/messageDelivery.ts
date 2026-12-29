/**
 * Message delivery - sends chat messages and makes sure none is lost or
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

import { SOCKET_EVENTS, type UserMessageAck } from "@ai-chat/ai-configs";
import {
  MESSAGE_ACK_TIMEOUT_MS,
  UNCONFIRMED_MESSAGE_GRACE_MS,
} from "@/constants/chat";
import { SocketOfflineError, type ChatSocket } from "@/services/SocketService";
import type { Message, ShowToast } from "@/types";

export const MESSAGE_NOT_SENT =
  "Message not sent. It's back in the composer to send again.";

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

interface MessageDeliveryOptions {
  emitWithAck: ChatSocket["emitWithAck"];
  /** Who the user is, and whether a rejoin is under way, at this moment. */
  getSession: () => { username: string; isRejoining: boolean };
  /** The message was not posted: hand it back to the composer. */
  onUndelivered: (content: string) => void;
  showToast: ShowToast;
}

const isRefusal = (ack: unknown) =>
  (ack as UserMessageAck | null | undefined)?.ok === false;

// randomUUID exists only in secure contexts; plain-http dev hosts get this
const createMessageId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Tracks every send from the moment it leaves until the room settles it. */
export const createMessageDelivery = ({
  emitWithAck,
  getSession,
  onUndelivered,
  showToast,
}: MessageDeliveryOptions) => {
  const pending = new Map<string, PendingSend>();
  const ownMessageIds = new Set<string>();
  // Ids of handed-back messages, by text: sending that text again reuses
  // the id, so the server can drop it if the first try did post after all
  const retryIds = new Map<string, string>();
  const graceTimers = new Set<ReturnType<typeof setTimeout>>();

  const isOwn = ({ sender, senderType }: Message) =>
    senderType === "user" && sender === getSession().username;

  const isThisSend = (send: PendingSend, message: Message) =>
    isOwn(message) &&
    message.content === send.content &&
    !send.earlierIds.has(message.id);

  const getUnconfirmed = () =>
    [...pending.values()].filter(({ isUnconfirmed }) => isUnconfirmed);

  const handBack = (send: PendingSend, isToasted: boolean) => {
    pending.delete(send.messageId);
    retryIds.set(send.content, send.messageId);
    onUndelivered(send.content);
    if (isToasted) showToast(MESSAGE_NOT_SENT, "error");
  };

  /** On a live connection, the message gets a little longer to show up. */
  const awaitInRoom = (send: PendingSend) => {
    const timer = setTimeout(() => {
      graceTimers.delete(timer);
      if (!pending.has(send.messageId)) return;
      // Rejoining: the history after the rejoin should settle it, so
      // wait again; a history that never comes still ends in a hand-back
      if (getSession().isRejoining) awaitInRoom(send);
      else handBack(send, true);
    }, UNCONFIRMED_MESSAGE_GRACE_MS);
    graceTimers.add(timer);
  };

  return {
    send: (content: string, replyToMessageId?: string) => {
      const messageId = retryIds.get(content) ?? createMessageId();
      retryIds.delete(content);
      const send: PendingSend = {
        messageId,
        content,
        earlierIds: new Set(ownMessageIds),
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

    /** A new message in the room: one of the user's own confirms its send. */
    confirm: (message: Message) => {
      if (!isOwn(message)) return;
      ownMessageIds.add(message.id);
      const send = [...pending.values()].find((candidate) =>
        isThisSend(candidate, message),
      );
      if (send) pending.delete(send.messageId);
    },

    /**
     * The room's history after a join: each send whose ack was lost either
     * is in it, or was not posted and goes back to the composer.
     */
    reconcile: (messages: Message[]) => {
      messages.filter(isOwn).forEach(({ id }) => ownMessageIds.add(id));
      // One message in the history confirms one send, so two sends of the
      // same text aren't both settled by the one that posted
      const usedIds = new Set<string>();
      getUnconfirmed().forEach((send) => {
        const posted = messages.find(
          (message) => !usedIds.has(message.id) && isThisSend(send, message),
        );
        if (posted) {
          usedIds.add(posted.id);
          pending.delete(send.messageId);
        } else {
          handBack(send, true);
        }
      });
    },

    /** No room to check against (the rejoin was refused): hand them back. */
    handBackUnconfirmed: () => {
      getUnconfirmed().forEach((send) => handBack(send, true));
    },

    /**
     * The user logged out: a send still on its way is no longer theirs to
     * get back, nor the next user's.
     */
    forget: () => {
      pending.clear();
      retryIds.clear();
    },

    dispose: () => graceTimers.forEach(clearTimeout),
  };
};
