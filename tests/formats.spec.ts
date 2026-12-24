import { extensions } from "../src/lib/constants";
import { chooseFormat, convertButton, download, downloadButton, expect, fixture, test, upload } from "./helpers";

// The codecs each output format must contain. A format may only be offered if it is listed here.
const IMAGE: Record<string, string> = {
  jpg: "mjpeg",
  jpeg: "mjpeg",
  png: "png",
  webp: "webp",
  gif: "gif",
  bmp: "bmp",
  ico: "bmp",
  tif: "tiff",
  tiff: "tiff",
  tga: "targa",
  svg: "svg",
};
const VIDEO: Record<string, string[]> = {
  mp4: ["h264", "aac"],
  m4v: ["h264", "aac"],
  mp4v: ["h264", "aac"],
  "3gp": ["h264", "aac"],
  "3g2": ["h264", "aac"],
  mov: ["h264", "aac"],
  avi: ["h264", "mp3"],
  flv: ["h264", "mp3"],
  mkv: ["h264", "vorbis"],
  wmv: ["wmv2", "wmav2"],
  webm: ["vp8", "vorbis"],
  ogv: ["theora", "vorbis"],
  h264: ["h264"],
  "264": ["h264"],
};
const AUDIO: Record<string, string> = {
  mp3: "mp3",
  wav: "pcm_s16le",
  ogg: "vorbis",
  aac: "aac",
  wma: "wmav2",
  flac: "flac",
  m4a: "aac",
};

const without = <T>(formats: Record<string, T>, ...excluded: string[]) =>
  Object.entries(formats).filter(([format]) => !excluded.includes(format));

test("the offered formats are exactly the ones tested here", () => {
  expect([...extensions.image].sort()).toEqual(Object.keys(IMAGE).sort());
  expect([...extensions.video].sort()).toEqual(Object.keys(VIDEO).sort());
  expect([...extensions.audio].sort()).toEqual(Object.keys(AUDIO).sort());
});

const imageCases = [
  ...without(IMAGE, "png").map(([to, codec]) => ({ source: "image.png", to, codec })),
  { source: "image.jpg", to: "png", codec: "png" },
];
for (const { source, to, codec } of imageCases) {
  test(`${source} converts to ${to}`, async ({ page, probe, browserName }) => {
    // Firefox itself saves WebP files correctly.
    test.skip(browserName === "firefox" && to === "webp", "Playwright doesn't report WebP downloads in Firefox");
    await upload(page, fixture(source));
    await chooseFormat(page, source, to);
    await convertButton(page).click();
    const { filename, bytes } = await download(page, source);

    expect(filename).toBe(`image.${to}`);
    if (to === "svg") {
      expect(bytes.toString()).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"');
      return;
    }
    // Icons are limited to 256 px, so the 320x240 source is scaled to fit.
    const size = to === "ico" ? { width: 256, height: 192 } : { width: 320, height: 240 };
    expect(await probe(to, bytes)).toEqual({ decodes: true, streams: [{ type: "video", codec, ...size }] });
  });
}

const mediaCases = [
  ...without(VIDEO, "mp4").map(([to, codecs]) => ({ source: "video.mp4", to, codecs })),
  { source: "video.mov", to: "mp4", codecs: VIDEO.mp4 },
  ...without(AUDIO).map(([to, codec]) => ({ source: "video.mp4", to, codecs: [codec] })),
  ...without(AUDIO, "wav").map(([to, codec]) => ({ source: "audio.wav", to, codecs: [codec] })),
  { source: "audio.mp3", to: "wav", codecs: [AUDIO.wav] },
];
for (const { source, to, codecs } of mediaCases) {
  test(`${source} converts to ${to}`, async ({ page, probe }) => {
    await upload(page, fixture(source));
    await chooseFormat(page, source, to);
    await convertButton(page).click();
    await expect(downloadButton(page, source)).toBeVisible();
    const { filename, bytes } = await download(page, source);

    expect(filename).toBe(source.replace(/\w+$/, to));
    const result = await probe(to, bytes);
    expect(result.decodes).toBe(true);
    expect(result.streams.map((stream) => stream.codec)).toEqual(codecs);
  });
}

test("3gp keeps the picture's proportions", async ({ page, probe }) => {
  await upload(page, fixture("video.mp4"));
  await chooseFormat(page, "video.mp4", "3gp");
  await convertButton(page).click();
  const { bytes } = await download(page, "video.mp4");
  const { width, height } = (await probe("3gp", bytes)).streams[0];
  expect(width! / height!).toBeCloseTo(320 / 240, 1);
});
