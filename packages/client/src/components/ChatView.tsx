/**
 * ChatView - the chat page: header, transcript and composer beside the list
 * of participants, plus the dialogs they open.
 */

import { useCallback, useMemo, useState, type FormEvent } from "react";
import { DEFAULT_AI_PARTICIPANTS } from "@ai-chat/ai-configs";
import { UnfoldContext } from "@/context/UnfoldContext";
import { VoiceContext } from "@/context/VoiceContext";
import { useModal } from "@/hooks/useModal";
import { useQuoteReply } from "@/hooks/useQuoteReply";
import { useUnread } from "@/hooks/useUnread";
import { toPanelAiParticipants } from "@/utils/participants";
import AIStatusNotice from "./AIStatusNotice";
import ChatHeader from "./ChatHeader";
import CircuitBackdrop from "./CircuitBackdrop";
import ErrorNotice from "./ErrorNotice";
import JumpToLatest from "./JumpToLatest";
import LoginModal from "./LoginModal";
import MessageInput, { type PickedStarter } from "./MessageInput";
import MessageList from "./MessageList";
import ParticipantsDrawer from "./ParticipantsDrawer";
import ParticipantsList from "./ParticipantsList";
import PrivateChatBanner from "./PrivateChatBanner";
import RoomAura from "./RoomAura";
import SettingsModal from "./SettingsModal";
import TypingIndicator from "./TypingIndicator";
import { useRoomColours } from "./useRoomColours";
import { useTranscriptScroll } from "./useTranscriptScroll";
import type { AiParticipant } from "@ai-chat/ai-configs";
import type {
  AIStatus,
  ConnectionStatus,
  Message,
  Participant,
  PrivateRoster,
  RejectedDraft,
  RoomInfo,
  Theme,
  TypingAI,
  TypingUser,
} from "@/types";

interface ChatViewProps {
  theme: Theme;
  toggleTheme: () => void;
  connectionStatus: ConnectionStatus;
  roomInfo: RoomInfo;
  username: string;
  isAuthenticated: boolean;
  /** Joined, but rejoining the room after a dropped connection */
  isRejoining?: boolean;
  participants: Participant[];
  /** null while the server has not reported its roster yet. */
  aiParticipants?: AiParticipant[] | null;
  messages: Message[];
  typingUsers: TypingUser[];
  typingAIs: TypingAI[];
  /** The current room's AI reply budget, once the server has reported it */
  aiStatus?: AIStatus | null;
  onLogout: () => void;
  onJoin: (event: FormEvent<HTMLFormElement>) => void;
  onUsernameChange: (username: string) => void;
  /** False when the message was refused before sending; the draft stays. */
  onSendMessage: (content: string, replyToMessageId?: string) => boolean;
  /** A sent message the server refused, to put back in the composer */
  rejectedDraft?: RejectedDraft | null;
  onTypingStart: () => void;
  onTypingStop: () => void;
  /**
   * Picking a model in the sidebar: starts a 1-1 chat from the main room, and
   * adds or removes the model inside a private chat.
   */
  onModelSelect?: (ai: AiParticipant) => void;
  /** Leaves the current private chat and rejoins the main room. */
  onPrivateConversationEnd?: () => void;
  isPrivateChat?: boolean;
  /** The models in the private chat that are known participants. */
  privateChatAis?: AiParticipant[];
  /** Who is in the private chat, for the sidebar; null in the main room. */
  privateRoster?: PrivateRoster | null;
  error: string | null;
}

// Transcript and composer share one measure so their left edges line up
const COLUMN_CLASSES = "mx-auto w-full max-w-4xl";
const NO_PRIVATE_CHAT_AIS: AiParticipant[] = [];

const ChatView = ({
  theme,
  toggleTheme,
  connectionStatus,
  roomInfo,
  username,
  isAuthenticated,
  isRejoining = false,
  participants,
  aiParticipants = null,
  messages,
  typingUsers,
  typingAIs,
  aiStatus = null,
  onLogout,
  onJoin,
  onUsernameChange,
  onSendMessage,
  rejectedDraft = null,
  onTypingStart,
  onTypingStop,
  onModelSelect,
  onPrivateConversationEnd,
  isPrivateChat = false,
  privateChatAis = NO_PRIVATE_CHAT_AIS,
  privateRoster = null,
  error,
}: ChatViewProps) => {
  // Bundled catalogue only as a placeholder before the server answers; once it
  // has, an empty list is shown as empty rather than papered over.
  const aiParticipantList = aiParticipants ?? DEFAULT_AI_PARTICIPANTS;
  const usernames = useMemo(
    () => participants.map((participant) => participant.username),
    [participants],
  );
  const menu = useModal();
  const login = useModal();
  const participantsDrawer = useModal();

  const activeAiCount = useMemo(
    () => toPanelAiParticipants(aiParticipantList).length,
    [aiParticipantList],
  );

  // Lookup for reply quotes - resolves a reply's quoted id to the message
  // while it is still in the loaded history
  const messagesById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );
  const { replyingTo, startReply, cancelReply, sendMessage } = useQuoteReply(
    messagesById,
    onSendMessage,
  );

  const [starter, setStarter] = useState<PickedStarter | null>(null);
  const pickStarter = useCallback(
    (content: string) => setStarter({ content }),
    [],
  );

  const { containerRef, endRef, isScrolledUp, scrollToBottom, syncFollowing } =
    useTranscriptScroll(messages, isAuthenticated);
  const reader = isAuthenticated ? username : "";
  const { unread, dividerId } = useUnread(messages, isScrolledUp, reader);

  // Rejoining after a dropped connection: connected, but not back in the
  // room yet, so a message would be refused
  const isInRoom = connectionStatus.connected && !isRejoining;
  const canSend = isInRoom && isAuthenticated;

  const { hueFor, roomStyle } = useRoomColours(
    messages,
    aiParticipantList,
    privateChatAis,
  );

  // The sidebar and the drawer show the same list
  const roster = {
    participants,
    aiParticipants: aiParticipantList,
    typingUsers,
    typingAIs,
    onAISelect: onModelSelect,
    privateRoster,
  };

  return (
    <VoiceContext value={hueFor}>
      <div className="flex h-dvh overflow-hidden bg-canvas text-fg">
        <main
          className="room-tinted relative isolate flex min-w-0 flex-1 flex-col"
          style={roomStyle}
        >
          <RoomAura />
          <CircuitBackdrop />
          <ChatHeader
            topic={roomInfo?.topic}
            isConnected={isInRoom}
            isAuthenticated={isAuthenticated}
            onLoginOpen={login.open}
            onSettingsOpen={menu.open}
            onParticipantsOpen={participantsDrawer.open}
            participantCount={participants.length + activeAiCount}
          />

          {isPrivateChat && onPrivateConversationEnd && (
            <PrivateChatBanner
              ais={privateChatAis}
              onLeave={onPrivateConversationEnd}
              onAddModels={participantsDrawer.open}
            />
          )}

          <SettingsModal
            isOpen={menu.isOpen}
            isVisible={menu.isVisible}
            onClose={menu.close}
            onLoginOpen={login.open}
            theme={theme}
            toggleTheme={toggleTheme}
            isAuthenticated={isAuthenticated}
            onLogout={onLogout}
          />

          <LoginModal
            isOpen={login.isOpen}
            isVisible={login.isVisible}
            onClose={login.close}
            username={username}
            onUsernameChange={onUsernameChange}
            onJoin={onJoin}
            connectionStatus={connectionStatus}
          />

          <div
            className="thin-scrollbar fade-top min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
            ref={containerRef}
          >
            <div className={`${COLUMN_CLASSES} pb-6 pt-4`}>
              <UnfoldContext value={syncFollowing}>
                <MessageList
                  messages={messages}
                  messagesById={messagesById}
                  aiParticipants={aiParticipantList}
                  participants={participants}
                  onReply={canSend ? startReply : undefined}
                  username={reader}
                  firstUnreadId={dividerId ?? undefined}
                  isFoldable={!isPrivateChat || privateChatAis.length > 1}
                  onStarterPick={isAuthenticated ? pickStarter : undefined}
                />
              </UnfoldContext>
              <div ref={endRef} />
            </div>
          </div>

          <footer className="relative shrink-0 px-3 pb-3 sm:px-6 sm:pb-5">
            {isScrolledUp && (
              <JumpToLatest
                unread={unread}
                aiParticipants={aiParticipantList}
                username={reader}
                onScrollToBottom={scrollToBottom}
              />
            )}

            <div className={`${COLUMN_CLASSES} space-y-2`}>
              <TypingIndicator
                typingUsers={typingUsers}
                typingAIs={typingAIs}
                aiParticipants={aiParticipantList}
              />

              {error && <ErrorNotice message={error} />}

              <AIStatusNotice
                aiStatus={aiStatus}
                isAuthenticated={isAuthenticated}
              />

              <MessageInput
                hasChatTip={isAuthenticated && !isPrivateChat}
                onSendMessage={sendMessage}
                restoredDraft={rejectedDraft}
                starter={starter}
                onTypingStart={onTypingStart}
                onTypingStop={onTypingStop}
                disabled={!canSend}
                onJoin={isAuthenticated ? undefined : login.open}
                replyingTo={replyingTo}
                onCancelReply={cancelReply}
                aiParticipants={aiParticipantList}
                usernames={usernames}
              />
            </div>
          </footer>
        </main>

        <ParticipantsDrawer
          isOpen={participantsDrawer.isOpen}
          isVisible={participantsDrawer.isVisible}
          onClose={participantsDrawer.close}
          {...roster}
        />

        <ParticipantsList {...roster} />
      </div>
    </VoiceContext>
  );
};

export default ChatView;
