# HLS Stream Downloader

A TypeScript and Node.js CLI for detecting accessible HLS streams from web pages and saving them as MP4 files through `yt-dlp` or `ffmpeg`.

> Use this tool only with content you are authorized to access. It does not bypass DRM, license systems, encrypted protected media, or access controls.

## Features

- Detects HLS traffic with Playwright from a supplied page URL.
- Accepts direct `.m3u8` playlist URLs.
- Detects HLS responses by URL path and common HLS `Content-Type` values.
- Parses master playlists and selects `best`, `worst`, or a requested height.
- Preserves captured request context, including relevant headers and matching session cookies.
- Uses `yt-dlp` first and falls back to `ffmpeg` remuxing with `-c copy`.
- Retries transient playlist failures and detects expired signed URLs.
- Publishes only completed, non-empty MP4 files with unique names.
- Cleans temporary download data after success, failure, or cancellation.
- Detects unsupported DRM indicators without attempting to bypass them.

## Requirements

```text
Node.js >= 20
yt-dlp
ffmpeg
```

Install `yt-dlp` and `ffmpeg` so both commands are available in `PATH`:

```bash
yt-dlp --version
ffmpeg -version
```

## Installation

```bash
npm install
npx playwright install chromium
```

## Quick Start

Pass a page URL to detect and download its accessible HLS stream:

```bash
npm run video -- "https://example.com/video"
```

For a direct playlist URL:

```bash
npm run video -- "https://example.com/master.m3u8"
```

A direct playlist URL must contain `.m3u8` in its pathname. For HLS endpoints without that extension, provide the page URL so Playwright can identify the playlist from its response `Content-Type`.

## CLI Reference

```text
npm run video -- "URL" [options]
```

| Option | Default | Description |
| --- | --- | --- |
| `--output <directory>` | `./downloads` | Directory for completed MP4 files. |
| `--quality <value>` | `best` | `best`, `worst`, or a target height such as `1080`. |
| `--browser` | disabled | Runs Chromium in headed mode for inspection. |
| `--timeout <ms>` | `30000` | Page navigation and HLS traffic detection timeout. |
| `--playlist-timeout <ms>` | `15000` | Timeout for each playlist request. |
| `--retries <count>` | `2` | Retries for transient network failures and `408`, `429`, or `5xx` responses. |

Authorization failures and expired playlist responses are not retried.

## Examples

```bash
# Select the highest available variant.
npm run video -- "URL" --quality best

# Request 1080p; the next lower variant is used if it is unavailable.
npm run video -- "URL" --quality 1080

# Open Chromium for page inspection.
npm run video -- "URL" --browser

# Choose an output directory.
npm run video -- "URL" --output "./downloads"

# Adjust page and playlist request limits.
npm run video -- "URL" --timeout 60000 --playlist-timeout 20000 --retries 3
```

## Download Output

Downloads are written to a unique temporary directory inside the output directory. A completed file is published only after a non-empty MP4 has been produced:

```text
video-YYYYMMDDHHMMSS-<id>.mp4
```

Temporary data is removed after a successful download, a failed download, or cancellation with `Ctrl+C`.

## How It Works

1. Open the supplied page with Chromium through Playwright, unless a direct playlist URL is used.
2. Locate a `<video>` element or an obvious play control and attempt muted playback.
3. Observe requests and responses for HLS URLs or HLS content types.
4. Prioritize master and video playlists, then inspect the selected playlist.
5. Parse master playlist variants, apply the requested quality policy, and validate the selected media playlist.
6. Download with `yt-dlp`; if it cannot complete the stream, try `ffmpeg` remuxing.
7. Move the completed MP4 from temporary storage into the requested output directory.

## Authentication and Privacy

When a playlist is discovered from a page, the tool passes relevant captured headers and cookies to the downloader in memory. It does not persist browser cookies. Logs and process diagnostics redact recognized token, cookie, authorization, and signed-URL values.

Use the tool from a trusted local environment. Access credentials are still provided to external downloader processes when required to access authorized content.

## Encryption and DRM

Standard HLS AES-128 encryption without a DRM `KEYFORMAT` is delegated to `yt-dlp` or `ffmpeg` when the normal authorized key request is accessible. The application does not extract keys itself.

The tool stops when it detects unsupported DRM or protected-media indicators such as `SAMPLE-AES`, non-`identity` `KEYFORMAT` values, Widevine, FairPlay, or PlayReady. It does not implement DRM bypassing, CDM integration, license interception, or authentication bypasses.

## Scope and Limitations

- Signed playlist URLs may expire quickly; captured URLs are used without normalizing or removing query parameters.
- Some websites require an authenticated browser session or do not permit playback outside their authorized context.
- Detecting a playlist does not guarantee it can be downloaded or replayed outside the source page.
- MPEG-DASH (`.mpd`) is not implemented.
- This project does not implement a segment downloader. Segment scheduling, `EXT-X-MAP`, byte ranges, discontinuities, initialization segments, and live/VOD transfer behavior are handled by `yt-dlp` or `ffmpeg`, not independently guaranteed by this CLI.

## Development

```bash
npm run typecheck
npm test
npm run build
```

## Project Structure

```text
src/
├── browser/       Playwright setup and player activation
├── detector/      Network, HLS, and DRM detection
├── downloader/    yt-dlp, ffmpeg, and temporary output handling
├── hls/           Playlist fetching, parsing, and quality selection
├── utils/         Logging, cancellation, and child-process utilities
├── cli-options.ts CLI argument parsing
├── cli.ts         Command-line entry point
└── index.ts       Application workflow
```
