import type { Server } from "http";
import type { Server as SocketServer } from "socket.io";
import type { ChatOrchestrator } from "@ai-chat/core";
import type { MetricsService } from "../services/MetricsService.js";
import type { RedisClient } from "../services/RedisClient.js";

/** How long a shutdown may take before the process exits anyway. */
export const SHUTDOWN_TIMEOUT_MS = 10_000;

interface CleanupDependencies {
  chatOrchestrator: ChatOrchestrator | null;
  metricsService: MetricsService | null;
  redisClient: RedisClient | null;
}

interface ShutdownDependencies {
  server: Server;
  /** Closed first: open sockets keep `server.close` from ever calling back. */
  io?: SocketServer;
  cleanup: () => Promise<void>;
  /** Injectable for tests; defaults to process.exit. */
  exit?: (code: number) => void;
  timeoutMs?: number;
}

/**
 * Creates a cleanup handler for server shutdown sequences.
 */
export const createServerCleanup =
  ({ chatOrchestrator, metricsService, redisClient }: CleanupDependencies) =>
  async (): Promise<void> => {
    if (chatOrchestrator) {
      chatOrchestrator.cleanup();
    }
    if (metricsService) {
      metricsService.stop();
      await metricsService.flushPersistence();
    }
    if (redisClient) {
      try {
        await redisClient.quit();
        console.info("✅ Redis connection closed");
      } catch (error) {
        console.error("⚠️  Failed to close Redis connection:", error);
      }
    }
  };

/**
 * Creates a handler for graceful shutdown signals: disconnect the sockets,
 * stop accepting connections, run cleanup, exit. If any of that stalls, the
 * process exits after `timeoutMs` rather than waiting for a SIGKILL that
 * would skip the metrics flush.
 */
export const createGracefulShutdownHandler = ({
  server,
  io,
  cleanup,
  exit = (code) => process.exit(code),
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
}: ShutdownDependencies) => {
  let isShuttingDown = false;
  return (signal: string) => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    console.info(`🛑 Received ${signal}, shutting down gracefully...`);

    const forceExit = setTimeout(() => {
      console.error(
        `⚠️  Shutdown did not finish within ${timeoutMs}ms, exiting anyway`,
      );
      exit(1);
    }, timeoutMs);
    forceExit.unref?.();

    const finish = () => {
      console.info("✅ Server closed");
      cleanup()
        .catch((error) => {
          console.error("⚠️  Cleanup failed during shutdown:", error);
        })
        .finally(() => {
          clearTimeout(forceExit);
          exit(0);
        });
    };

    // io.close() disconnects every client and closes the HTTP server it is
    // attached to; without it one open tab kept server.close() waiting
    if (io) {
      io.close(finish);
    } else {
      server.close(finish);
    }
  };
};
