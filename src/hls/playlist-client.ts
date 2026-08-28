import { isOperationCancelled, OperationCancelledError, throwIfAborted, waitWithSignal } from "../utils/cancellation.js";

export interface PlaylistFetchOptions {
  headers: Record<string, string>;
  timeoutMs: number;
  retries: number;
  signal?: AbortSignal;
  retryDelayMs?: number;
  fetchImplementation?: (url: string, init: RequestInit) => Promise<Response>;
}

export class PlaylistFetchError extends Error {
  constructor(message: string, public readonly retryable: boolean) {
    super(message);
    this.name = "PlaylistFetchError";
  }
}

export class PlaylistExpiredError extends PlaylistFetchError {
  constructor() {
    super("The playlist appears to have expired. Capture the stream again.", false);
    this.name = "PlaylistExpiredError";
  }
}

export class InvalidPlaylistError extends PlaylistFetchError {
  constructor(message = "The response is not a valid HLS playlist.") {
    super(message, false);
    this.name = "InvalidPlaylistError";
  }
}

export async function fetchPlaylist(url: string, options: PlaylistFetchOptions): Promise<string> {
  if (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new PlaylistFetchError("Playlist timeout must be greater than zero.", false);
  }
  if (!Number.isSafeInteger(options.retries) || options.retries < 0) {
    throw new PlaylistFetchError("Retry count must be a non-negative integer.", false);
  }
  const retryDelayMs = options.retryDelayMs ?? 250;
  let lastError: unknown;

  for (let attempt = 0; attempt <= options.retries; attempt += 1) {
    throwIfAborted(options.signal);

    try {
      const response = await fetchPlaylistResponse(url, options);
      if (response.status === 403 || response.status === 410) {
        throw new PlaylistExpiredError();
      }
      if (!response.ok) {
        throw new PlaylistFetchError(`Unable to download playlist (${response.status}).`, isRetryableStatus(response.status));
      }

      const raw = response.raw;
      if (!hasHlsHeader(raw)) {
        throw new InvalidPlaylistError();
      }
      return raw;
    } catch (error) {
      if (isOperationCancelled(error) || error instanceof PlaylistExpiredError || error instanceof InvalidPlaylistError) {
        throw error;
      }

      lastError = normalizeFetchError(error);
      const retryable = !(lastError instanceof PlaylistFetchError) || lastError.retryable;
      if (!retryable || attempt === options.retries) {
        throw lastError;
      }

      await waitWithSignal(retryDelayMs * 2 ** attempt, options.signal);
    }
  }

  throw lastError instanceof Error ? lastError : new PlaylistFetchError("Unable to download playlist.", false);
}

interface PlaylistResponse {
  ok: boolean;
  status: number;
  raw: string;
}

async function fetchPlaylistResponse(url: string, options: PlaylistFetchOptions): Promise<PlaylistResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs);
  const onAbort = (): void => controller.abort();
  options.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const fetchImplementation = options.fetchImplementation ?? defaultFetch;
    const response = await fetchImplementation(url, { headers: options.headers, signal: controller.signal });
    return { ok: response.ok, status: response.status, raw: response.ok ? await response.text() : "" };
  } catch (error) {
    if (options.signal?.aborted) {
      throw new OperationCancelledError();
    }
    if (timedOut) {
      throw new PlaylistFetchError(`Timed out while downloading playlist (${options.timeoutMs} ms).`, true);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

function defaultFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}

function hasHlsHeader(raw: string): boolean {
  const withoutBom = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  return withoutBom.startsWith("#EXTM3U");
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function normalizeFetchError(error: unknown): PlaylistFetchError {
  if (error instanceof PlaylistFetchError) {
    return error;
  }
  return new PlaylistFetchError("Unable to connect to the playlist server.", true);
}
