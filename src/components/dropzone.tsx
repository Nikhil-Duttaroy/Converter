"use client";
import ReactDropzone, { type FileRejection } from "react-dropzone";
import { Button } from "./ui/button";
import { useEffect, useRef, useState } from "react";
import FileCard from "./fileCard";
import { MediaFile } from "@/lib/types";
import { convertFile, loadFfmpeg } from "@/lib/ffmpeg";
import { getFileExtension } from "@/lib/utils";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import {
  accepted_files,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_MB,
} from "@/lib/constants";
import { Download, Loader2, RotateCcw } from "lucide-react";
import { Badge } from "./ui/badge";

let nextId = 0;

const toMediaFile = (file: File): MediaFile => ({
  id: String(nextId++),
  file,
  from: getFileExtension(file.name),
  to: "",
  status: "idle",
});

const describeRejection = ({ file, errors }: FileRejection) =>
  errors.some((error) => error.code === "file-too-large")
    ? `${file.name} is larger than the ${MAX_FILE_SIZE_MB}MB limit.`
    : `${file.name} isn't a supported audio, video or image file.`;

const downloadFile = ({ url, output }: MediaFile) => {
  if (!url || !output) return;
  const a = document.createElement("a");
  a.href = url;
  a.download = output;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

const releaseFile = ({ url }: MediaFile) => {
  if (url) URL.revokeObjectURL(url);
};

/** Red message box, announced by screen readers when it appears */
const Alert = ({ children }: { children: React.ReactNode }) => (
  <div
    className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded break-words max-w-full"
    role="alert"
  >
    {children}
  </div>
);

/**
 * Dropzone component that handles file uploads and conversions
 * Uses FFmpeg.wasm for client-side file conversion
 */
const Dropzone = () => {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [rejections, setRejections] = useState<string[]>([]);
  const [engine, setEngine] = useState<"loading" | "ready" | "failed">("loading");
  // Stays true until the running batch ends, even if its files have been removed
  const [isBusy, setIsBusy] = useState(false);
  const ffmpegRef = useRef<FFmpeg | null>(null);
  // Lets a running batch notice files that were removed after it started
  const removedIds = useRef(new Set<string>());

  /** Load FFmpeg. Only needed once: it is reused for every batch */
  const loadEngine = async () => {
    setEngine("loading");
    try {
      ffmpegRef.current = await loadFfmpeg();
      setEngine("ready");
    } catch (error) {
      console.error("Loading FFmpeg failed:", error);
      setEngine("failed");
    }
  };

  useEffect(() => {
    loadEngine();
  }, []);

  const updateFile = (id: string, changes: Partial<MediaFile>) =>
    setFiles((current) =>
      current.map((file) => (file.id === id ? { ...file, ...changes } : file))
    );

  const handleDrop = (accepted: File[], rejected: FileRejection[]) => {
    setFiles(accepted.map(toMediaFile));
    setRejections(rejected.map(describeRejection));
  };

  const handleRemove = (file: MediaFile) => {
    removedIds.current.add(file.id);
    releaseFile(file);
    setFiles((current) => current.filter(({ id }) => id !== file.id));
  };

  const handleReset = () => {
    files.forEach(releaseFile);
    setFiles([]);
    setRejections([]);
  };

  /** Convert files one at a time, smallest first so that results appear early */
  const convert = async (targets: MediaFile[]) => {
    const ffmpeg = ffmpegRef.current;
    if (!ffmpeg || isBusy) return;

    setIsBusy(true);
    targets.forEach(({ id }) =>
      updateFile(id, { status: "converting", error: undefined })
    );

    const queue = [...targets].sort((a, b) => a.file.size - b.file.size);
    for (const target of queue) {
      if (removedIds.current.has(target.id)) continue;
      try {
        const result = await convertFile(ffmpeg, target);
        if (removedIds.current.has(target.id)) {
          URL.revokeObjectURL(result.url);
        } else {
          updateFile(target.id, { status: "converted", ...result });
        }
      } catch (error) {
        updateFile(target.id, {
          status: "error",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    setIsBusy(false);
  };

  const rejectionAlert = rejections.length > 0 && (
    <Alert>
      {rejections.map((message, index) => (
        <p key={index}>{message}</p>
      ))}
    </Alert>
  );

  // Render file list and conversion controls
  if (files.length > 0) {
    const converted = files.filter(({ status }) => status === "converted");
    const pending = files.filter(({ status }) => status === "idle" || status === "error");
    const isConverting = files.some(({ status }) => status === "converting");

    return (
      <div className="flex flex-col items-center space-y-4 w-full pb-4">
        {rejectionAlert}
        {files.every(({ status }) => status === "error") && (
          <Alert>
            Failed to convert all files. Please try with smaller files or a different format.
          </Alert>
        )}
        <h1 className="text-3xl font-bold text-center">Uploaded Files</h1>
        {/* File cards list */}
        <div className="flex flex-col items-center space-y-4 w-[80%]">
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              canRetry={engine === "ready" && !isBusy}
              onFormatChange={(to) =>
                updateFile(file.id, { to, status: "idle", error: undefined })
              }
              onDownload={() => downloadFile(file)}
              onRetry={() => convert([file])}
              onRemove={() => handleRemove(file)}
            />
          ))}
        </div>

        {engine === "failed" && (
          <Alert>
            <div className="flex flex-wrap items-center justify-center gap-4">
              The converter couldn&apos;t load. Check your connection and try again.
              <Button size="sm" onClick={loadEngine}>
                <RotateCcw /> Try again
              </Button>
            </div>
          </Alert>
        )}
        {engine === "loading" && (
          <Badge>
            <Loader2 className="animate-spin" />
            Accessing Conversion Powers
          </Badge>
        )}

        <div className="flex flex-wrap justify-center gap-4">
          {engine === "ready" && (pending.length > 0 || isConverting) && (
            <Button
              disabled={isBusy || pending.some(({ to }) => !to)}
              onClick={() => convert(pending)}
            >
              {/* Busy with nothing on screen converting: the file was removed, but FFmpeg is still on it */}
              {isBusy && !isConverting ? "Finishing removed file..." : "Convert Files"}
            </Button>
          )}
          {converted.length > 1 && !isConverting && (
            <Button onClick={() => converted.forEach(downloadFile)}>
              <Download /> Download All
            </Button>
          )}
          {converted.length > 0 && !isConverting && (
            <Button variant="secondary" onClick={handleReset}>
              Convert More Files
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Render dropzone when no files are uploaded
  return (
    <>
      {rejectionAlert}
      <ReactDropzone
        onDrop={handleDrop}
        accept={accepted_files}
        maxSize={MAX_FILE_SIZE}
      >
        {({ getRootProps, getInputProps, isDragActive }) => (
          <div
            {...getRootProps()}
            className="flex items-center justify-center border-2 border-dashed shadow-sm cursor-pointer bg-background h-72 lg:h-80 xl:h-96 w-4/5 md:w-3/5 rounded-3xl border-secondary"
          >
            <input {...getInputProps()} aria-label="Choose files to convert" />
            <div className="space-y-4 text-foreground flex flex-col justify-center items-center">
              {!isDragActive ? (
                <>
                  <p className="text-lg font-bold">Drag & Drop your files here</p>
                  <p className="text-base">or</p>
                  <Button variant="default" size="lg">
                    Browse Files
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    Maximum file size: {MAX_FILE_SIZE_MB}MB
                  </p>
                </>
              ) : (
                <p className="text-lg font-bold">Yes, go on, drop them here.</p>
              )}
            </div>
          </div>
        )}
      </ReactDropzone>
    </>
  );
};

export default Dropzone;
