/**
 * AI Chat Real-time Server
 * Express + Socket.IO server for real-time Vibe chat
 */

// First: other modules read the environment while they load
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import { ChatOrchestrator } from "@ai-chat/core";
import { SocketController } from "./controllers/SocketController.js";
import { MetricsService } from "./services/MetricsService.js";
import { createRedisClient, type RedisClient } from "./services/RedisClient.js";
import { ChatAssistantService } from "./services/ChatAssistantService.js";
import { checkChroma, checkRedis } from "./services/dependencyHealth.js";
import {
  createApiRouter,
  createHealthRouter,
  registerStaticAssets,
} from "./routes/index.js";
import { initializeAISystem } from "./services/aiOrchestrator.js";
import {
  createGracefulShutdownHandler,
  createServerCleanup,
} from "./utils/serverLifecycle.js";
import { describeError } from "./utils/socketErrors.js";
import { allowedOrigins, clientUrl, port } from "./config/serverConfig.js";

const app = express();
const server = createServer(app);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: false,
    methods: ["GET", "POST"],
  },
});

// Filled in by startServer; the routes answer 503 until then
const routeState: {
  socketController?: SocketController;
  metricsService?: MetricsService;
  // null once startup gave up on Redis, undefined before it tried
  redisClient?: RedisClient | null;
} = {};
const getSocketController = () => routeState.socketController;
const getMetricsService = () => routeState.metricsService;
const getRedisClient = () => routeState.redisClient;

// No route reads a request body, so there is no body parser
app.use(cors());

registerStaticAssets(app);

app.use(
  createHealthRouter({
    checks: {
      redis: () =>
        checkRedis(getRedisClient(), {
          configured: Boolean(process.env.REDIS_URL),
        }),
      chroma: () => checkChroma(process.env.CHROMA_URL),
    },
  }),
);
app.use(createApiRouter({ getSocketController, getMetricsService }));

/**
 * Start @Chat without holding up the server: it answers once its agent and
 * code index are ready, and until then (or if that fails) mentions of it are
 * left to the room's AIs - `shouldHandle` is false while it has no agent.
 * Returns null when it cannot even be constructed.
 */
const startChatAssistant = (
  orchestrator: ChatOrchestrator,
): ChatAssistantService | null => {
  const warnDisabled = (error: unknown) =>
    console.warn(
      `⚠️  Chat assistant disabled: ${(error instanceof Error && error.message) || "initialisation failed"}`,
    );
  try {
    const assistant = new ChatAssistantService();
    assistant
      .initialise()
      .then(() => {
        console.info("💬 Chat assistant enabled for @Chat mentions.");
        // Room AIs' prompts mention @Chat only once it can answer
        orchestrator.setChatAssistant({
          canFileIssues: assistant.canFileIssues,
          canReadCode: assistant.canReadCode,
        });
      })
      .catch((error) => {
        orchestrator.setChatAssistant(null);
        warnDisabled(error);
      });
    return assistant;
  } catch (error) {
    warnDisabled(error);
    return null;
  }
};

type Dependencies = Parameters<typeof createServerCleanup>[0];

const registerShutdown = (cleanup: () => Promise<void>): void => {
  const handleShutdown = createGracefulShutdownHandler({ server, io, cleanup });
  process.on("SIGTERM", () => handleShutdown("SIGTERM"));
  process.on("SIGINT", () => handleShutdown("SIGINT"));
};

const attachSocketController = (socketController: SocketController): void => {
  routeState.socketController = socketController;

  io.on("connection", (socket) => {
    console.info(`📱 New WebSocket connection: ${socket.id}`);
    socketController.handleConnection(socket);
  });

  // Debug Socket.IO events
  io.engine.on("connection_error", (err: Error) => {
    console.error("❌ Socket.IO connection error:", err.message);
  });
};

const logStartup = (): void => {
  console.info(`🚀 AI Chat Server running on port ${port}`);
  console.info(`📱 Client URL: ${clientUrl}`);
  console.info(`🔗 Socket.IO endpoint: http://localhost:${port}`);
  console.info(`📊 Health check: http://localhost:${port}/health`);
  console.info(
    `🩺 Dependency health: http://localhost:${port}/health/detailed`,
  );
  console.info(`📈 Stats API: http://localhost:${port}/api/stats`);
};

// Initialize and start server
const startServer = async (): Promise<void> => {
  // Filled in as they are created, so a failed start cleans up what exists
  const started: Dependencies = {
    chatOrchestrator: null,
    metricsService: null,
    redisClient: null,
  };
  try {
    // Initialize AI system (fast — health checks run in the background later)
    const { orchestrator, startBackgroundRevalidation } =
      await initializeAISystem();
    started.chatOrchestrator = orchestrator;
    const redisClient = await createRedisClient();
    started.redisClient = redisClient;
    routeState.redisClient = redisClient;

    const metricsService = new MetricsService(io, { redisClient });
    started.metricsService = metricsService;
    await metricsService.initialize();
    routeState.metricsService = metricsService;

    const socketController = new SocketController(
      io,
      orchestrator,
      metricsService,
      redisClient,
      { chatAssistantService: startChatAssistant(orchestrator) },
    );

    // Revalidate untrusted models in the background; failed models are
    // removed live and pushed to connected clients
    startBackgroundRevalidation({
      onParticipantsChanged: () => socketController.broadcastAIParticipants(),
    }).catch((error) => {
      console.warn(
        "⚠️  Background model revalidation failed:",
        describeError(error),
      );
    });

    attachSocketController(socketController);
    server.listen(port, logStartup);
    registerShutdown(createServerCleanup(started));
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    try {
      await createServerCleanup(started)();
    } catch (cleanupError) {
      console.error("⚠️  Additionally failed to clean up:", cleanupError);
    }
    process.exit(1);
  }
};

// Error handling
process.on(
  "unhandledRejection",
  (reason: unknown, promise: Promise<unknown>) => {
    console.error("Unhandled Rejection at:", promise, "reason:", reason);
  },
);

process.on("uncaughtException", (error: Error) => {
  console.error("Uncaught Exception:", error);
  process.exit(1);
});

// Start the server
startServer();
