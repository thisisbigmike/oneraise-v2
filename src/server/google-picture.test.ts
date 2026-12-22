import { afterEach, describe, expect, it, vi } from "vitest";
import { googlePicture, pictureAddress } from "./google-picture";

vi.mock("./db", () => ({ get: vi.fn(), run: vi.fn() }));

const HOST = "https://lh3.googleusercontent.com";
const jpeg = (size = 2000) => new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size)]));
const answers = (body: BodyInit | null, status = 200) => vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(body, { status }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("pictureAddress", () => {
  it("asks for a 256-pixel square JPEG, whatever size Google linked to", () => {
    for (const [given, asked] of [
      ["/a/ACg8ocK_x-y=s96-c", "/a/ACg8ocK_x-y=s256-c-rj"],
      ["/a/ACg8ocK_x-y", "/a/ACg8ocK_x-y=s256-c-rj"],
      ["/a/ACg8ocK=s96-c?sz=50", "/a/ACg8ocK=s256-c-rj"],
      ["/-XdUIqdMkCWA/AAAA/AAAA/4252rscbv5M/s96-c/photo.jpg", "/-XdUIqdMkCWA/AAAA/AAAA/4252rscbv5M/s256-c-rj/photo.jpg"],
    ]) {
      expect(pictureAddress(HOST + given)).toBe(HOST + asked);
    }
  });

  it("goes nowhere but Google's picture host", () => {
    vi.stubEnv("GOOGLE_TOKEN_URL", "http://127.0.0.1:3299/token");
    vi.stubEnv("NODE_ENV", "production");
    for (const elsewhere of [null, "", "not an address", "http://lh3.googleusercontent.com/a/x", "https://lh3.googleusercontent.com:8443/a/x", "https://googleusercontent.com.evil.example/a", "https://evilgoogleusercontent.com/a", "https://169.254.169.254/latest", "http://127.0.0.1:3299/a/x", "file:///etc/passwd"]) {
      expect(pictureAddress(elsewhere), String(elsewhere)).toBeNull();
    }
  });
});

describe("googlePicture", () => {
  it("returns the picture, and doesn't follow Google anywhere else", async () => {
    const fetched = answers(jpeg());
    expect(await googlePicture(`${HOST}/a/x=s96-c`)).toEqual(Buffer.from(jpeg()));
    expect(fetched.mock.calls[0][0]).toBe(`${HOST}/a/x=s256-c-rj`);
    expect(fetched.mock.calls[0][1]).toMatchObject({ redirect: "error", signal: expect.any(AbortSignal) });
  });

  it("does without when there isn't a usable one", async () => {
    for (const [body, status] of [[jpeg(), 404], ["<html>sorry</html>", 200], [new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 200], [jpeg(200 * 1024), 200], [null, 200]] as [BodyInit | null, number][]) {
      answers(body, status);
      expect(await googlePicture(`${HOST}/a/x`)).toBeNull();
      vi.restoreAllMocks();
    }
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("Timed out", "TimeoutError"));
    expect(await googlePicture(`${HOST}/a/x`)).toBeNull();
  });
});
