export type FileStatus = "idle" | "queued" | "converting" | "converted" | "error";

export interface MediaFile {
  id: string;
  file: File;
  from: string; // Original extension, lower case
  to: string; // Chosen output format, "" until the user picks one
  status: FileStatus;
  progress?: ConversionProgress; // Only while converting
  blob?: Blob; // The converted file
  url?: string; // Object URL for downloading the converted file
  output?: string; // File name of the converted file
  error?: string; // Why the last conversion failed, shown to the user
}

/** Share of the work done, from 0 to 1, or "loading" while FFmpeg is being downloaded. */
export type ConversionProgress = number | "loading";

export interface FormatGroup {
  label: string;
  formats: string[];
}
