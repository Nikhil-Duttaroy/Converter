import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { extensions } from "./constants"
import type { FormatGroup, MediaFile } from "./types"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}


export function getBytesToSize(bytes: number) {
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"]
  if (bytes === 0) return "0 Byte"
  const i = parseInt(String(Math.floor(Math.log(bytes) / Math.log(1024))))
  return Math.round(bytes / Math.pow(1024, i)) + " " + sizes[i]
}

/** Extension in lower case without the dot, or "" if there is none. */
export function getFileExtension(fileName: string) {
  return /\.([^.]+)$/.exec(fileName)?.[1].toLowerCase() ?? ""
}

type MediaKind = keyof typeof extensions

/** Whether a file with this MIME type holds an image, video or audio. */
export function getMediaKind(mimeType: string): MediaKind {
  if (mimeType.startsWith("image/")) return "image"
  return mimeType.startsWith("video/") ? "video" : "audio"
}

/** Whether an output format is for images, video or audio. */
export function getFormatKind(format: string): MediaKind {
  if (extensions.image.includes(format)) return "image"
  return extensions.video.includes(format) ? "video" : "audio"
}

/** Output formats to offer for a file, grouped by kind, without its current format. */
export function getOutputGroups({ file, from }: MediaFile): FormatGroup[] {
  const image = { label: "Image", formats: extensions.image }
  const video = { label: "Video", formats: extensions.video }
  const audio = { label: "Audio", formats: extensions.audio }
  const groups = { image: [image], video: [video, audio], audio: [audio] }

  return groups[getMediaKind(file.type)].map(({ label, formats }) => ({
    label,
    formats: formats.filter((format) => format !== from),
  }))
}

/** Output formats that every one of the files can be converted to. */
export function getSharedOutputGroups([first, ...others]: MediaFile[]): FormatGroup[] {
  const offered = others.map(
    (file) => new Set(getOutputGroups(file).flatMap(({ formats }) => formats))
  )
  return getOutputGroups(first)
    .map(({ label, formats }) => ({
      label,
      formats: formats.filter((format) => offered.every((set) => set.has(format))),
    }))
    .filter(({ formats }) => formats.length > 0)
}
