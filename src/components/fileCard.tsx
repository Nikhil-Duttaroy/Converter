import React, { useState } from "react";
import { Button } from "./ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getBytesToSize, getOutputGroups } from "@/lib/utils";
import { MediaFile } from "@/lib/types";
import { Badge } from "./ui/badge";
import { Download, Loader2, OctagonAlert, RotateCcw, X } from "lucide-react";
import { FilePreviewDialog } from "./filePreview";

/**
 * Props for the FileCard component
 */
type Props = {
  file: MediaFile;
  canRetry: boolean; // False while FFmpeg is loading or busy
  onFormatChange: (format: string) => void;
  onDownload: () => void;
  onRetry: () => void;
  onRemove: () => void;
};

/**
 * FileCard component that displays file information and conversion controls
 * Handles different states: format selection, converting, converted and error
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
  const { name, size, type } = file.file;

  const formatPicker = (
    <Select value={file.to} onValueChange={onFormatChange}>
      <SelectTrigger
        className="w-full sm:w-[180px]"
        aria-label={
          file.to ? `Convert ${name} to ${file.to}` : `Choose a format for ${name}`
        }
      >
        <SelectValue placeholder="Convert To" />
      </SelectTrigger>
      <SelectContent className="h-fit">
        {getOutputGroups(type, file.from).map(({ label, formats }) => (
          <SelectGroup key={label}>
            <SelectLabel className="text-muted-foreground">{label}</SelectLabel>
            <div className="grid grid-cols-3 md:grid-cols-2 gap-x-2">
              {formats.map((format) => (
                <SelectItem key={format} value={format}>
                  {format}
                </SelectItem>
              ))}
            </div>
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <>
      <Card className="flex flex-col sm:flex-row items-start sm:items-center w-full justify-between gap-4 p-4">
        <CardHeader className="w-full sm:w-2/5 p-0 min-w-0">
          <div className="text-sm sm:text-base flex items-center gap-2 overflow-hidden">
            <Button
              variant="outline"
              onClick={() => setIsPreviewOpen(true)}
              className="w-[80%] md:w-auto px-2 py-0"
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
            {file.status === "converting" && (
              <Badge variant="default" className="w-full sm:w-auto">
                <Loader2 className="animate-spin mr-2 h-4 w-4" />
                Converting
              </Badge>
            )}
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
          <Button
            variant="default"
            onClick={onRemove}
            className="w-full sm:w-auto"
          >
            Remove<span className="sr-only"> {name}</span>
          </Button>
        </CardFooter>
      </Card>
      <FilePreviewDialog
        file={file.file}
        isOpen={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
      />
    </>
  );
};

export default FileCard;
