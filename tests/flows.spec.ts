import { mkdirSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { MAX_FILE_SIZE } from "../src/lib/constants";
import {
  card,
  chooseFormat,
  convertButton,
  copyOf,
  corruptVideo,
  download,
  downloadButton,
  ENGINE_URL,
  expect,
  fixture,
  openApp,
  serveEngine,
  test,
  upload,
} from "./helpers";

const video = (name: string) => copyOf("video.mp4", name, "video/mp4");
const image = (name: string) => copyOf("image.png", name, "image/png");

test("a second batch converts after Convert More Files", async ({ page }) => {
  for (const name of ["first.mp4", "second.mp4"]) {
    await upload(page, video(name));
    await chooseFormat(page, name, "mkv");
    await convertButton(page).click();
    await expect(downloadButton(page, name)).toBeVisible();
    await page.getByRole("button", { name: "Convert More Files" }).click();
  }
});

test("removing the last converted file leaves the app ready for new files", async ({ page }) => {
  await upload(page, image("first.png"));
  await chooseFormat(page, "first.png", "webp");
  await convertButton(page).click();
  await expect(downloadButton(page, "first.png")).toBeVisible();
  await card(page, "first.png").getByRole("button", { name: /^Remove/ }).click();

  await upload(page, image("second.png"));
  await chooseFormat(page, "second.png", "webp");
  await convertButton(page).click();
  await expect(downloadButton(page, "second.png")).toBeVisible();
});

test("a file removed during conversion stays removed", async ({ page }) => {
  const names = ["a.mp4", "b.mp4", "c.mp4"];
  await upload(page, names.map(video));
  for (const name of names) await chooseFormat(page, name, "mkv");
  await convertButton(page).click();
  await card(page, "c.mp4").getByRole("button", { name: /^Remove/ }).click();

  await expect(downloadButton(page, "a.mp4")).toBeVisible();
  await expect(downloadButton(page, "b.mp4")).toBeVisible();
  await expect(card(page, "c.mp4")).toHaveCount(0);
});

test("removing a file mid-conversion stops it, so the next one can start", async ({ page }) => {
  await upload(page, fixture("video-long.mp4"));
  await chooseFormat(page, "video-long.mp4", "mkv");
  await convertButton(page).click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await card(page, "video-long.mp4").getByRole("button", { name: /^Remove/ }).click();

  await upload(page, video("second.mp4"));
  await chooseFormat(page, "second.mp4", "mkv");
  await expect(convertButton(page)).toBeEnabled({ timeout: 500 });
  await convertButton(page).click();
  expect((await download(page, "second.mp4")).bytes.length).toBeGreaterThan(5000);
});

test("a conversion shows its progress and can be cancelled and restarted", async ({ page }) => {
  await upload(page, [image("done.png"), copyOf("video-long.mp4", "long.mp4", "video/mp4")]);
  await chooseFormat(page, "done.png", "webp");
  await chooseFormat(page, "long.mp4", "mkv");
  await convertButton(page).click();

  const progress = card(page, "long.mp4").getByRole("progressbar");
  await expect.poll(async () => Number(await progress.getAttribute("aria-valuenow"))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Cancel" }).click();

  // Finished files are kept, and the cancelled one is ready to start again.
  await expect(downloadButton(page, "done.png")).toBeVisible();
  await expect(card(page, "long.mp4").getByRole("combobox")).toHaveText("mkv");
  await convertButton(page).click();
  await expect(downloadButton(page, "long.mp4")).toBeVisible({ timeout: 40_000 });
});

test("files over the size limit are explained", async ({ page }, testInfo) => {
  const big = testInfo.outputPath("big.mp4");
  mkdirSync(testInfo.outputDir, { recursive: true });
  writeFileSync(big, "");
  truncateSync(big, MAX_FILE_SIZE + 1); // Sparse, so it takes no disk space
  await upload(page, big);
  await expect(page.getByRole("alert").filter({ hasText: "big.mp4 is larger than the" })).toBeVisible();
  rmSync(big);
});

test("conversion can't be started twice", async ({ page }) => {
  await upload(page, video("a.mp4"));
  await chooseFormat(page, "a.mp4", "mkv");
  await convertButton(page).click();
  await expect(convertButton(page)).toBeDisabled({ timeout: 300 });
  await expect(downloadButton(page, "a.mp4")).toBeVisible();
});

test("a converted file can be downloaded more than once", async ({ page }) => {
  await upload(page, image("a.png"));
  await chooseFormat(page, "a.png", "jpg");
  await convertButton(page).click();
  const first = await download(page, "a.png");
  const second = await download(page, "a.png");
  expect(second.bytes.equals(first.bytes)).toBe(true);
});

test("Download All includes files that were already downloaded", async ({ page }) => {
  await upload(page, [image("a.png"), image("b.png")]);
  await chooseFormat(page, "a.png", "jpg");
  await chooseFormat(page, "b.png", "jpg");
  await convertButton(page).click();
  await expect(downloadButton(page, "b.png")).toBeVisible();
  await download(page, "a.png");

  const results: Promise<string>[] = [];
  page.on("download", (d) => results.push(d.failure().then((f) => `${d.suggestedFilename()}: ${f ?? "ok"}`)));
  await page.getByRole("button", { name: "Download All" }).click();
  await expect.poll(() => results.length).toBe(2);
  expect((await Promise.all(results)).sort()).toEqual(["a.jpg: ok", "b.jpg: ok"]);
});

test("converted files are released from memory on Convert More Files", async ({ page }) => {
  await page.addInitScript(() => {
    const live = new Set<string>();
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = (blob) => {
      const url = createObjectURL.call(URL, blob);
      live.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      live.delete(url);
      revokeObjectURL.call(URL, url);
    };
    Object.assign(window, { liveUrls: live });
  });
  await openApp(page);

  const liveUrls: number[] = [];
  for (let batch = 0; batch < 2; batch++) {
    await upload(page, [image("a.png"), image("b.png")]);
    await chooseFormat(page, "a.png", "webp");
    await chooseFormat(page, "b.png", "gif");
    await convertButton(page).click();
    await expect(downloadButton(page, "b.png")).toBeVisible();
    await page.getByRole("button", { name: "Convert More Files" }).click();
    liveUrls.push(await page.evaluate(() => (window as unknown as { liveUrls: Set<string> }).liveUrls.size));
  }
  // The engine keeps its own URLs after the first batch; the files must not add any.
  expect(liveUrls[1]).toBe(liveUrls[0]);
  expect(liveUrls[0]).toBeLessThanOrEqual(2);
});

test("a failed file shows why, and can be converted to another format", async ({ page }) => {
  // The M4V profile doesn't support 4:4:4 colour, so FFmpeg exits with an error after creating the output file.
  await upload(page, fixture("video-yuv444.mp4"));
  await chooseFormat(page, "video-yuv444.mp4", "m4v");
  await convertButton(page).click();
  await expect(card(page, "video-yuv444.mp4")).toContainText("Couldn't convert this file to M4V");
  await expect(downloadButton(page, "video-yuv444.mp4")).toHaveCount(0);

  await chooseFormat(page, "video-yuv444.mp4", "mkv");
  await convertButton(page).click();
  await expect(downloadButton(page, "video-yuv444.mp4")).toBeVisible();
});

test("an image the browser can't open is converted by FFmpeg", async ({ page, probe }) => {
  await upload(page, fixture("image.tiff"));
  await chooseFormat(page, "image.tiff", "png");
  await convertButton(page).click();
  const { bytes } = await download(page, "image.tiff");
  expect(await probe("png", bytes)).toEqual({
    decodes: true,
    streams: [{ type: "video", codec: "png", width: 64, height: 64 }],
  });
});

test("a damaged image says it can't be opened", async ({ page }) => {
  await upload(page, { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await chooseFormat(page, "bad.png", "webp");
  await convertButton(page).click();
  await expect(card(page, "bad.png")).toContainText("This image can't be opened");
});

test("transparent areas stay transparent in WebP", async ({ page }) => {
  await upload(page, fixture("image-transparent.png"));
  await chooseFormat(page, "image-transparent.png", "webp");
  await convertButton(page).click();
  await expect(downloadButton(page, "image-transparent.png")).toBeVisible();
  await page.getByRole("button", { name: /^Preview/ }).click();
  const image = page.getByRole("dialog").locator("img");
  const read = () =>
    image.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const bytes = new Uint8Array(await (await fetch(img.src)).arrayBuffer());
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      return { format: String.fromCharCode(...bytes.slice(8, 12)), alpha: ctx.getImageData(5, 5, 1, 1).data[3] };
    });
  expect(await read()).toEqual({ format: "WEBP", alpha: 0 });
});

test("transparent areas become white in JPG", async ({ page }) => {
  await upload(page, fixture("image-transparent.png"));
  await chooseFormat(page, "image-transparent.png", "jpg");
  await convertButton(page).click();
  const { bytes } = await download(page, "image-transparent.png");
  const pixel = await page.evaluate(async (base64) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${base64}`;
    await img.decode();
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(5, 5, 1, 1).data];
  }, bytes.toString("base64"));
  expect(pixel).toEqual([255, 255, 255, 255]);
});

test("a batch where everything fails says so and can be retried", async ({ page }) => {
  await upload(page, [corruptVideo("a.mp4"), corruptVideo("b.mp4")]);
  await chooseFormat(page, "a.mp4", "mkv");
  await chooseFormat(page, "b.mp4", "mkv");
  await convertButton(page).click();
  await expect(page.getByText("Failed to convert all files")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download All" })).toHaveCount(0);
  await expect(convertButton(page)).toBeEnabled();
});

test("one bad file doesn't affect the others", async ({ page }) => {
  await upload(page, [corruptVideo("bad.mp4"), video("good.mp4")]);
  await chooseFormat(page, "bad.mp4", "mkv");
  await chooseFormat(page, "good.mp4", "mkv");
  await convertButton(page).click();
  expect((await download(page, "good.mp4")).bytes.length).toBeGreaterThan(5000);
  await expect(card(page, "bad.mp4").getByRole("button", { name: /^Retry/ })).toBeVisible();
});

test("file names that look like FFmpeg options still convert", async ({ page }) => {
  await upload(page, video("-clip %03d.mp4"));
  await chooseFormat(page, "-clip", "mkv");
  await convertButton(page).click();
  expect((await download(page, "-clip")).bytes.length).toBeGreaterThan(5000);
});

test("an unsupported file is explained and the upload area stays usable", async ({ page }) => {
  const dropzone = page.locator('input[type="file"]').locator("..");
  await dropzone.waitFor();
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["x"], "notes.pdf", { type: "application/pdf" }));
    return transfer;
  });
  await dropzone.dispatchEvent("dragenter", { dataTransfer });
  await dropzone.dispatchEvent("drop", { dataTransfer });
  await expect(page.getByText("notes.pdf isn't a supported audio, video or image file.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Browse Files" })).toBeVisible();
});

test("a converter that can't load shows an error and can be retried", async ({ page }) => {
  await page.route(ENGINE_URL, (route) => route.abort());
  await upload(page, video("a.mp4"));
  await chooseFormat(page, "a.mp4", "mkv");
  await convertButton(page).click();
  await expect(card(page, "a.mp4")).toContainText("The converter couldn't load");

  await page.route(ENGINE_URL, serveEngine);
  await card(page, "a.mp4").getByRole("button", { name: /^Retry/ }).click();
  await expect(downloadButton(page, "a.mp4")).toBeVisible();
});

test("the engine is only downloaded when it is needed", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://unpkg.com/")) requests.push(request.url());
  });
  await upload(page, image("a.png"));
  await chooseFormat(page, "a.png", "jpg");
  await convertButton(page).click();
  await expect(downloadButton(page, "a.png")).toBeVisible();
  expect(requests).toEqual([]);

  await page.getByRole("button", { name: "Convert More Files" }).click();
  await upload(page, video("a.mp4"));
  await expect.poll(() => requests.length).toBe(2);
});

test("the format picker shows an audio format chosen for a video", async ({ page }) => {
  await upload(page, video("a.mp4"));
  await chooseFormat(page, "a.mp4", "mp3");
  await expect(card(page, "a.mp4").getByRole("combobox")).toHaveText("mp3");
});

test("audio formats can be chosen for a video with the keyboard", async ({ page }) => {
  await upload(page, video("a.mp4"));
  await card(page, "a.mp4").getByRole("combobox").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByRole("group", { name: "Audio" }).getByRole("option").last()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(convertButton(page)).toBeEnabled();
});

test("controls are labelled with the file they act on", async ({ page }) => {
  await expect(page.getByLabel("Choose files to convert")).toBeAttached();
  await upload(page, image("a.png"));
  await expect(page.getByRole("combobox", { name: "Choose a format for a.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Preview a.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove a.png" })).toBeVisible();
  await chooseFormat(page, "a.png", "webp");
  await expect(page.getByRole("combobox", { name: "Convert a.png to webp" })).toBeVisible();
});
