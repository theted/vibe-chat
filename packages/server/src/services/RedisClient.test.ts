import { afterEach, describe, expect, it } from "bun:test";
import { createServer, type AddressInfo, type Socket } from "net";
import { createRedisClient, startTransaction } from "./RedisClient.js";

const ORIGINAL_REDIS_URL = process.env.REDIS_URL;

describe("createRedisClient", () => {
  afterEach(() => {
    if (ORIGINAL_REDIS_URL === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = ORIGINAL_REDIS_URL;
  });

  it("returns null when REDIS_URL is not set", async () => {
    delete process.env.REDIS_URL;

    expect(await createRedisClient()).toBeNull();
  });

  // The server awaits this before listening. node-redis's default strategy retried forever, so an
  // unreachable Redis kept the server from ever starting (and E2E red since September 2026).
  it("gives up on an unreachable Redis instead of waiting forever", async () => {
    // Port 1 refuses at once: Redis down, without depending on the network.
    process.env.REDIS_URL = "redis://127.0.0.1:1";
    const startedAt = Date.now();

    expect(await createRedisClient({ connectBudgetMs: 300 })).toBeNull();
    expect(Date.now() - startedAt).toBeLessThan(3_000);
  });
});

/** Answers every command with OK, until `stop` takes it down like a restart. */
const startFakeRedis = async () => {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("data", (data) => {
      const commands = data.toString().match(/^\*/gm)?.length ?? 0;
      socket.write("+OK\r\n".repeat(commands));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `redis://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => {
      server.close();
      sockets.forEach((socket) => socket.destroy());
    },
  };
};

const outcomeWithin = (command: Promise<unknown>, ms: number) =>
  Promise.race([
    command.then(
      () => "resolved",
      () => "rejected",
    ),
    new Promise((resolve) => setTimeout(() => resolve("still waiting"), ms)),
  ]);

describe("a Redis client that lost its connection", () => {
  afterEach(() => {
    if (ORIGINAL_REDIS_URL === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = ORIGINAL_REDIS_URL;
  });

  // Every posted message awaits its history write and rate-limit check, so
  // commands held until Redis returns stopped the whole chat
  it("fails commands and transactions at once instead of holding them until Redis returns", async () => {
    const redis = await startFakeRedis();
    process.env.REDIS_URL = redis.url;
    const client = await createRedisClient();
    if (!client) throw new Error("did not connect");

    const lost = new Promise((resolve) => client.once("error", resolve));
    redis.stop();
    await lost;

    expect(await outcomeWithin(client.get("key"), 100)).toBe("rejected");
    expect(() => startTransaction(client)).toThrow("Redis is not connected");
    await client.disconnect();
  });
});
