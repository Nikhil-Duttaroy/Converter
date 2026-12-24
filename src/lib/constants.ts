export const accepted_files = {
  "audio/*": [],
  "video/*": [],
  "image/*": [],
};

// Output formats offered in the UI. Each one is converted and checked in
// tests/formats.spec.ts; add a test there before adding a format here.
// Deliberately left out:
//   hevc, 265 - the encoder needs threads and hangs in single-threaded FFmpeg.wasm
//   raw - has no header, so nothing can tell the image's size when opening it
export const extensions = {
  image: [
    "jpg",
    "jpeg",
    "png",
    "webp",
    "gif",
    "bmp",
    "ico",
    "tif",
    "tiff",
    "tga",
    "svg",
  ],
  video: [
    "mp4",
    "m4v",
    "mp4v",
    "mov",
    "webm",
    "mkv",
    "avi",
    "wmv",
    "flv",
    "ogv",
    "3gp",
    "3g2",
    "h264",
    "264",
  ],
  audio: ["mp3", "wav", "ogg", "aac", "wma", "flac", "m4a"],
};

export const MAX_FILE_SIZE = 2000 * 1024 * 1024; // 2GB
export const MAX_FILE_SIZE_MB = MAX_FILE_SIZE / (1024 * 1024);
