import type { BrowserContext, Page, Request, Response } from "playwright";
import { classifyPlaylist, deduplicateStreams, isHlsContentType, isHlsUrl, prioritizeStreams } from "./hls-detector.js";
import type { CapturedStream } from "../hls/types.js";
import { throwIfAborted, waitWithSignal } from "../utils/cancellation.js";

const relevantHeaderNames = new Set(["accept", "accept-language", "origin", "referer", "user-agent", "authorization"]);

export class NetworkDetector {
  private readonly captured = new Map<string, CapturedStream>();
  private lastCaptureAt: number | undefined;

  constructor(
    private readonly page: Page,
    private readonly context: BrowserContext,
    private readonly maxCapturedStreams = 50
  ) {}

  start(): () => void {
    const onRequest = (request: Request): void => {
      if (isHlsUrl(request.url())) {
        this.captureFromRequest(request);
      }
    };

    const onResponse = (response: Response): void => {
      void this.captureFromResponse(response).catch(() => undefined);
    };

    this.page.on("request", onRequest);
    this.page.on("response", onResponse);
    return () => {
      this.page.off("request", onRequest);
      this.page.off("response", onResponse);
    };
  }

  getStreams(): CapturedStream[] {
    return prioritizeStreams(deduplicateStreams(Array.from(this.captured.values())));
  }

  async waitForHls(timeoutMs: number, settleMs = 750, signal?: AbortSignal): Promise<CapturedStream[]> {
    const started = Date.now();
    let detectedAt: number | undefined;
    while (Date.now() - started < timeoutMs) {
      throwIfAborted(signal);
      const streams = this.getStreams();
      if (streams.length > 0) {
        detectedAt ??= this.lastCaptureAt ?? Date.now();
        if (Date.now() - (this.lastCaptureAt ?? detectedAt) >= settleMs) {
          return streams;
        }
      }
      await waitWithSignal(250, signal);
    }
    return this.getStreams();
  }

  private captureFromRequest(request: Request): void {
    const headers = pickRelevantHeaders(request.headers());
    this.upsert({
      url: request.url(),
      type: classifyPlaylist(request.url()),
      method: request.method(),
      headers,
      referer: headers.referer,
      userAgent: headers["user-agent"]
    });
  }

  private async captureFromResponse(response: Response): Promise<void> {
    const request = response.request();
    const contentType = response.headers()["content-type"];
    if (!isHlsUrl(response.url()) && !isHlsContentType(contentType)) {
      return;
    }

    let body: string | undefined;
    try {
      body = await response.text();
    } catch {
      body = undefined;
    }

    const requestHeaders = pickRelevantHeaders(request.headers());
    const cookies = await this.cookieHeaderForUrl(response.url());
    const headers = cookies ? { ...requestHeaders, cookie: cookies } : requestHeaders;

    this.upsert({
      url: response.url(),
      type: classifyPlaylist(response.url(), body, contentType),
      method: request.method(),
      headers,
      referer: requestHeaders.referer,
      userAgent: requestHeaders["user-agent"],
      contentType
    });
  }

  private async cookieHeaderForUrl(url: string): Promise<string | undefined> {
    const cookies = await this.context.cookies(url);
    if (cookies.length === 0) {
      return undefined;
    }
    return cookies.map(cookie => `${cookie.name}=${cookie.value}`).join("; ");
  }

  private upsert(stream: CapturedStream): void {
    this.lastCaptureAt = Date.now();
    const existing = this.captured.get(stream.url);
    if (!existing) {
      while (this.captured.size >= this.maxCapturedStreams) {
        const oldestUrl = this.captured.keys().next().value;
        if (!oldestUrl) {
          break;
        }
        this.captured.delete(oldestUrl);
      }
      this.captured.set(stream.url, stream);
      return;
    }
    this.captured.set(stream.url, {
      ...existing,
      ...stream,
      type: stream.type === "unknown" ? existing.type : stream.type,
      headers: { ...existing.headers, ...stream.headers }
    });
  }
}

function pickRelevantHeaders(headers: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (relevantHeaderNames.has(key.toLowerCase())) {
      result[key.toLowerCase()] = value;
    }
  }
  return result;
}
