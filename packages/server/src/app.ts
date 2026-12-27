/**
 * AI Chat Real-time Server
 * Express + Socket.IO server for real-time Vibe chat
 */

import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import { ChatOrchestrator } from "@ai-chat/core";
import { SocketController } from "./controllers/SocketController.js";
import { MetricsService } from "./services/MetricsService.js";
import { createRedisClient, type RedisClient } from "./services/RedisClient.js";
import { ChatAssistantService } from "./services/ChatAssistantService.js";
import { checkChroma, checkRedis } from "./services/dependencyHealth.js";
import {
  createHealthRouter,
  createMetricsRouter,
  createRoomsRouter,
  createStatsRouter,
  registerStaticAssets,
} from "./routes/index.js";
import { initializeAISystem } from "./services/aiOrchestrator.js";
import {
  createGracefulShutdownHandler,
  createServerCleanup,
} from "./utils/serverLifecycle.js";
import { allowedOrigins, clientUrl, port } from "./config/serverConfig.js";

dotenv.config();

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
app.use(createStatsRouter({ getSocketController }));
app.use(createMetricsRouter({ getMetricsService }));
app.use(createRoomsRouter({ getSocketController }));

/**
 * Start @Chat without holding up the server: it answers once its agent and
 * code index are ready, and until then (or if that fails) mentions of it are
 * left to the room's AIs - `shouldHandle` is false while it has no agent.
 * Returns null when it cannot even be constructed.
 */
const startChatAssistant = (
  orchestrator: ChatOrchestrator,
): ChatAssistantService | null => {
  const describe = (error: unknown) =>
    (error instanceof Error && error.message) || "initialisation failed";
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
        console.warn(`⚠️  Chat assistant disabled: ${describe(error)}`);
      });
    return assistant;
  } catch (error) {
    console.warn(`⚠️  Chat assistant disabled: ${describe(error)}`);
    return null;
  }
};

const registerShutdown = (dependencies: {
  chatOrchestrator: ChatOrchestrator;
  metricsService: MetricsService;
  redisClient: RedisClient | null;
}): void => {
  const handleShutdown = createGracefulShutdownHandler({
    server,
    io,
    cleanup: createServerCleanup(dependencies),
  });
  process.on("SIGTERM", () => handleShutdown("SIGTERM"));
  process.on("SIGINT", () => handleShutdown("SIGINT"));
};

// Initialize and start server
const startServer = async (): Promise<void> => {
  let redisClient: RedisClient | null = null;
  let metricsService: MetricsService | null = null;
  let chatOrchestrator: ChatOrchestrator | null = null;
  try {
    // Initialize AI system (fast — health checks run in the background later)
    const { orchestrator, startBackgroundRevalidation } =
      await initializeAISystem();
    chatOrchestrator = orchestrator;
    redisClient = await createRedisClient();
    routeState.redisClient = redisClient;

    // Create metrics service
    metricsService = new MetricsService(io, { redisClient });
    await metricsService.initialize();
    routeState.metricsService = metricsService;

    const chatAssistantService = startChatAssistant(orchestrator);

    if (!chatOrchestrator || !metricsService) {
      throw new Error("Failed to initialize server dependencies.");
    }

    // Create socket controller
    const socketController = new SocketController(
      io,
      chatOrchestrator,
      metricsService,
      redisClient,
      { chatAssistantService },
    );
    routeState.socketController = socketController;

    // Revalidate untrusted models in the background; failed models are
    // removed live and pushed to connected clients
    startBackgroundRevalidation({
      onParticipantsChanged: () => socketController.broadcastAIParticipants(),
    }).catch((error) => {
      console.warn(
        "⚠️  Background model revalidation failed:",
        error instanceof Error ? error.message : String(error),
      );
    });

    // Handle Socket.IO connections
    io.on("connection", (socket) => {
      console.info(`📱 New WebSocket connection: ${socket.id}`);
      socketController.handleConnection(socket);
    });

    // Debug Socket.IO events
    io.engine.on("connection_error", (err: Error) => {
      console.error("❌ Socket.IO connection error:", err.message);
    });

    // Start server
    server.listen(port, () => {
      console.info(`🚀 AI Chat Server running on port ${port}`);
      console.info(`📱 Client URL: ${clientUrl}`);
      console.info(`🔗 Socket.IO endpoint: http://localhost:${port}`);
      console.info(`📊 Health check: http://localhost:${port}/health`);
      console.info(
        `🩺 Dependency health: http://localhost:${port}/health/detailed`,
      );
      console.info(`📈 Stats API: http://localhost:${port}/api/stats`);
    });

    registerShutdown({ chatOrchestrator, metricsService, redisClient });
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    if (metricsService) {
      try {
        await metricsService.flushPersistence();
      } catch (flushError) {
        console.error(
          "⚠️  Additionally failed to flush metrics to Redis:",
          flushError,
        );
      }
    }
    if (chatOrchestrator) {
      chatOrchestrator.cleanup();
    }
    if (redisClient) {
      try {
        await redisClient.quit();
      } catch (redisError) {
        console.error(
          "⚠️  Additionally failed to close Redis connection:",
          redisError,
        );
      }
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
