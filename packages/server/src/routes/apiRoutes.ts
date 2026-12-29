/** The read-only JSON API over the running server's state. */
import { Router, type Request } from "express";
import type { SocketController } from "@/controllers/SocketController.js";
import type { MetricsService } from "@/services/MetricsService.js";

type ApiRouteDeps = {
  /** Both return undefined until startup has created the service. */
  getSocketController: () => SocketController | undefined;
  getMetricsService: () => MetricsService | undefined;
};

type ServiceRoute<Service> = {
  getService: () => Service | undefined;
  /** 503 body while the service is missing. */
  notReady: string;
  /** 500 body when reading from it throws. */
  failure: string;
  read: (service: Service, req: Request) => unknown;
};

const parseDuration = (value: unknown): number | undefined => {
  if (typeof value !== "string") return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const createApiRouter = ({
  getSocketController,
  getMetricsService,
}: ApiRouteDeps): Router => {
  const router = Router();

  const serve = <Service>(
    path: string,
    { getService, notReady, failure, read }: ServiceRoute<Service>,
  ) => {
    router.get(path, (req, res) => {
      try {
        const service = getService();
        if (!service) {
          res.status(503).json({ error: notReady });
          return;
        }
        res.json(read(service, req));
      } catch (error) {
        console.error(`${failure} (${path}):`, error);
        res.status(500).json({ error: failure });
      }
    });
  };

  const sockets = {
    getService: getSocketController,
    notReady: "Socket controller not ready",
  };
  const metrics = {
    getService: getMetricsService,
    notReady: "Metrics service not ready",
  };

  serve("/api/stats", {
    ...sockets,
    failure: "Failed to get stats",
    read: (controller) => controller.getStats(),
  });
  serve("/api/rooms", {
    ...sockets,
    failure: "Failed to get rooms",
    read: (controller) => controller.roomManager.getRoomList(),
  });
  serve("/api/metrics", {
    ...metrics,
    failure: "Failed to get metrics",
    read: (service) => service.getDetailedMetrics(),
  });
  serve("/api/metrics/history", {
    ...metrics,
    failure: "Failed to get metrics history",
    read: (service, req) =>
      service.getMetricsHistory(parseDuration(req.query.duration)),
  });

  return router;
};
