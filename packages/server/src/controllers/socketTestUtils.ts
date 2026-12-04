/**
 * Test doubles for socket handlers: a socket and an `io` that record what
 * they were asked to emit and which rooms the socket is in, plus a handler
 * context backed by the real RoomManager.
 */

import type { Socket } from "socket.io";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import { RoomManager } from "@/managers/RoomManager.js";
import type { ChatMessage, ConnectedUser } from "@/types.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

export type Emitted = { event: string; payload: unknown };
export type Broadcast = Emitted & { rooms: string[] };

export type FakeSocket = Socket & {
  /** Sent to this socket only. */
  sent: Emitted[];
  /** Sent through `socket.to(room)`: the room, minus this socket. */
  relayed: Broadcast[];
};

const toRooms = (rooms: string | string[]): string[] =>
  Array.isArray(rooms) ? rooms : [rooms];

export const makeFakeSocket = (id = "socket-1"): FakeSocket => {
  const sent: Emitted[] = [];
  const relayed: Broadcast[] = [];
  const rooms = new Set<string>([id, PREVIEW_ROOM_ID]);
  return {
    id,
    rooms,
    sent,
    relayed,
    handshake: { headers: {}, address: "203.0.113.7" },
    emit: (event: string, payload: unknown) => sent.push({ event, payload }),
    join: (room: string) => rooms.add(room),
    leave: (room: string) => rooms.delete(room),
    to: (room: string | string[]) => ({
      emit: (event: string, payload: unknown) =>
        relayed.push({ rooms: toRooms(room), event, payload }),
    }),
  } as unknown as FakeSocket;
};

export const eventsOf = (list: Emitted[], event: string): unknown[] =>
  list.filter((entry) => entry.event === event).map((entry) => entry.payload);

type FakeContextOptions = {
  /** Ids of AIs the orchestrator has loaded. */
  aiIds?: string[];
  /** Stored history per room, as Redis would return it. */
  history?: Record<string, ChatMessage[]>;
  /** Ids of connected sockets, for the reserved-room check. */
  socketIds?: string[];
};

/**
 * A handler context with a real RoomManager and recording stand-ins for
 * everything that talks to the outside.
 */
export const makeFakeContext = ({
  aiIds = [],
  history = {},
  socketIds = [],
}: FakeContextOptions = {}) => {
  const broadcasts: Broadcast[] = [];
  const orchestratorCalls: { method: string; args: unknown[] }[] = [];
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      orchestratorCalls.push({ method, args });
    };
  const connectedUsers = new Map<string, ConnectedUser>();
  const roomManager = new RoomManager();
  const services = new Map(aiIds.map((id) => [id, { id }]));

  const context = {
    connectedUsers,
    roomManager,
    previewRoomId: PREVIEW_ROOM_ID,
    io: {
      sockets: { sockets: new Set(socketIds) },
      to: (rooms: string | string[]) => ({
        emit: (event: string, payload: unknown) =>
          broadcasts.push({ rooms: toRooms(rooms), event, payload }),
      }),
    },
    chatOrchestrator: {
      aiServices: services,
      contextManager: {},
      findAIByNormalizedAlias: () => null,
      clearRoomAllowedAIs: record("clearRoomAllowedAIs"),
      setRoomAllowedAIs: record("setRoomAllowedAIs"),
      setRoomDirectOnly: record("setRoomDirectOnly"),
      setRoomPrivateGroup: record("setRoomPrivateGroup"),
      copyRoomContext: record("copyRoomContext"),
      addMessage: record("addMessage"),
      changeTopic: record("changeTopic"),
      wakeUpAIs: record("wakeUpAIs"),
      putAIsToSleep: record("putAIsToSleep"),
      getReplyFields: () => null,
      getRoomAIStatus: (roomId: string) => ({
        roomId,
        isAsleep: false,
        remaining: 10,
        maxMessages: 10,
        messageCount: 0,
      }),
    },
    metricsService: {
      updateActiveUsers: () => undefined,
      updateActiveRooms: () => undefined,
      recordUserMessage: () => undefined,
      recordAIMessage: () => undefined,
    },
    messageHistory: {
      getRecentMessages: async (roomId: string) => history[roomId] ?? [],
      copyRoomHistory: async () => undefined,
      storeMessage: async () => undefined,
    },
    chatAssistant: {
      service: null,
      shouldHandle: () => false,
      trigger: async () => undefined,
    },
    rateLimiter: { check: async () => ({ allowed: true, remaining: 1 }) },
    getActiveAIParticipants: () => aiIds.map((id) => ({ id })),
    sendRecentMessages: async () => undefined,
  } as unknown as SocketHandlerContext;

  return {
    context,
    broadcasts,
    orchestratorCalls,
    connectedUsers,
    roomManager,
  };
};
