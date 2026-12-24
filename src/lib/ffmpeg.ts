/**
 * FFmpeg utility functions for file conversion
 * @module ffmpeg
 */

"use client";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL, fetchFile } from "@ffmpeg/util";
import { MediaFile } from "./types";
import { getFileExtension } from "./utils";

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
};

// Formats the browser can encode itself, without FFmpeg.
const CANVAS_FORMATS: Record<string, { mimeType: string; quality?: number }> = {
  jpg: { mimeType: "image/jpeg", quality: 0.92 },
  jpeg: { mimeType: "image/jpeg", quality: 0.92 },
  png: { mimeType: "image/png" },
  webp: { mimeType: "image/webp", quality: 0.8 },
};

/**
 * Loads and initializes FFmpeg with core and WASM files
 * @returns {Promise<FFmpeg>} Initialized FFmpeg instance
 */
export async function loadFfmpeg(): Promise<FFmpeg> {
  const ffmpeg = new FFmpeg();
  const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";
  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
  });
  return ffmpeg;
}

/**
 * Runs one conversion in FFmpeg. Rejects with a message that can be shown to the user;
 * the technical cause is logged to the console.
 */
async function runFfmpeg(
  ffmpeg: FFmpeg,
  source: Blob,
  from: string,
  to: string,
  args: string[]
): Promise<Blob> {
  // Fixed names, because FFmpeg gives special meaning to names like "-a.mp4" or "%d.png".
  const input = from ? `input.${from}` : "input";
  const output = `output.${to}`;

  try {
    await ffmpeg.writeFile(input, await fetchFile(source));
    const exitCode = await ffmpeg.exec(["-nostdin", "-i", input, ...args, "-y", output]);
    if (exitCode !== 0) throw new Error(`FFmpeg exited with code ${exitCode}`);

    const data = (await ffmpeg.readFile(output)) as Uint8Array;
    if (data.length === 0) throw new Error("FFmpeg produced an empty file");
    return new Blob([data]);
  } catch (cause) {
    console.error(`Converting ${from} to ${to} failed:`, cause);
    throw new Error(
      `Couldn't convert this file to ${to.toUpperCase()}. It may be damaged, or try another format.`
    );
  } finally {
    // Either file may be missing if the conversion failed early.
    await Promise.allSettled([ffmpeg.deleteFile(input), ffmpeg.deleteFile(output)]);
  }
}

/** Decodes an image in the browser and draws it on a canvas. */
async function drawImage(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Your browser can't open this image."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser couldn't process this image.");
    ctx.drawImage(img, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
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

async function convertImage(ffmpeg: FFmpeg, file: File, to: string): Promise<Blob> {
  const canvas = await drawImage(file);

  if (to in CANVAS_FORMATS) return encodeCanvas(canvas, to);

  if (to === "svg") {
    const { width, height } = canvas;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image href="${canvas.toDataURL("image/png")}" width="${width}" height="${height}"/></svg>`;
    return new Blob([svg], { type: "image/svg+xml" });
  }

  // The browser can't write the other formats, so FFmpeg encodes them from a PNG.
  return runFfmpeg(ffmpeg, await encodeCanvas(canvas, "png"), "png", to, IMAGE_ARGS[to]);
}

/**
 * Converts a single file. Conversions share one FFmpeg instance, so run them one at a time.
 * The caller owns the returned object URL and must revoke it.
 */
export async function convertFile(
  ffmpeg: FFmpeg,
  { file, to }: MediaFile
): Promise<{ url: string; output: string }> {
  let blob: Blob;
  if (file.type.startsWith("image/")) {
    blob = await convertImage(ffmpeg, file, to);
  } else {
    // -vn drops the video track, and cover art in audio files.
    const args = to in AUDIO_ARGS ? ["-vn", ...AUDIO_ARGS[to]] : VIDEO_ARGS[to];
    blob = await runFfmpeg(ffmpeg, file, getFileExtension(file.name), to, args);
  }
  return {
    url: URL.createObjectURL(blob),
    output: `${file.name.replace(/\.[^.]+$/, "")}.${to}`,
  };
}
