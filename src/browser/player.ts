import type { Page } from "playwright";

export interface PlayerDetectionResult {
  videoFound: boolean;
  playbackStarted: boolean;
  playButtonClicked: boolean;
}

export async function detectAndStartPlayer(page: Page): Promise<PlayerDetectionResult> {
  const videoFound = await page.locator("video").first().count().then(count => count > 0);
  let playbackStarted = false;
  let playButtonClicked = false;

  if (videoFound) {
    playbackStarted = await page.locator("video").first().evaluate(async video => {
      const element = video as HTMLVideoElement;
      element.muted = true;
      try {
        await element.play();
        return true;
      } catch {
        return false;
      }
    });
  }

  if (!playbackStarted) {
    const playButton = page.locator([
      "button[aria-label*='play' i]",
      "button[title*='play' i]",
      "button:has-text('Play')",
      "[role='button'][aria-label*='play' i]",
      "[role='button']:has-text('Play')"
    ].join(", ")).first();

    if (await playButton.count() > 0) {
      try {
        await playButton.click({ timeout: 3000 });
        playButtonClicked = true;
        await page.waitForTimeout(1000);
      } catch {
        playButtonClicked = false;
      }
    }
  }

  return { videoFound, playbackStarted, playButtonClicked };
}
