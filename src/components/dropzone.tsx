"use client";
import { type FileRejection } from "react-dropzone";
import { Button } from "./ui/button";
import { useRef, useState } from "react";
import FileCard from "./fileCard";
import FormatPicker from "./formatPicker";
import UploadArea from "./uploadArea";
import type { MediaFile } from "@/lib/types";
import { convertFile, preloadFfmpeg } from "@/lib/ffmpeg";
import {
  getBytesToSize,
  getFileExtension,
  getSharedOutputGroups,
} from "@/lib/utils";
import { MAX_FILE_SIZE } from "@/lib/constants";
import { Download } from "lucide-react";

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
    ? `${file.name} is larger than the ${getBytesToSize(MAX_FILE_SIZE)} limit.`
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
  const [isBusy, setIsBusy] = useState(false);
  // These let a running batch react to what the user does in the meantime
  const activeJob = useRef<{ id: string; controller: AbortController } | null>(null);
  const isCancelled = useRef(false);
  const removedIds = useRef(new Set<string>());

  const updateFile = (id: string, changes: Partial<MediaFile>) =>
    setFiles((current) =>
      current.map((file) => (file.id === id ? { ...file, ...changes } : file))
    );

  const handleDrop = (accepted: File[], rejected: FileRejection[]) => {
    const added = accepted.map(toMediaFile);
    setFiles((current) => [...current, ...added]);
    setRejections(rejected.map(describeRejection));
    // Most image conversions don't need FFmpeg; all audio and video ones do
    if (accepted.some(({ type }) => !type.startsWith("image/"))) preloadFfmpeg();
  };

  const handleRemove = (file: MediaFile) => {
    removedIds.current.add(file.id);
    if (activeJob.current?.id === file.id) activeJob.current.controller.abort();
    releaseFile(file);
    setFiles((current) => current.filter(({ id }) => id !== file.id));
  };

  const handleCancel = () => {
    isCancelled.current = true;
    activeJob.current?.controller.abort();
  };

  const handleReset = () => {
    files.forEach(releaseFile);
    setFiles([]);
    setRejections([]);
  };

  /** Convert files one at a time, smallest first so that results appear early */
  const convert = async (targets: MediaFile[]) => {
    if (isBusy) return;
    isCancelled.current = false;
    setIsBusy(true);
    targets.forEach(({ id }) => updateFile(id, { status: "queued", error: undefined }));

    const queue = [...targets].sort((a, b) => a.file.size - b.file.size);
    for (const target of queue) {
      if (isCancelled.current) break;
      if (removedIds.current.has(target.id)) continue;

      const controller = new AbortController();
      const { signal } = controller;
      activeJob.current = { id: target.id, controller };
      updateFile(target.id, { status: "converting", progress: undefined });
      try {
        const result = await convertFile(target, {
          signal,
          onProgress: (progress) => updateFile(target.id, { progress }),
        });
        if (signal.aborted) URL.revokeObjectURL(result.url);
        else updateFile(target.id, { status: "converted", ...result });
      } catch (error) {
        if (signal.aborted) continue;
        updateFile(target.id, {
          status: "error",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    activeJob.current = null;
    // Anything cancelled goes back to the start, with its format still chosen
    setFiles((current) =>
      current.map((file) =>
        file.status === "queued" || file.status === "converting" ? { ...file, status: "idle" } : file
      )
    );
    setIsBusy(false);
  };

  const rejectionAlert = rejections.length > 0 && (
    <Alert>
      {rejections.map((message, index) => (
        <p key={index}>{message}</p>
      ))}
    </Alert>
  );

  if (files.length === 0) {
    return (
      <>
        {rejectionAlert}
        <UploadArea compact={false} onDrop={handleDrop} />
      </>
    );
  }

  const converted = files.filter(({ status }) => status === "converted");
  const pending = files.filter(({ status }) => status === "idle" || status === "error");
  const isConverting = files.some(({ status }) => status === "queued" || status === "converting");
  const sharedGroups = pending.length > 1 ? getSharedOutputGroups(pending) : [];
  const sharedFormat = pending.every(({ to }) => to === pending[0].to) ? pending[0]?.to : "";

  return (
    <div className="flex flex-col items-center space-y-4 w-full pb-4">
      {rejectionAlert}
      {files.every(({ status }) => status === "error") && (
        <Alert>
          Failed to convert all files. Please try with smaller files or a different format.
        </Alert>
      )}
      <h2 className="text-3xl font-bold text-center">Uploaded Files</h2>
      <UploadArea compact onDrop={handleDrop} />
      {/* File cards list */}
      <div className="flex flex-col items-center space-y-4 w-[80%]">
        {files.map((file) => (
          <FileCard
            key={file.id}
            file={file}
            canRetry={!isBusy}
            onFormatChange={(to) =>
              updateFile(file.id, { to, status: "idle", error: undefined })
            }
            onDownload={() => downloadFile(file)}
            onRetry={() => convert([file])}
            onRemove={() => handleRemove(file)}
          />
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        {!isConverting && sharedGroups.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground shrink-0">All files</span>
            <FormatPicker
              target="all files"
              placeholder="Convert To"
              value={sharedFormat}
              groups={sharedGroups}
              onChange={(to) =>
                pending.forEach(({ id }) =>
                  updateFile(id, { to, status: "idle", error: undefined })
                )
              }
            />
          </div>
        )}
        {(pending.length > 0 || isConverting) && (
          <Button
            disabled={isBusy || pending.some(({ to }) => !to)}
            onClick={() => convert(pending)}
          >
            Convert Files
          </Button>
        )}
        {isConverting && (
          <Button variant="outline" onClick={handleCancel}>
            Cancel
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
      <p role="status" className="sr-only">
        {isConverting && "Converting. "}
        {(isConverting || converted.length > 0) &&
          `${converted.length} of ${files.length} files converted.`}
      </p>
    </div>
  );
};

export default Dropzone;
