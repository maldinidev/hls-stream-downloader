import { DEFAULT_USER_AGENT, openBrowser } from "./browser/browser.js";
import { detectAndStartPlayer } from "./browser/player.js";
import { NetworkDetector } from "./detector/network-detector.js";
import { detectDrm } from "./detector/drm-detector.js";
import { isHlsUrl } from "./detector/hls-detector.js";
import { downloadVideo } from "./downloader/downloader.js";
import { fetchPlaylist } from "./hls/playlist-client.js";
import { parsePlaylist } from "./hls/parser.js";
import { selectQuality } from "./hls/quality-selector.js";
import type { CapturedStream, HlsStream, ParsedPlaylist, Quality } from "./hls/types.js";
import { OperationCancelledError, throwIfAborted } from "./utils/cancellation.js";
import { Logger, redactUrl } from "./utils/logger.js";

export interface RunOptions {
  url: string;
  output: string;
  quality: Quality;
  browser: boolean;
  timeout: number;
  playlistTimeout?: number;
  retries?: number;
  signal?: AbortSignal;
}

export async function run(options: RunOptions, logger = new Logger()): Promise<string> {
  logger.title("Video Stream Detector");
  throwIfAborted(options.signal);

  if (isHlsUrl(options.url)) {
    return runDirectPlaylist(options, logger);
  }

  return runPage(options, logger);
}

async function runPage(options: RunOptions, logger: Logger): Promise<string> {
  logger.step(1, 7, "Opening page...");
  logger.info(redactUrl(options.url));

  const session = await openBrowser(!options.browser);
  let stopDetection = (): void => undefined;
  const closeBrowser = async (): Promise<void> => {
    await session.browser.close().catch(() => undefined);
  };
  const onAbort = (): void => {
    void closeBrowser();
  };
  options.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const detector = new NetworkDetector(session.page, session.context);
    stopDetection = detector.start();
    await session.page.goto(options.url, { waitUntil: "domcontentloaded", timeout: options.timeout });
    throwIfAborted(options.signal);

    logger.step(2, 7, "Looking for player...");
    const player = await detectAndStartPlayer(session.page);
    if (player.videoFound) {
      logger.success("<video> found");
    } else {
      logger.warn("No video element was found.");
    }

    logger.step(3, 7, "Starting playback...");
    if (player.playbackStarted) {
      logger.success("playback started");
    } else if (player.playButtonClicked) {
      logger.success("play button clicked");
    } else {
      logger.warn("could not start playback automatically");
    }

    logger.step(4, 7, "Analyzing network traffic...");
    const streams = await detector.waitForHls(options.timeout, 750, options.signal);
    if (streams.length === 0) {
      throw new Error(`No HLS stream was detected after ${Math.round(options.timeout / 1000)} seconds.`);
    }
    logger.success("HLS detected");
    logCapturedStreams(logger, streams);

    logger.step(5, 7, "Analyzing playlist...");
    const selectedCapture = streams[0]!;
    const source: PlaylistSource = {
      url: selectedCapture.url,
      headers: selectedCapture.headers,
      pageUrl: options.url,
      fallbackStream: capturedToStream(selectedCapture)
    };
    const inspection = await inspectPlaylist(source, options);
    logInspection(logger, inspection);

    logger.step(6, 7, "Selecting stream...");
    const selection = selectQuality(inspection.variants, options.quality);
    if (!selection.exact && typeof options.quality === "number") {
      logger.warn(`${options.quality}p is unavailable. Selecting ${selection.stream.height ?? "unknown"}p.`);
    }
    logger.info(formatStream(selection.stream));
    await verifySelectedStream(selection.stream, source, options);

    logger.step(7, 7, "Downloading...");
    const reportProgress = createProgressReporter(logger);
    const output = await downloadVideo({
      pageUrl: source.pageUrl,
      stream: selection.stream,
      outputDir: options.output,
      headers: source.headers,
      signal: options.signal,
      onProgress: reportProgress
    });
    logger.success("Download complete");
    logger.info(output);
    return output;
  } catch (error) {
    if (options.signal?.aborted) {
      throw new OperationCancelledError();
    }
    throw error;
  } finally {
    stopDetection();
    options.signal?.removeEventListener("abort", onAbort);
    await closeBrowser();
  }
}

async function runDirectPlaylist(options: RunOptions, logger: Logger): Promise<string> {
  logger.step(1, 5, "Analyzing direct playlist...");
  logger.info(redactUrl(options.url));

  const headers = {
    "user-agent": DEFAULT_USER_AGENT,
    referer: refererForDirectPlaylist(options.url)
  };

  const source: PlaylistSource = { url: options.url, headers, pageUrl: headers.referer, fallbackStream: { url: options.url } };
  const inspection = await inspectPlaylist(source, options);
  logInspection(logger, inspection);

  logger.step(2, 5, "Selecting stream...");
  const selection = selectQuality(inspection.variants, options.quality);
  if (!selection.exact && typeof options.quality === "number") {
    logger.warn(`${options.quality}p is unavailable. Selecting ${selection.stream.height ?? "unknown"}p.`);
  }
  logger.info(formatStream(selection.stream));

  logger.step(3, 5, "Checking protection...");
  await verifySelectedStream(selection.stream, source, options);
  logger.success("no unsupported DRM detected");

  logger.step(4, 5, "Downloading...");
  const reportProgress = createProgressReporter(logger);
  const output = await downloadVideo({
    pageUrl: source.pageUrl,
    stream: selection.stream,
    outputDir: options.output,
    headers: source.headers,
    signal: options.signal,
    onProgress: reportProgress
  });

  logger.step(5, 5, "Finalizing...");
  logger.success("Download complete");
  logger.info(output);
  return output;
}

interface PlaylistSource {
  url: string;
  headers: Record<string, string>;
  pageUrl: string;
  fallbackStream: HlsStream;
}

interface PlaylistInspection {
  playlist: ParsedPlaylist;
  variants: HlsStream[];
}

async function inspectPlaylist(source: PlaylistSource, options: RunOptions): Promise<PlaylistInspection> {
  const raw = await requestPlaylist(source.url, source.headers, options);
  assertNoUnsupportedProtection(raw);
  const playlist = parsePlaylist(source.url, raw);
  return {
    playlist,
    variants: playlist.streams.length > 0 ? playlist.streams : [source.fallbackStream]
  };
}

async function verifySelectedStream(stream: HlsStream, source: PlaylistSource, options: RunOptions): Promise<void> {
  if (stream.url === source.url) {
    return;
  }
  const raw = await requestPlaylist(stream.url, source.headers, options);
  assertNoUnsupportedProtection(raw);
}

async function requestPlaylist(url: string, headers: Record<string, string>, options: RunOptions): Promise<string> {
  return fetchPlaylist(url, {
    headers,
    timeoutMs: options.playlistTimeout ?? 15_000,
    retries: options.retries ?? 2,
    signal: options.signal
  });
}

function assertNoUnsupportedProtection(playlist: string): void {
  const drm = detectDrm(playlist);
  if (drm.protected) {
    const details = drm.reasons.length > 0 ? ` (${drm.reasons.join(", ")})` : "";
    throw new Error(`DRM/protected content detected${details}. The script does not attempt to bypass DRM or access controls.`);
  }
}

function refererForDirectPlaylist(value: string): string {
  const url = new URL(value);
  return `${url.protocol}//${url.host}/`;
}

function capturedToStream(stream: CapturedStream): HlsStream {
  return { url: stream.url };
}

function logInspection(logger: Logger, inspection: PlaylistInspection): void {
  logger.info(inspection.playlist.type === "master" ? "Master playlist" : "Media playlist");
  logger.info(`${inspection.variants.length} quality options available`);
  logVariants(logger, inspection.variants);
}

function logCapturedStreams(logger: Logger, streams: CapturedStream[]): void {
  logger.info(`Found ${streams.length} playlists`);
  streams.forEach((stream, index) => logger.info(`[${index + 1}] ${stream.type.toUpperCase()} ${redactUrl(stream.url)}`));
}

function logVariants(logger: Logger, streams: HlsStream[]): void {
  for (const [index, stream] of streams.entries()) {
    logger.info(`${index + 1}. ${formatStream(stream)}`);
  }
}

function formatStream(stream: HlsStream): string {
  const resolution = stream.width && stream.height ? `${stream.width}x${stream.height}` : "unknown resolution";
  const bandwidth = stream.bandwidth ? ` - ${(stream.bandwidth / 1_000_000).toFixed(1)} Mbps` : "";
  return `${resolution}${bandwidth}`;
}

function createProgressReporter(logger: Logger): (chunk: string) => void {
  let lastProgress = -1;
  return chunk => {
    const match = chunk.match(/(\d{1,3}(?:\.\d+)?)%/);
    const progress = match?.[1] ? Math.floor(Number(match[1])) : undefined;
    if (progress !== undefined && progress > lastProgress) {
      lastProgress = progress;
      logger.info(`${progress}%`);
    }
  };
}
