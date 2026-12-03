import { describe, expect, it } from "bun:test";
import type { Server } from "http";
import type { Server as SocketServer } from "socket.io";

import { createGracefulShutdownHandler } from "./serverLifecycle.js";

const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createGracefulShutdownHandler", () => {
  it("closes the sockets, runs cleanup, then exits cleanly", async () => {
    const steps: string[] = [];
    const io = {
      close: (done: () => void) => {
        steps.push("io.close");
        done();
      },
    } as unknown as SocketServer;
    const server = {
      close: () => steps.push("server.close"),
    } as unknown as Server;

    createGracefulShutdownHandler({
      server,
      io,
      cleanup: async () => {
        steps.push("cleanup");
      },
      exit: (code) => steps.push(`exit ${code}`),
    })("SIGTERM");
    await nextTick();

    // io.close() also closes the HTTP server it is attached to
    expect(steps).toEqual(["io.close", "cleanup", "exit 0"]);
  });

  it("exits anyway when closing never finishes", async () => {
    const exits: number[] = [];
    const io = { close: () => undefined } as unknown as SocketServer;

    createGracefulShutdownHandler({
      server: {} as Server,
      io,
      cleanup: async () => undefined,
      exit: (code) => exits.push(code),
      timeoutMs: 5,
    })("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(exits).toEqual([1]);
  });

  it("still exits when cleanup fails, and ignores a second signal", async () => {
    const exits: number[] = [];
    let closes = 0;
    const handle = createGracefulShutdownHandler({
      server: {
        close: (done: () => void) => {
          closes += 1;
          done();
        },
      } as unknown as Server,
      cleanup: async () => {
        throw new Error("Redis is gone");
      },
      exit: (code) => exits.push(code),
    });

    handle("SIGTERM");
    handle("SIGINT");
    await nextTick();

    expect(closes).toBe(1);
    expect(exits).toEqual([0]);
  });
});
