/**
 * Main App Component - Real-time AI Chat Application
 */

import type { FormEvent } from "react";
import ChatView from "./components/ChatView";
import LoadingOverlay from "./components/LoadingOverlay";
import PromptViewerModal from "./components/PromptViewerModal";
import ToastContainer from "./components/ToastContainer";
import type { AiParticipant } from "./config/aiParticipants";
import { SERVER_URL } from "./constants/chat";
import { useChatSession } from "./hooks/useChatSession";
import { usePrivateConversation } from "./hooks/usePrivateConversation";
import { useSlashCommands } from "./hooks/useSlashCommands";
import { useSocket } from "./hooks/useSocket";
import { useTheme } from "./hooks/useTheme";
import { useToasts } from "./hooks/useToasts";

const NO_AI_PARTICIPANTS: AiParticipant[] = [];

const App = () => {
  const { theme, toggleTheme } = useTheme();
  const { toasts, showToast } = useToasts();
  const socket = useSocket(SERVER_URL);
  const session = useChatSession({ socket, showToast });
  const { runCommand, lastPrompt, promptViewer } = useSlashCommands({
    socket,
    showToast,
  });
  const {
    privateChatAis,
    privateRoster,
    isPrivateChat,
    selectModel,
    leavePrivateConversation,
  } = usePrivateConversation({
    roomInfo: session.roomInfo,
    aiParticipants: session.aiParticipants ?? NO_AI_PARTICIPANTS,
    username: session.username,
    switchRoom: session.switchRoom,
  });

  const handleJoin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    session.logIn();
  };

  /** False when the composer should keep the draft (a refused command). */
  const handleSendMessage = (
    content: string,
    replyToMessageId?: string,
  ): boolean => {
    const outcome = runCommand(content);
    if (outcome === "none") session.sendMessage(content, replyToMessageId);
    return outcome !== "rejected";
  };

  return (
    <>
      <LoadingOverlay visible={session.isAuthLoading} />
      {!session.isAuthLoading && (
        <ChatView
          theme={theme}
          toggleTheme={toggleTheme}
          connectionStatus={session.connectionStatus}
          roomInfo={session.roomInfo}
          username={session.username}
          isAuthenticated={session.isJoined}
          isRejoining={session.isRejoining}
          participants={session.participants}
          messages={session.messages}
          typingUsers={session.typingUsers}
          typingAIs={session.typingAIs}
          aiStatus={session.aiStatus}
          onLogout={session.logOut}
          onJoin={handleJoin}
          onUsernameChange={session.setUsername}
          onSendMessage={handleSendMessage}
          rejectedDraft={session.rejectedDraft}
          onTypingStart={session.startTyping}
          onTypingStop={session.stopTyping}
          onModelSelect={selectModel}
          onPrivateConversationEnd={leavePrivateConversation}
          isPrivateChat={isPrivateChat}
          privateChatAis={privateChatAis}
          privateRoster={privateRoster}
          error={session.error}
          aiParticipants={session.aiParticipants}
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
