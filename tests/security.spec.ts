import {
  card,
  chooseFormat,
  convertButton,
  ENGINE_URL,
  expect,
  fixture,
  productionHeaders,
  serveEngine,
  test,
  upload,
} from "./helpers";

test("security headers are configured", () => {
  expect(Object.keys(productionHeaders).sort()).toEqual([
    "Content-Security-Policy",
    "Permissions-Policy",
    "Referrer-Policy",
    "X-Content-Type-Options",
    "X-Frame-Options",
  ]);
});

test("the page can't send data to other sites", async ({ page }) => {
  await page.route("https://example.com/**", (route) =>
    route.fulfill({ body: "ok", headers: { "access-control-allow-origin": "*" } })
  );
  const result = await page.evaluate(() =>
    fetch("https://example.com/upload", { method: "POST", body: "x" }).then(
      () => "sent",
      () => "blocked"
    )
  );
  expect(result).toBe("blocked");
});

test("an engine file that has been tampered with is refused", async ({ page }) => {
  await page.route(ENGINE_URL, (route) =>
    route.request().url().endsWith(".js")
      ? route.fulfill({
          contentType: "text/javascript",
          body: "self.createFFmpegCore = () => { throw new Error('tampered'); };",
          headers: { "access-control-allow-origin": "*" },
        })
      : serveEngine(route)
  );
  const refused = page.waitForEvent("console", (message) => /integrity/i.test(message.text()));
  await upload(page, fixture("video.mp4"));
  await chooseFormat(page, "video.mp4", "mkv");
  await convertButton(page).click();
  await refused;
  await expect(card(page, "video.mp4")).toContainText("The converter couldn't load");
});
