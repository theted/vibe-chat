/**
 * Main App Component - Real-time AI Chat Application
 */

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type FormEvent,
} from "react";
import { DEFAULT_ROOM_ID } from "@ai-chat/ai-configs";
import { useHistoryLoading } from "./hooks/useHistoryLoading";
import { isSocketConnected, useSocket } from "./hooks/useSocket";
import { usePrivateConversation } from "./hooks/usePrivateConversation";
import { useSlashCommands } from "./hooks/useSlashCommands";
import { useSocketEvents } from "./hooks/useSocketEvents";
import type { AIStatusByRoom } from "./hooks/socketEventHandlers";
import { useTheme } from "./hooks/useTheme";
import { useToasts } from "./hooks/useToasts";
import { usePreviewState } from "./hooks/usePreviewState";
import ToastContainer from "./components/ToastContainer";
import ChatView from "./components/ChatView";
import LoadingOverlay from "./components/LoadingOverlay";
import PromptViewerModal from "./components/PromptViewerModal";
import { AUTH_LOADING_TIMEOUT_MS, SERVER_URL } from "./constants/chat";
import {
  getStorageItem,
  removeStorageItem,
  setStorageItem,
} from "./utils/storage";
import { LEGACY_TRANSCRIPT_KEY, STORAGE_KEYS } from "./constants/storage";
import type {
  Message,
  ConnectionStatus,
  RoomInfo,
  Participant,
  TypingUser,
  TypingAI,
} from "./types";
import type { AiParticipant } from "./config/aiParticipants";

const INITIAL_ROOM_INFO: RoomInfo = { topic: "General discussion" };

const App = () => {
  // Core state
  const [username, setUsername] = useState("");
  const [isJoined, setIsJoined] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  // Seeded from the shared socket: coming back from the dashboard, it is
  // already connected and no "connect" event will come to say so
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    () => ({ connected: isSocketConnected() }),
  );
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [typingAIs, setTypingAIs] = useState<TypingAI[]>([]);
  const [aiStatusByRoom, setAiStatusByRoom] = useState<AIStatusByRoom>({});
  const [hasSavedUsername, setHasSavedUsername] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [roomInfo, setRoomInfo] = useState<RoomInfo>(INITIAL_ROOM_INFO);
  const [error, setError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  // null until the server reports; see usePreviewState for why [] differs
  const [aiParticipants, setAiParticipants] = useState<AiParticipant[] | null>(
    null,
  );

  // Hooks
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast } = useToasts();
  const { isHistoryLoading, setIsHistoryLoading } = useHistoryLoading(
    connectionStatus.connected,
  );
  const { on, off, emit, restart } = useSocket(SERVER_URL);
  const {
    setPreviewMessages,
    previewParticipants,
    setPreviewParticipants,
    previewAiParticipants,
    setPreviewAiParticipants,
    previewMessagesRef,
    previewParticipantsRef,
    previewAiParticipantsRef,
  } = usePreviewState();

  // Refs
  const usernameRef = useRef("");
  const isJoinedRef = useRef(false);

  // Keep refs in sync
  useEffect(() => {
    usernameRef.current = username || "";
  }, [username]);
  useEffect(() => {
    isJoinedRef.current = isJoined;
  }, [isJoined]);

  // Socket events - consume returned helpers to avoid duplicate implementations
  const { sendMessage, joinRoom, startTyping, stopTyping, rejectedDraft } =
    useSocketEvents({
      on,
      off,
      emit,
      setConnectionStatus,
      setIsJoined,
      setRoomInfo,
      setParticipants,
      setAiParticipants,
      setMessages,
      setTypingUsers,
      setTypingAIs,
      setAiStatusByRoom,
      setIsHistoryLoading,
      setError,
      setIsAuthLoading,
      setHasSavedUsername,
      setPreviewMessages,
      setPreviewParticipants,
      setPreviewAiParticipants,
      isJoinedRef,
      previewMessagesRef,
      previewParticipantsRef,
      previewAiParticipantsRef,
      usernameRef,
      showToast,
    });

  const { runCommand, lastPrompt, promptViewer } = useSlashCommands({
    on,
    off,
    emit,
    setMessages,
    setPreviewMessages,
    isJoinedRef,
    showToast,
  });

  // Load saved username on mount
  useEffect(() => {
    removeStorageItem(LEGACY_TRANSCRIPT_KEY);
    const saved = getStorageItem(STORAGE_KEYS.USERNAME);
    if (saved) {
      setUsername(saved);
      setHasSavedUsername(true);
    } else {
      setIsAuthLoading(false);
    }
  }, []);

  // Join with the saved name once connected, and rejoin after a dropped
  // connection - into the room the user was in, so a private chat stays
  // private instead of the next message landing in the main room
  const lastRoomId = roomInfo.roomId ?? DEFAULT_ROOM_ID;
  useEffect(() => {
    if (
      hasSavedUsername &&
      connectionStatus.connected &&
      !isJoined &&
      username
    ) {
      joinRoom(username, lastRoomId);
    }
  }, [
    connectionStatus.connected,
    hasSavedUsername,
    isJoined,
    joinRoom,
    lastRoomId,
    username,
  ]);

  useEffect(() => {
    if (isJoined) setIsAuthLoading(false);
  }, [isJoined]);

  // Nothing else clears the overlay when the join never comes back: with a
  // saved username and an unreachable server the app sat on "checking your
  // session" indefinitely, with no error and no way to reach the login form.
  useEffect(() => {
    if (!isAuthLoading) return;
    const timer = setTimeout(
      () => setIsAuthLoading(false),
      AUTH_LOADING_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [isAuthLoading]);

  // Switching rooms must not carry the previous room's transcript across
  const resetConversationView = useCallback(() => {
    setPreviewMessages([]);
    setMessages([]);
    setIsHistoryLoading(true);
    setTypingUsers([]);
    setTypingAIs([]);
  }, [setIsHistoryLoading, setPreviewMessages]);

  const {
    privateChatAis,
    privateRoster,
    isPrivateChat,
    selectModel,
    leavePrivateConversation,
  } = usePrivateConversation({
    roomInfo,
    aiParticipants: (isJoined ? aiParticipants : previewAiParticipants) ?? [],
    usernameRef,
    joinRoom,
    resetConversationView,
  });

  // Handlers
  // The join is sent here only: the saved-name flag is set when the server
  // answers ROOM_JOINED, so the auto-join effect above doesn't send a second
  const handleJoinRoom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (username.trim()) {
      setStorageItem(STORAGE_KEYS.USERNAME, username.trim());
      joinRoom(username.trim(), DEFAULT_ROOM_ID);
    }
  };

  // The server keeps a socket in its room until it disconnects, so logging
  // out reconnects as a guest; otherwise the room's messages kept arriving
  const handleLogout = () => {
    removeStorageItem(STORAGE_KEYS.USERNAME);
    setUsername("");
    setIsJoined(false);
    setRoomInfo(INITIAL_ROOM_INFO);
    // From a private chat there is no preview to show (switching rooms
    // dropped it); the reconnect sends the main room's history
    setMessages([...previewMessagesRef.current]);
    setIsHistoryLoading(true);
    setTypingUsers([]);
    setTypingAIs([]);
    setError(null);
    setHasSavedUsername(false);
    setIsAuthLoading(false);
    restart();
  };

  /** False when the composer should keep the draft (a refused command). */
  const handleSendMessage = (
    content: string,
    replyToMessageId?: string,
  ): boolean => {
    const outcome = runCommand(content);
    if (outcome === "none") sendMessage(content, replyToMessageId);
    return outcome !== "rejected";
  };

  return (
    <>
      <LoadingOverlay visible={isAuthLoading} />
      {!isAuthLoading && (
        <ChatView
          theme={theme}
          toggleTheme={toggleTheme}
          connectionStatus={connectionStatus}
          roomInfo={roomInfo}
          username={username}
          isAuthenticated={isJoined}
          participants={isJoined ? participants : previewParticipants}
          messages={messages}
          isHistoryLoading={isHistoryLoading}
          typingUsers={typingUsers}
          typingAIs={typingAIs}
          aiStatus={
            aiStatusByRoom[(isJoined && roomInfo.roomId) || DEFAULT_ROOM_ID]
          }
          onLogout={handleLogout}
          onJoin={handleJoinRoom}
          onUsernameChange={setUsername}
          onSendMessage={handleSendMessage}
          rejectedDraft={rejectedDraft}
          onTypingStart={startTyping}
          onTypingStop={stopTyping}
          onModelSelect={selectModel}
          onPrivateConversationEnd={leavePrivateConversation}
          isPrivateChat={isPrivateChat}
          privateChatAis={privateChatAis}
          privateRoster={privateRoster}
          error={error}
          aiParticipants={isJoined ? aiParticipants : previewAiParticipants}
        />
      )}
      <PromptViewerModal
        prompt={lastPrompt}
        isOpen={promptViewer.isOpen}
        isVisible={promptViewer.isVisible}
        onClose={promptViewer.close}
      />
      <ToastContainer toasts={toasts} />
    </>
  );
};

export default App;
