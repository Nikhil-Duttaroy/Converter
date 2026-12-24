export const accepted_files = {
  "audio/*": [],
  "video/*": [],
  "image/*": [],
};

// Output formats offered in the UI. Only list a format once a real conversion to it
// has been checked end to end. Currently held back:
//   image: gif, bmp, ico, tif, tiff, raw, tga - saved as JPEG data
//   video: webm, mp4v, 3gp, 3g2 - wrong codec or container; hevc, 265 - encoder hangs
//   audio: wav, ogg - encoded as AAC; from video also wma, flac, m4a - video track kept
export const extensions = {
  image: ["jpg", "jpeg", "png", "webp", "svg"],
  video: [
    "mp4",
    "m4v",
    "avi",
    "mov",
    "wmv",
    "mkv",
    "flv",
    "ogv",
    "h264",
    "264",
  ],
  audio: ["mp3", "aac", "wma", "flac", "m4a"],
  audioFromVideo: ["mp3", "aac"],
};

export const MAX_FILE_SIZE = 2000 * 1024 * 1024; // 2GB
export const MAX_FILE_SIZE_MB = MAX_FILE_SIZE / (1024 * 1024);
export const CHUNK_SIZE = 2; // Reduce chunk size for large files
export const MEMORY_SPLIT = 0.8; // 80% of available memory for processing
export const MIN_MEMORY = 64 * 1024 * 1024; // 64MB minimum
export const DEFAULT_MEMORY = 512 * 1024 * 1024; // 512MB default

// File format sets
export const WEB_FRIENDLY_IMAGE_FORMATS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'ico',
  'tif',
  'tiff',
  'raw',
  'tga'
]);
export const VECTOR_FORMATS = new Set(['svg']);

// FFmpeg codec presets
export const VIDEO_CODEC_PRESETS = {
  h264: {
    codec: 'libx264',
    crf: '28',
    preset: 'faster',
    profile: 'main',
  },
  vp8: {
    codec: 'libvpx',
    cpuUsed: '4',
    deadline: 'realtime',
    bitrate: '1M',
  }
} as const;

export const AUDIO_CODEC_PRESETS = {
  aac: {
    codec: 'aac',
    bitrate: '128k',
  },
  mp3: {
    codec: 'libmp3lame',
    bitrate: '192k',
    compressionLevel: '2',
  },
  vorbis: {
    codec: 'libvorbis',
    quality: '4',
  }
} as const;