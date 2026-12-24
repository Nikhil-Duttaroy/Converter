import {
  card,
  chooseFormat,
  convertButton,
  copyOf,
  downloadButton,
  expect,
  fixture,
  test,
  upload,
} from "./helpers";

const image = (name: string) => copyOf("image.png", name, "image/png");
const chooseForAll = async (page: import("@playwright/test").Page, format: string) => {
  await page.getByRole("combobox", { name: /all files/ }).click();
  await page.getByRole("option", { name: format, exact: true }).click();
};

test("the page content is in the HTML before any script runs", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
  expect(markup).toContain("Transform Your Media Files Instantly.");
  expect(markup).toContain("Browse Files");
});

test("the page has one main heading and uses the Geist font", async ({ page }) => {
  await upload(page, image("a.png"));
  await expect(card(page, "a.png")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("Geist");
});

test("files can be added to an existing list", async ({ page }) => {
  await upload(page, image("a.png"));
  await chooseFormat(page, "a.png", "webp");
  await upload(page, image("b.png"));
  await expect(card(page, "b.png")).toBeVisible();
  await expect(card(page, "a.png").getByRole("combobox")).toHaveText("webp");
});

test("one format can be chosen for all files", async ({ page }) => {
  await upload(page, [image("a.png"), image("b.png")]);
  await chooseForAll(page, "webp");
  await expect(card(page, "a.png").getByRole("combobox")).toHaveText("webp");
  await expect(card(page, "b.png").getByRole("combobox")).toHaveText("webp");
});

test("choosing for all files only offers formats that suit every file", async ({ page }) => {
  await upload(page, [copyOf("video.mp4", "a.mp4", "video/mp4"), copyOf("audio.wav", "b.wav", "audio/wav")]);
  await page.getByRole("combobox", { name: /all files/ }).click();
  await expect(page.getByRole("option", { name: "mp3", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "mkv", exact: true })).toHaveCount(0);
  await expect(page.getByRole("option", { name: "wav", exact: true })).toHaveCount(0);
});

test("a long file name is shortened without hiding its size", async ({ page }) => {
  await upload(page, image(`${"long-name-".repeat(15)}.png`));
  const header = await page.locator('[data-slot="card-header"]').boundingBox();
  const size = await page.getByText(/\(\d+ KB\)/).boundingBox();
  expect(size!.x + size!.width).toBeLessThanOrEqual(header!.x + header!.width);
});

test("finished conversions are announced", async ({ page }) => {
  await upload(page, image("a.png"));
  await chooseFormat(page, "a.png", "webp");
  await convertButton(page).click();
  await expect(page.getByRole("status")).toHaveText("1 of 1 files converted.");
});

test.describe("preview", () => {
  test("is large on desktop and keeps a margin on phones", async ({ page }) => {
    await upload(page, image("a.png"));
    await page.getByRole("button", { name: /^Preview/ }).click();
    const dialog = page.getByRole("dialog");
    await expect.poll(async () => (await dialog.boundingBox())!.width).toBeGreaterThan(800);
    await page.setViewportSize({ width: 375, height: 667 });
    await expect.poll(async () => (await dialog.boundingBox())!.x).toBeGreaterThanOrEqual(8);
  });

  test("shows the converted file next to the original", async ({ page }) => {
    await upload(page, fixture("video.mp4"));
    await chooseFormat(page, "video.mp4", "webm");
    await convertButton(page).click();
    await expect(downloadButton(page, "video.mp4")).toBeVisible();
    await page.getByRole("button", { name: /^Preview/ }).click();

    const video = page.getByRole("dialog").locator("video");
    const ready = () => video.evaluate((v: HTMLVideoElement) => v.readyState > 0 && v.videoWidth);
    await expect.poll(ready).toBe(320);
    const convertedUrl = await video.getAttribute("src");
    await page.getByRole("button", { name: "Original" }).click();
    await expect(video).not.toHaveAttribute("src", convertedUrl!);
    await expect.poll(ready).toBe(320);
  });

  // Safari only plays these when the file has the right type.
  for (const to of ["m4v", "mov", "3g2", "m4a", "aac"]) {
    test(`plays a converted ${to} file`, async ({ page }) => {
      await upload(page, fixture("video.mp4"));
      await chooseFormat(page, "video.mp4", to);
      await convertButton(page).click();
      await expect(downloadButton(page, "video.mp4")).toBeVisible();
      await page.getByRole("button", { name: /^Preview/ }).click();
      const player = page.getByRole("dialog").locator("video, audio");
      await expect.poll(() => player.evaluate((media: HTMLMediaElement) => media.readyState)).toBeGreaterThan(0);
    });
  }

  test("says when the browser can't show a format", async ({ page }) => {
    await upload(page, fixture("video.mp4"));
    await chooseFormat(page, "video.mp4", "avi");
    await convertButton(page).click();
    await expect(downloadButton(page, "video.mp4")).toBeVisible();
    await page.getByRole("button", { name: /^Preview/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Your browser can't preview this file");
    await page.getByRole("button", { name: "Original" }).click();
    await expect(page.getByRole("dialog")).not.toContainText("Your browser can't preview this file");
  });
});
