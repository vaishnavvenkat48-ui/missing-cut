// D16: the whole journey by keyboard, a phone-sized screen, reduced motion and a browser that refuses to play.
import type { Locator, Page } from "@playwright/test";
import { sample } from "./helpers/api";
import { FIRST_CUT, expectCut, openProject, player, sourceCard } from "./helpers/app";
import { expect, test } from "./helpers/test";

/** Press Tab until the control has focus, as a person would, then require that the focus can be seen. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  await expect(target).toBeEnabled();
  for (let presses = 0; !(await target.evaluate((el) => el === document.activeElement)); presses++) {
    if (presses > 500) throw new Error(`Tab never reaches ${target}`);
    await page.keyboard.press("Tab");
  }
  const seen = await target.evaluate((el) => {
    const drawn = (node: Element | null) => {
      if (!node) return false;
      const s = getComputedStyle(node);
      return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
    };
    return [el, el.parentElement, el.nextElementSibling].some(drawn);
  });
  expect(seen, `no visible focus on ${target}`).toBe(true);
}

async function press(page: Page, target: Locator, key = "Enter") {
  await tabTo(page, target);
  await page.keyboard.press(key);
}

const fitsWidth = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "sideways scroll").toBeLessThanOrEqual(0);

for (const [label, viewport] of [["laptop", { width: 1366, height: 768 }], ["390x844, reduced motion", { width: 390, height: 844 }]] as const) {
  test(`D16 keyboard only: review, preview, apply, undo (${label})`, async ({ page, request }) => {
    const narrow = viewport.width < 900;
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: narrow ? "reduce" : "no-preference" });
    const project = await sample(request, `D16 ${viewport.width}`, { mode: "guided" });
    await page.goto("/");
    await press(page, page.getByRole("button", { name: project.name }));
    await expect(page.getByRole("heading", { name: "Timeline" })).toBeVisible();
    if (narrow) await fitsWidth(page);

    await press(page, sourceCard(page, "Projector setup"));
    await press(page, page.getByRole("checkbox", { name: "Repair" }), "Space");
    await press(page, page.getByRole("button", { name: "Confirm as Repair" }));
    await expect(sourceCard(page, "Projector")).toContainText("Confirmed as Repair");
    if (narrow) await fitsWidth(page);
    await press(page, page.getByRole("button", { name: "Close C01" }));

    const cost = page.getByRole("button", { name: /^See what it would cost: Projector/ });
    const heading = page.getByRole("heading", { name: /what do you give up/ });
    await press(page, cost);
    await expect(heading).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(heading).toBeHidden();
    await expect.soft(cost, "focus returns to the control that opened the comparison").toBeFocused({ timeout: 2_000 });
    await press(page, cost);
    await expect(heading).toBeFocused();
    if (narrow) await fitsWidth(page);

    await press(page, page.getByRole("button", { name: "Apply A" }));
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await expect(undo).toBeFocused();
    await expect(page.locator("[aria-live=polite]").filter({ hasText: /Applied A\./ })).toHaveCount(1);
    if (narrow) {
      await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
      await fitsWidth(page);
    }
    await page.keyboard.press("Enter");
    await expectCut(page, FIRST_CUT);
  });
}

test("D16 a browser that refuses playback offers a Play button", async ({ page, request }) => {
  // The browser's own refusal, which cannot be produced on demand. The engine and media stay real.
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("blocked", "NotAllowedError"));
  });
  const project = await sample(request, "D16 autoplay");
  await openProject(page, project.name);
  const cut = player(page, "Current cut");
  await cut.getByRole("button", { name: "Play", exact: true }).click();
  await expect(cut.getByRole("alert")).toContainText("The browser held playback back.");
  await expect(cut.getByRole("button", { name: "Play current cut" })).toBeVisible();
  await expect(cut.getByText("0:00 / 0:20")).toBeVisible();
});
