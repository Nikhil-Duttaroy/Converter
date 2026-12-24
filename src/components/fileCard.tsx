import React, { useState } from "react";
import { Button } from "./ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { getBytesToSize, getOutputGroups } from "@/lib/utils";
import type { MediaFile } from "@/lib/types";
import { Badge } from "./ui/badge";
import { Download, Loader2, OctagonAlert, RotateCcw, X } from "lucide-react";
import FormatPicker from "./formatPicker";
import { FilePreviewDialog } from "./filePreview";

/**
 * Props for the FileCard component
 */
type Props = {
  file: MediaFile;
  canRetry: boolean; // False while another conversion is running
  onFormatChange: (format: string) => void;
  onDownload: () => void;
  onRetry: () => void;
  onRemove: () => void;
};

/** Spinner with a progress bar, which stays empty while the progress isn't known */
const ConversionStatus = ({ file: { file, progress } }: { file: MediaFile }) => {
  const percent = typeof progress === "number" ? Math.round(progress * 100) : undefined;

  return (
    <div className="w-full sm:w-fit space-y-2">
      <Badge variant="default" className="w-full">
        <Loader2 className="animate-spin mr-2 h-4 w-4" />
        {progress === "loading" ? "Accessing Conversion Powers" : `Converting${percent ? ` ${percent}%` : ""}`}
      </Badge>
      <div
        role="progressbar"
        aria-label={`Converting ${file.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1 min-w-36 overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full bg-primary transition-[width]"
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
    </div>
  );
};

/**
 * FileCard component that displays file information and conversion controls
 * Handles different states: format selection, waiting, converting, converted and error
 */
const FileCard = ({
  file,
  canRetry,
  onFormatChange,
  onDownload,
  onRetry,
  onRemove,
}: Props) => {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const { name, size } = file.file;

  const formatPicker = (
    <FormatPicker
      target={name}
      placeholder="Convert To"
      value={file.to}
      groups={getOutputGroups(file)}
      onChange={onFormatChange}
    />
  );

  return (
    <>
      <Card className="flex flex-col sm:flex-row items-start sm:items-center w-full justify-between gap-4 p-4">
        <CardHeader className="w-full sm:w-2/5 p-0 min-w-0">
          <div className="text-sm sm:text-base flex items-center gap-2 min-w-0">
            <Button
              variant="outline"
              onClick={() => setIsPreviewOpen(true)}
              className="w-[80%] md:w-auto min-w-0 shrink px-2 py-0"
              title="Preview"
            >
              <span className="sr-only">Preview </span>
              <span className="truncate">{name}</span>
              <span className="text-muted-foreground shrink-0">
                ({getBytesToSize(size)})
              </span>
            </Button>
            <Button
              variant="outline"
              onClick={onRemove}
              className="md:hidden w-auto ml-auto px-2 has-[>svg]:px-2 py-0"
              aria-label={`Remove ${name}`}
            >
              <X />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex justify-start items-center w-full sm:w-2/5 gap-4 p-0">
          <CardAction className="w-full sm:w-auto">
            {file.status === "idle" && formatPicker}
            {file.status === "queued" && (
              <Badge variant="secondary" className="w-full sm:w-auto">
                Waiting
              </Badge>
            )}
            {file.status === "converting" && <ConversionStatus file={file} />}
            {file.status === "converted" && (
              <Button onClick={onDownload} className="w-full sm:w-auto">
                <Download className="mr-2 h-4 w-4" /> Download
                <span className="sr-only"> {name}</span>
              </Button>
            )}
            {file.status === "error" && (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2 items-center">
                  {formatPicker}
                  <Button variant="outline" disabled={!canRetry} onClick={onRetry}>
                    <RotateCcw /> Retry
                    <span className="sr-only"> {name}</span>
                  </Button>
                </div>
                <p className="flex gap-2 text-sm text-red-400">
                  <OctagonAlert className="size-4 shrink-0 mt-0.5" />
                  {file.error}
                </p>
              </div>
            )}
          </CardAction>
        </CardContent>
        <CardFooter className="hidden md:block w-auto p-0">
          <Button variant="outline" onClick={onRemove}>
            Remove<span className="sr-only"> {name}</span>
          </Button>
        </CardFooter>
      </Card>
      <FilePreviewDialog
        file={file}
        isOpen={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
      />
    </>
  );
};

export default FileCard;
