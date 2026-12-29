/**
 * Test doubles for the socket layer: sockets, an `io` and an orchestrator
 * that record what they are asked to do, and a handler context built from
 * them around the real RoomManager.
 */

import { EventEmitter } from "node:events";
import type { ChatOrchestrator } from "@ai-chat/core";
import type { Server, Socket } from "socket.io";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import { RoomManager } from "@/managers/RoomManager.js";
import type { MessageHistoryService } from "@/services/MessageHistoryService.js";
import type { MetricsService } from "@/services/MetricsService.js";
import { RateLimiter } from "@/services/RateLimiter.js";
import { createRecentMessageIds } from "@/services/recentMessageIds.js";
import type {
  ActiveAIParticipant,
  ChatMessage,
  ConnectedUser,
} from "@/types.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

type Emitted = { event: string; payload: unknown };
type Broadcast = Emitted & { rooms: string[] };

/**
 * Everything emitted, in order, as "<audience> <event>": the one record
 * sockets and `io` can share to pin the order clients see events in.
 */
export type WireLog = string[];

/** A partial double typed as the real thing, member names checked. */
export const stub = <T extends object>(members: {
  [Key in keyof T]?: unknown;
}): T => members as T;

const toRooms = (rooms: string | string[]): string[] =>
  Array.isArray(rooms) ? rooms : [rooms];

export type FakeSocket = Socket & {
  /** Sent to this socket only. */
  sent: Emitted[];
  /** Sent through `socket.to(room)`: the room, minus this socket. */
  relayed: Broadcast[];
  /** Deliver an event as if the client had sent it. */
  receive: (event: string, ...args: unknown[]) => unknown;
};

export const makeFakeSocket = (
  id = "socket-1",
  wire: WireLog = [],
): FakeSocket => {
  const sent: Emitted[] = [];
  const relayed: Broadcast[] = [];
  const rooms = new Set<string>([id, PREVIEW_ROOM_ID]);
  const listeners = new Map<string, (...args: unknown[]) => unknown>();
  return stub<FakeSocket>({
    id,
    rooms,
    sent,
    relayed,
    receive: (event: string, ...args: unknown[]) =>
      listeners.get(event)?.(...args),
    handshake: { headers: {}, address: "203.0.113.7" },
    use: () => undefined,
    on: (event: string, listener: (...args: unknown[]) => unknown) =>
      listeners.set(event, listener),
    emit: (event: string, payload: unknown) => {
      sent.push({ event, payload });
      wire.push(`${id} ${event}`);
    },
    join: (room: string) => rooms.add(room),
    leave: (room: string) => rooms.delete(room),
    to: (target: string | string[]) => ({
      emit: (event: string, payload: unknown) => {
        relayed.push({ rooms: toRooms(target), event, payload });
        wire.push(`${toRooms(target).join("+")}-except-${id} ${event}`);
      },
    }),
  });
};

/** An `io` with the given sockets connected; more can be added to the map. */
export const makeFakeIo = (sockets: Socket[] = [], wire: WireLog = []) => {
  const broadcasts: Broadcast[] = [];
  const connected = new Map(sockets.map((socket) => [socket.id, socket]));
  const io = stub<Server>({
    sockets: { sockets: connected },
    emit: (event: string) => wire.push(`everyone ${event}`),
    to: (rooms: string | string[]) => ({
      emit: (event: string, payload: unknown) => {
        broadcasts.push({ rooms: toRooms(rooms), event, payload });
        wire.push(`${toRooms(rooms).join("+")} ${event}`);
      },
    }),
  });
  return { io, broadcasts, connected };
};

export const eventsOf = (list: Emitted[], event: string): unknown[] =>
  list.filter((entry) => entry.event === event).map((entry) => entry.payload);

/** An orchestrator that emits events and records the calls made to it. */
export const makeFakeOrchestrator = ({
  aiIds = [],
  members = {},
}: {
  /** Ids of AIs the orchestrator has loaded. */
  aiIds?: string[];
  members?: Parameters<typeof stub<ChatOrchestrator>>[0];
} = {}) => {
  const calls: { method: string; args: unknown[] }[] = [];
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
    };
  const services = new Map(aiIds.map((id) => [id, { id }]));
  const orchestrator = Object.assign(
    new EventEmitter(),
    stub<ChatOrchestrator>({
      aiServices: services,
      contextManager: { getContextForAI: () => [] },
      findAIByNormalizedAlias: (normalized: string | null | undefined) =>
        [...services.values()].find(
          ({ id }) => id.toLowerCase().replace(/[^a-z0-9]/g, "") === normalized,
        ) ?? null,
      clearRoomAllowedAIs: record("clearRoomAllowedAIs"),
      setRoomAllowedAIs: record("setRoomAllowedAIs"),
      setRoomDirectOnly: record("setRoomDirectOnly"),
      setRoomPrivateGroup: record("setRoomPrivateGroup"),
      copyRoomContext: record("copyRoomContext"),
      clearRoom: record("clearRoom"),
      addMessage: record("addMessage"),
      getReplyFields: () => null,
      getLatestPrompt: () => null,
      getRoomAIStatus: (roomId: string) => ({
        roomId,
        isAsleep: false,
        remaining: 10,
        maxMessages: 10,
        messageCount: 0,
      }),
      ...members,
    }),
  );
  return { orchestrator, calls };
};

type FakeContextOptions = Parameters<typeof makeFakeOrchestrator>[0] & {
  /** Stored history per room, as Redis would return it. */
  history?: Record<string, ChatMessage[]>;
  /** Connected sockets, for the reserved-room and seat checks. */
  sockets?: Socket[];
};

/**
 * A handler context with a real RoomManager and recording stand-ins for
 * everything that talks to the outside.
 */
export const makeFakeContext = ({
  aiIds = [],
  members,
  history = {},
  sockets,
}: FakeContextOptions = {}) => {
  const { io, broadcasts } = makeFakeIo(sockets);
  const { orchestrator, calls } = makeFakeOrchestrator({ aiIds, members });
  const connectedUsers = new Map<string, ConnectedUser>();
  const roomManager = new RoomManager();

  const context: SocketHandlerContext = {
    connectedUsers,
    roomManager,
    previewRoomId: PREVIEW_ROOM_ID,
    io,
    chatOrchestrator: orchestrator,
    metricsService: stub<MetricsService>({
      updateActiveUsers: () => undefined,
      updateActiveRooms: () => undefined,
      recordUserMessage: () => undefined,
      recordAIMessage: () => undefined,
    }),
    messageHistory: stub<MessageHistoryService>({
      getRecentMessages: async (roomId: string) => history[roomId] ?? [],
      copyRoomHistory: async () => undefined,
      storeMessage: async () => undefined,
      clearRoom: async () => undefined,
    }),
    chatAssistant: stub<SocketHandlerContext["chatAssistant"]>({
      service: null,
      shouldHandle: () => false,
      trigger: async () => undefined,
    }),
    rateLimiter: new RateLimiter(),
    clearRoomLimiter: new RateLimiter({ maxMessages: 1 }),
    recentMessageIds: createRecentMessageIds(),
    getActiveAIParticipants: () =>
      aiIds.map((id) => stub<ActiveAIParticipant>({ id })),
    sendRecentMessages: async () => undefined,
  };

  return {
    context,
    broadcasts,
    orchestratorCalls: calls,
    connectedUsers,
    roomManager,
  };
};
