import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { extensions } from "./constants"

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

/** Output formats to offer for a file, grouped by kind, without its current format. */
export function getOutputGroups(mimeType: string, from: string) {
  const image = { label: "Image", formats: extensions.image }
  const video = { label: "Video", formats: extensions.video }
  const audio = { label: "Audio", formats: extensions.audio }

  const groups = mimeType.startsWith("image/")
    ? [image]
    : mimeType.startsWith("video/")
      ? [video, audio]
      : [audio]

  return groups.map(({ label, formats }) => ({
    label,
    formats: formats.filter((format) => format !== from),
  }))
}
