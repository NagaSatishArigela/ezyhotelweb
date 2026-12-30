import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => vi.unstubAllGlobals());

describe("staging demo guest", () => {
  it("is offered only when the server lists demo roles", async () => {
    const { authApi } = await import("@/lib/api");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify([{ key: "owner" }]), { status: 200 })));
    await expect(authApi.demoAvailable()).resolves.toBe(true);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Not Found" }), { status: 404 })));
    await expect(authApi.demoAvailable()).resolves.toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(authApi.demoAvailable()).resolves.toBe(false);
  });

  it("signs in with the guest role", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ user: { email: "guest@ezyhotels.com" }, tokens: { accessToken: "a", refreshToken: "r" } }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { authApi } = await import("@/lib/api");
    const result = await authApi.demoGuestLogin();
    expect(result.tokens.accessToken).toBe("a");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/demo\/login$/);
    expect(JSON.parse(init.body)).toEqual({ role: "guest" });
  });
});
