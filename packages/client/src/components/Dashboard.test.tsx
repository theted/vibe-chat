import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { INITIAL_METRICS } from "@/config/dashboard";
import { formatDateTime } from "@/utils/formatters";
import Dashboard from "./Dashboard";

const { mockHandlers, mockEmit, mockSocket } = vi.hoisted(() => {
  const mockHandlers: Record<string, (data: unknown) => void> = {};
  const mockEmit = vi.fn();
  // One object, like the real hook's stable callbacks: new functions on
  // every render would re-run the dashboard's subscribe effect each time
  const api = {
    on: (event: string, callback: (data: unknown) => void) => {
      mockHandlers[event] = callback;
    },
    off: vi.fn(),
    emit: mockEmit,
  };
  return { mockHandlers, mockEmit, mockSocket: { isConnected: false, api } };
});

vi.mock("@/hooks/useSocket", () => ({
  isSocketConnected: () => mockSocket.isConnected,
  useSocket: () => mockSocket.api,
}));

describe("Dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSocket.isConnected = false;
    for (const key of Object.keys(mockHandlers)) {
      delete mockHandlers[key];
    }
  });

  it("renders enabled AI participants from socket updates", () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(mockHandlers["ai-participants"]).toBeTypeOf("function");

    act(() => {
      mockHandlers["ai-participants"]([
        {
          id: "alpha",
          name: "Alpha",
          alias: "alpha",
          provider: "OpenAI",
          status: "active",
          emoji: "🅰️",
        },
        {
          id: "beta",
          name: "Beta",
          alias: "beta",
          provider: "Anthropic",
          status: "inactive",
          emoji: "🅱️",
        },
      ]);
    });

    expect(screen.getByText("Enabled models")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
    expect(screen.getByText("@alpha")).toBeInTheDocument();
  });

  it("shows each recent error's kind, not provider text", () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    act(() => {
      mockHandlers["metrics-update"]({
        ...INITIAL_METRICS,
        errorLogs: [
          {
            provider: "OpenAI",
            model: "gpt-4o",
            kind: "rate-limit",
            timestamp: 1,
          },
        ],
      });
    });

    expect(screen.getByText("Rate limited")).toBeInTheDocument();
  });

  it("shows when the server was last deployed, or Unknown when it is not known", () => {
    const deployedAt = Date.UTC(2026, 11, 19, 10, 15);
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(screen.getByText("Last deployed")).toBeInTheDocument();
    expect(screen.getByText("Unknown")).toBeInTheDocument();

    act(() => {
      mockHandlers["metrics-update"]({ ...INITIAL_METRICS, deployedAt });
    });

    expect(screen.getByText(formatDateTime(deployedAt))).toBeInTheDocument();
    expect(screen.queryByText("Unknown")).not.toBeInTheDocument();
  });

  it("names the release that is running once the server reports it", () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(screen.getByText("Server deploy time")).toBeInTheDocument();

    act(() => {
      mockHandlers["metrics-update"]({ ...INITIAL_METRICS, version: "v1.2.0" });
    });

    expect(screen.getByText("Release v1.2.0")).toBeInTheDocument();
  });

  // Opened from the chat, the shared socket is already connected, so no
  // "connect" event comes
  it("loads at once over a socket the chat already connected", () => {
    mockSocket.isConnected = true;

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    const sent = mockEmit.mock.calls.map(([event]) => event);
    expect(sent).toEqual(
      expect.arrayContaining([
        "join-dashboard",
        "get-metrics",
        "get-metrics-history",
        "get-ai-participants",
      ]),
    );
    expect(screen.getByText("Live")).toBeInTheDocument();
  });

  it("waits for the connection before asking for anything", () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );

    expect(mockEmit).not.toHaveBeenCalled();
    act(() => mockHandlers.connect(undefined));
    expect(mockEmit).toHaveBeenCalledWith("join-dashboard");
    expect(screen.getByText("Live")).toBeInTheDocument();
  });
});
