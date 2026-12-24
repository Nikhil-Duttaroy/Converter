/**
 * FFmpeg utility functions for file conversion
 * @module ffmpeg
 */

"use client";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import type { ConversionProgress, MediaFile } from "./types";
import { getFileExtension } from "./utils";

// The browser refuses these files if they don't match their hash, so a changed or
// compromised copy on the CDN can't run. Update the hashes together with the version.
const ENGINE_URL = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";
const ENGINE_CORE = {
  name: "ffmpeg-core.js",
  type: "text/javascript",
  integrity: "sha384-sKfkiFtvUk+vexk+0EUhEh366190/4WpgUAsUvaxEfyg7+E1Zt5Y5hrsU808g8Q9",
};
const ENGINE_WASM = {
  name: "ffmpeg-core.wasm",
  type: "application/wasm",
  integrity: "sha384-U1VDhkPYrM3wTCT4/vjSpSsKqG/UjljYrYCI4hBSJ02svbCkxuCi6U6u/peg5vpW",
};

// FFmpeg output options for each target format.

const AUDIO_ARGS: Record<string, string[]> = {
  mp3: ["-c:a", "libmp3lame", "-b:a", "192k"],
  wav: ["-c:a", "pcm_s16le"],
  ogg: ["-c:a", "libvorbis", "-q:a", "4"],
  aac: ["-c:a", "aac", "-b:a", "128k"],
  wma: ["-c:a", "wmav2", "-b:a", "192k"],
  flac: ["-c:a", "flac", "-compression_level", "8"],
  m4a: ["-c:a", "aac", "-b:a", "192k", "-profile:a", "aac_low"],
};

const H264_ARGS = ["-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p"];

// Phones that need 3GP expect small, simple video: at most 352x288 at 20 fps.
const MOBILE_ARGS = [
  "-c:v", "libx264", "-preset", "medium", "-crf", "28",
  "-profile:v", "baseline", "-level", "3.0", "-pix_fmt", "yuv420p",
  "-vf", "scale=352:288:force_original_aspect_ratio=decrease:force_divisible_by=2",
  "-r", "20", "-maxrate", "400k", "-bufsize", "800k",
  "-c:a", "aac", "-b:a", "128k",
];

const VIDEO_ARGS: Record<string, string[]> = {
  mp4: ["-c:v", "libx264", "-preset", "faster", "-crf", "28", "-c:a", "aac", "-b:a", "128k"],
  m4v: ["-c:v", "libx264", "-preset", "medium", "-crf", "23", "-profile:v", "high", "-level", "4.1"],
  // FFmpeg doesn't know the .mp4v extension, so the container is set explicitly.
  mp4v: [
    "-c:v", "libx264", "-preset", "fast", "-crf", "28",
    "-profile:v", "baseline", "-level", "3.0", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-f", "mp4",
  ],
  mov: [...H264_ARGS, "-profile:v", "high", "-level", "4.1"],
  webm: [
    "-c:v", "libvpx", "-cpu-used", "4", "-deadline", "realtime", "-b:v", "1M", "-pix_fmt", "yuv420p",
    "-c:a", "libvorbis", "-q:a", "4",
  ],
  mkv: H264_ARGS,
  avi: H264_ARGS,
  wmv: ["-c:v", "wmv2", "-b:v", "2M", "-maxrate", "2M", "-bufsize", "4M"],
  flv: H264_ARGS,
  ogv: ["-c:v", "libtheora", "-q:v", "7"],
  "3gp": MOBILE_ARGS,
  "3g2": MOBILE_ARGS,
  h264: H264_ARGS,
  "264": H264_ARGS,
};

const IMAGE_ARGS: Record<string, string[]> = {
  gif: ["-filter_complex", "[0:v]split[a][b];[a]palettegen[p];[b][p]paletteuse"],
  bmp: ["-pix_fmt", "bgr24"],
  // Icons can't be larger than 256x256.
  ico: ["-vf", "scale='min(256,iw)':'min(256,ih)':force_original_aspect_ratio=decrease"],
  tif: ["-compression_algo", "lzw"],
  tiff: ["-compression_algo", "lzw"],
  tga: [],
  webp: ["-c:v", "libwebp", "-quality", "80"],
};

// Formats the browser can encode itself, without FFmpeg. Safari can't encode WebP.
const CANVAS_FORMATS: Record<string, { mimeType: string; quality?: number }> = {
  jpg: { mimeType: "image/jpeg", quality: 0.92 },
  jpeg: { mimeType: "image/jpeg", quality: 0.92 },
  png: { mimeType: "image/png" },
  webp: { mimeType: "image/webp", quality: 0.8 },
};

// Safari only plays these when the type is given. It recognizes the other formats itself.
const PREVIEW_TYPES: Record<string, string> = {
  m4v: "video/mp4",
  mov: "video/quicktime",
  "3gp": "video/3gpp",
  "3g2": "video/3gpp2",
  aac: "audio/aac",
  m4a: "audio/mp4",
};

// Formats without transparency. Transparent areas are filled with white instead of black.
const OPAQUE_FORMATS = new Set(["jpg", "jpeg", "bmp"]);

interface ConversionOptions {
  signal: AbortSignal; // Aborting stops FFmpeg; the conversion then rejects
  onProgress: (progress: ConversionProgress) => void;
}

async function fetchEngineFile({ name, type, integrity }: typeof ENGINE_CORE): Promise<string> {
  const response = await fetch(`${ENGINE_URL}/${name}`, { integrity });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type }));
}

// Kept after the first download, so restarting FFmpeg after a cancel is quick.
let engineFiles: Promise<[string, string]> | null = null;
let engine: Promise<FFmpeg> | null = null;

async function startFfmpeg(): Promise<FFmpeg> {
  engineFiles ??= Promise.all([fetchEngineFile(ENGINE_CORE), fetchEngineFile(ENGINE_WASM)]);
  const [{ FFmpeg }, [coreURL, wasmURL]] = await Promise.all([import("@ffmpeg/ffmpeg"), engineFiles]);
  const ffmpeg = new FFmpeg();
  await ffmpeg.load({ coreURL, wasmURL });
  return ffmpeg;
}

function getFfmpeg(): Promise<FFmpeg> {
  engine ??= startFfmpeg().catch((cause) => {
    engine = null;
    engineFiles = null;
    console.error("Loading FFmpeg failed:", cause);
    throw new Error("The converter couldn't load. Check your connection and try again.");
  });
  return engine;
}

/** Starts downloading FFmpeg ahead of time. A failure is reported when converting. */
export function preloadFfmpeg(): void {
  getFfmpeg().catch(() => {});
}

/** Settles like the promise, but rejects as soon as the signal is aborted. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/**
 * Runs one conversion in FFmpeg. Rejects with `failureMessage`, which is shown to the user;
 * the technical cause is logged to the console.
 */
async function runFfmpeg(
  source: Blob,
  from: string,
  to: string,
  args: string[],
  { signal, onProgress }: ConversionOptions,
  failureMessage = `Couldn't convert this file to ${to.toUpperCase()}. It may be damaged, or try another format.`
): Promise<Blob> {
  // Fixed names, because FFmpeg gives special meaning to names like "-a.mp4" or "%d.png".
  const input = from ? `input.${from}` : "input";
  const output = `output.${to}`;

  onProgress("loading");
  const ffmpeg = await untilAborted(getFfmpeg(), signal);
  onProgress(0);

  const handleProgress = ({ progress }: { progress: number }) =>
    onProgress(Math.min(Math.max(progress, 0), 1));
  // FFmpeg can't be interrupted, so stop its worker. The next conversion starts a new one.
  const stop = () => {
    ffmpeg.terminate();
    engine = null;
  };
  ffmpeg.on("progress", handleProgress);
  signal.addEventListener("abort", stop);

  try {
    await ffmpeg.writeFile(input, new Uint8Array(await source.arrayBuffer()));
    const exitCode = await ffmpeg.exec(["-nostdin", "-i", input, ...args, "-y", output]);
    if (exitCode !== 0) throw new Error(`FFmpeg exited with code ${exitCode}`);

    const data = (await ffmpeg.readFile(output)) as Uint8Array;
    if (data.length === 0) throw new Error("FFmpeg produced an empty file");
    return new Blob([data], { type: PREVIEW_TYPES[to] });
  } catch (cause) {
    signal.throwIfAborted();
    // The library rejects with a string when FFmpeg itself crashed, for example when it
    // ran out of memory. It can't be used again after that.
    if (typeof cause === "string") stop();
    console.error(`Converting ${from} to ${to} failed:`, cause);
    throw new Error(failureMessage);
  } finally {
    ffmpeg.off("progress", handleProgress);
    signal.removeEventListener("abort", stop);
    if (ffmpeg.loaded) {
      // Either file may be missing if the conversion failed early.
      await Promise.allSettled([ffmpeg.deleteFile(input), ffmpeg.deleteFile(output)]);
    }
  }
}

/** Decodes an image that the browser supports. */
async function decodeImage(source: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Decodes any image, using FFmpeg for formats the browser can't open, such as TIFF. */
async function openImage(file: File, options: ConversionOptions): Promise<HTMLImageElement> {
  try {
    return await decodeImage(file);
  } catch {
    const png = await runFfmpeg(
      file,
      getFileExtension(file.name),
      "png",
      ["-frames:v", "1"],
      options,
      "This image can't be opened. It may be damaged or in an unsupported format."
    );
    return decodeImage(png);
  }
}

function encodeCanvas(canvas: HTMLCanvasElement, format: string): Promise<Blob> {
  const { mimeType, quality } = CANVAS_FORMATS[format];
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("This image is too large for your browser to convert.")),
      mimeType,
      quality
    );
  });
}

async function convertImage(file: File, to: string, options: ConversionOptions): Promise<Blob> {
  const img = await openImage(file, options);
  const canvas = document.createElement("canvas");
  const { width, height } = img;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process this image.");
  if (OPAQUE_FORMATS.has(to)) {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0);

  if (to in CANVAS_FORMATS) {
    const blob = await encodeCanvas(canvas, to);
    // Browsers return a PNG for a format they can't encode. FFmpeg encodes those below.
    if (blob.type === CANVAS_FORMATS[to].mimeType) return blob;
  }

  if (to === "svg") {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image href="${canvas.toDataURL("image/png")}" width="${width}" height="${height}"/></svg>`;
    return new Blob([svg], { type: "image/svg+xml" });
  }

  // The browser can't encode the other formats, so FFmpeg does it from a PNG.
  return runFfmpeg(await encodeCanvas(canvas, "png"), "png", to, IMAGE_ARGS[to], options);
}

/**
 * Converts a single file. Conversions share one FFmpeg instance, so run them one at a time.
 * The caller owns the returned object URL and must revoke it.
 */
export async function convertFile(
  { file, to }: MediaFile,
  options: ConversionOptions
): Promise<{ blob: Blob; url: string; output: string }> {
  let blob: Blob;
  if (file.type.startsWith("image/")) {
    blob = await convertImage(file, to, options);
  } else {
    // -vn drops the video track, and cover art in audio files.
    const args = to in AUDIO_ARGS ? ["-vn", ...AUDIO_ARGS[to]] : VIDEO_ARGS[to];
    blob = await runFfmpeg(file, getFileExtension(file.name), to, args, options);
  }
  return {
    blob,
    // With any other type, Firefox renames downloads: "video.m4v" would become "video.mp4".
    url: URL.createObjectURL(new Blob([blob], { type: "application/octet-stream" })),
    output: `${file.name.replace(/\.[^.]+$/, "")}.${to}`,
  };
}
