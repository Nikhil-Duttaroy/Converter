export type FileStatus = "idle" | "converting" | "converted" | "error";

export interface MediaFile {
  id: string;
  file: File;
  from: string; // Original extension, lower case
  to: string; // Chosen output format, "" until the user picks one
  status: FileStatus;
  url?: string; // Object URL of the converted file
  output?: string; // File name of the converted file
  error?: string; // Why the last conversion failed, shown to the user
}
