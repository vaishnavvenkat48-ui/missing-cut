// `npm run e2e:install`: verifies, never installs.
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

export async function checkBrowser() {
  const fix = "Install Google Chrome (stable), then run `npm run e2e:install` again. Nothing was installed.";
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
  } catch (error) {
    throw new Error(`Google Chrome could not be started. ${fix}\n${error.message}`);
  }
  try {
    const page = await browser.newPage();
    const answer = await page.evaluate(() => document.createElement("video").canPlayType('video/mp4; codecs="avc1.64001F"'));
    if (answer !== "probably") throw new Error(`Chrome ${browser.version()} cannot decode H.264 video. ${fix}`);
    return browser.version();
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  checkBrowser().then(
    (version) => console.log(`OK: Chrome ${version} is installed and decodes H.264.`),
    (error) => { console.error(error.message); process.exit(1); },
  );
}
