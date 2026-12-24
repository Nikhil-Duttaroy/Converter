import { test as base, expect, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const CORE_DIR = path.join(process.cwd(), "node_modules/@ffmpeg/core/dist/umd");

export const fixture = (name: string) => path.join(__dirname, "fixtures", name);

/** Same bytes under a different name, for tests that need several files. */
export const copyOf = (source: string, name: string, mimeType: string) => ({
  name,
  mimeType,
  buffer: readFileSync(fixture(source)),
});

export const corruptVideo = (name: string) => ({
  name,
  mimeType: "video/mp4",
  buffer: Buffer.from("this is not a video"),
});

export const card = (page: Page, name: string) =>
  page.locator('[data-slot="card"]').filter({ hasText: name });

export const convertButton = (page: Page) =>
  page.getByRole("button", { name: "Convert Files" });

export const downloadButton = (page: Page, name: string) =>
  card(page, name).getByRole("button", { name: /^Download/ });

export const upload = (page: Page, files: Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0]) =>
  page.locator('input[type="file"]').setInputFiles(files);

export async function chooseFormat(page: Page, name: string, format: string) {
  await card(page, name).getByRole("combobox").click();
  const option = page.getByRole("option", { name: format, exact: true });
  // Scrolling the list adds an arrow that moves the options, so let it settle before clicking.
  await option.hover();
  await option.click();
}

export async function download(page: Page, name: string) {
  const [result] = await Promise.all([
    page.waitForEvent("download"),
    downloadButton(page, name).click(),
  ]);
  return { filename: result.suggestedFilename(), bytes: readFileSync(await result.path()) };
}

export const ENGINE_URL = "https://unpkg.com/**";

/** Serves the FFmpeg engine from node_modules instead of the CDN. */
export const serveEngine = (route: Route) =>
  route.fulfill({
    path: path.join(CORE_DIR, path.basename(new URL(route.request().url()).pathname)),
    headers: { "access-control-allow-origin": "*" },
  });

/** The headers Netlify sends in production, read from netlify.toml. */
export const productionHeaders: Record<string, string> = Object.fromEntries(
  [...readFileSync("netlify.toml", "utf8").matchAll(/^\s*([A-Z][\w-]+) = "(.*)"$/gm)].map(([, name, value]) => [name, value])
);

/** Opens the app and waits until it responds to input. */
export async function openApp(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => {
    const input = document.querySelector('input[type="file"]');
    return input && Object.keys(input).some((key) => key.startsWith("__reactProps"));
  });
}

export interface ProbeResult {
  decodes: boolean;
  streams: { type: string; codec: string; width?: number; height?: number }[];
}
type Probe = (extension: string, bytes: Buffer) => Promise<ProbeResult>;

// Runs in a web worker: fully decodes a file with FFmpeg and reports its streams.
const PROBE_WORKER = `
  importScripts("/ffmpeg-core.js");
  const ready = createFFmpegCore({
    mainScriptUrlOrBlob: "/ffmpeg-core.js#" + btoa(JSON.stringify({ wasmURL: "/ffmpeg-core.wasm" })),
  });
  onmessage = async ({ data: { extension, base64 } }) => {
    const core = await ready;
    const name = "probe." + extension;
    const lines = [];
    core.setLogger(({ message }) => lines.push(message));
    core.FS.writeFile(name, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
    const exitCode = core.exec("-nostdin", "-i", name, "-f", "null", "-");
    core.reset();
    core.FS.unlink(name);
    const end = lines.findIndex((l) => l.startsWith("Stream mapping:"));
    const streams = lines.slice(0, end === -1 ? undefined : end).flatMap((l) => {
      const match = /Stream #0:\\d+.*?: (Video|Audio): (\\w+)/.exec(l);
      if (!match) return [];
      const size = /, (\\d+)x(\\d+)/.exec(l);
      return [{ type: match[1].toLowerCase(), codec: match[2], ...(size && { width: +size[1], height: +size[2] }) }];
    });
    postMessage({ decodes: exitCode === 0, streams });
  };
`;

export const test = base.extend<{ page: Page }, { probe: Probe }>({
  page: async ({ page, baseURL }, provide) => {
    // Run every test under the production security headers.
    await page.route(`${baseURL}/**`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), ...productionHeaders } });
    });
    await page.route(ENGINE_URL, serveEngine);
    await openApp(page);
    await provide(page);
    // A test can finish while files are still loading; don't let that fail it.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  },
  probe: [
    async ({ browser }, provide) => {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.route("http://probe.test/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === "/") return route.fulfill({ contentType: "text/html", body: "<p>probe</p>" });
        if (pathname === "/worker.js") return route.fulfill({ contentType: "text/javascript", body: PROBE_WORKER });
        return route.fulfill({ path: path.join(CORE_DIR, path.basename(pathname)) });
      });
      await page.goto("http://probe.test/");
      const worker = await page.evaluateHandle(() => new Worker("/worker.js"));
      await provide((extension, bytes) =>
        worker.evaluate(
          (w, data) =>
            new Promise<ProbeResult>((resolve) => {
              w.onmessage = (event) => resolve(event.data);
              w.postMessage(data);
            }),
          { extension, base64: bytes.toString("base64") }
        )
      );
      await context.close();
    },
    { scope: "worker" },
  ],
});

export { expect };
