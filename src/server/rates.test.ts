import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchRate } from "./rates";

vi.mock("./db", () => ({ get: vi.fn(), run: vi.fn() }));

const offers = (...prices: (number | string)[]) => prices.map(String);
type Answer = string[] | number | "down" | "slow" | "nonsense";
/** What each source says when asked; a number is an HTTP status for an exchange and the rate for the market. */
let says: { binance: Answer; bybit: Answer; market: Answer };
const asked = vi.fn();

beforeEach(() => {
  says = { binance: [], bybit: [], market: 1393 };
  asked.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    asked(new URL(url).hostname, init.body ? JSON.parse(String(init.body)) : null, init);
    const who = url.includes("binance") ? "binance" : url.includes("bybit") ? "bybit" : "market";
    const answer = says[who];
    if (answer === "down") throw new TypeError("fetch failed");
    if (answer === "slow") throw new DOMException("The operation timed out.", "TimeoutError");
    if (answer === "nonsense") return Response.json({ data: "blocked", result: null, usd: "?" });
    if (who === "market") return Response.json({ date: "2026-12-22", usd: { ngn: answer, kes: answer } });
    if (typeof answer === "number") return new Response("no", { status: answer });
    return Response.json(who === "binance" ? { code: "000000", data: answer.map((price) => ({ adv: { price } })) } : { result: { items: answer.map((price) => ({ price })) } });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("fetchRate", () => {
  it("takes the middle Binance price", async () => {
    says = { binance: offers(129, 130, 131, 132, 133), bybit: offers(150, 150, 150, 150), market: 130 };
    expect(await fetchRate("KES")).toEqual({ perUsd: 131, source: "Binance P2P" });
    says.binance = offers(129, 130, 131, 132);
    expect(await fetchRate("KES")).toEqual({ perUsd: 130.5, source: "Binance P2P" });
  });

  it("isn't swayed by a bait offer or a joke one", async () => {
    says = { binance: offers(90, 101, 101.1, 101.2, 9999), bybit: [], market: 92.5 };
    expect(await fetchRate("KES")).toEqual({ perUsd: 101.1, source: "Binance P2P" });
  });

  it("uses Bybit where Binance has no market, as for the naira", async () => {
    says.bybit = offers(1455, 1460, 1460, 1465, 1470);
    expect(await fetchRate("NGN")).toEqual({ perUsd: 1460, source: "Bybit P2P" });
  });

  it("doesn't trust a handful of sellers, or prices far from the market's", async () => {
    says = { binance: offers(131, 131, 131), bybit: [], market: 130 };
    expect(await fetchRate("KES")).toEqual({ perUsd: 130, source: "Market rate" });
    for (const odd of [1.3, 60, 1300]) {
      says.binance = offers(odd, odd, odd, odd, odd);
      expect(await fetchRate("KES")).toEqual({ perUsd: 130, source: "Market rate" });
    }
    says.binance = offers(0, -5, "x", 131, 131, 131);
    expect(await fetchRate("KES")).toEqual({ perUsd: 130, source: "Market rate" });
  });

  it("carries on with whoever answers", async () => {
    for (const trouble of [403, 451, 500, "down", "slow", "nonsense"] as const) {
      says = { binance: trouble, bybit: offers(1460, 1460, 1460, 1460), market: "down" };
      expect(await fetchRate("NGN"), String(trouble)).toEqual({ perUsd: 1460, source: "Bybit P2P" });
      says = { binance: trouble, bybit: trouble, market: 1393 };
      expect(await fetchRate("NGN"), String(trouble)).toEqual({ perUsd: 1393, source: "Market rate" });
      says.market = "down";
      expect(await fetchRate("NGN"), String(trouble)).toBeNull();
    }
  });

  it("tells them which currency, and nothing about the visitor", async () => {
    await fetchRate("NGN");
    const sent = asked.mock.calls.map(([host, body]) => [host, body?.fiat ?? body?.currencyId ?? null]);
    expect(sent).toEqual([["p2p.binance.com", "NGN"], ["api2.bybit.com", "NGN"], ["cdn.jsdelivr.net", null]]);
    for (const [, , init] of asked.mock.calls) {
      expect(init.headers).toEqual({ "content-type": "application/json" });
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });
});
