import {
  card,
  chooseFormat,
  convertButton,
  copyOf,
  corruptVideo,
  download,
  downloadButton,
  expect,
  fixture,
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

test("removing a file mid-conversion doesn't block the next one", async ({ page }) => {
  await upload(page, video("first.mp4"));
  await chooseFormat(page, "first.mp4", "mkv");
  await convertButton(page).click();
  await card(page, "first.mp4").getByRole("button", { name: /^Remove/ }).click();

  await upload(page, video("second.mp4"));
  await chooseFormat(page, "second.mp4", "mkv");
  await convertButton(page).click(); // Waits until FFmpeg is free and the button is enabled
  expect((await download(page, "second.mp4")).bytes.length).toBeGreaterThan(5000);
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
  await chooseFormat(page, "a.png", "webp");
  await convertButton(page).click();
  const first = await download(page, "a.png");
  const second = await download(page, "a.png");
  expect(second.bytes.equals(first.bytes)).toBe(true);
});

test("Download All includes files that were already downloaded", async ({ page }) => {
  await upload(page, [image("a.png"), image("b.png")]);
  await chooseFormat(page, "a.png", "webp");
  await chooseFormat(page, "b.png", "webp");
  await convertButton(page).click();
  await expect(downloadButton(page, "b.png")).toBeVisible();
  await download(page, "a.png");

  const results: Promise<string>[] = [];
  page.on("download", (d) => results.push(d.failure().then((f) => `${d.suggestedFilename()}: ${f ?? "ok"}`)));
  await page.getByRole("button", { name: "Download All" }).click();
  await expect.poll(() => results.length).toBe(2);
  expect((await Promise.all(results)).sort()).toEqual(["a.webp: ok", "b.webp: ok"]);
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
  const liveUrls = () => page.evaluate(() => (window as unknown as { liveUrls: Set<string> }).liveUrls.size);
  await page.reload();
  await upload(page, [image("a.png"), image("b.png")]);
  await expect(convertButton(page)).toBeVisible();
  const before = await liveUrls();

  await chooseFormat(page, "a.png", "webp");
  await chooseFormat(page, "b.png", "gif");
  await convertButton(page).click();
  await expect(downloadButton(page, "b.png")).toBeVisible();
  await page.getByRole("button", { name: "Convert More Files" }).click();
  expect(await liveUrls()).toBe(before);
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

test("an image the browser can't open says so", async ({ page }) => {
  await upload(page, fixture("image.tiff"));
  await chooseFormat(page, "image.tiff", "png");
  await convertButton(page).click();
  await expect(card(page, "image.tiff")).toContainText("Your browser can't open this image");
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
  const blockEngine = (route: { abort: () => Promise<void> }) => route.abort();
  await page.route("https://unpkg.com/**", blockEngine);
  await page.reload();
  await upload(page, image("a.png"));
  await expect(page.getByText("The converter couldn't load")).toBeVisible();

  await page.unroute("https://unpkg.com/**", blockEngine);
  await page.getByRole("button", { name: "Try again" }).click();
  await chooseFormat(page, "a.png", "webp");
  await convertButton(page).click();
  await expect(downloadButton(page, "a.png")).toBeVisible();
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
