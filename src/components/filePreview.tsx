import { useEffect, useState } from "react";
import Image from "next/image";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Button } from "./ui/button";
import type { MediaFile } from "@/lib/types";
import { getFormatKind, getMediaKind } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface MediaViewProps {
  kind: "image" | "video" | "audio";
  url: string;
  name: string;
}

/** Shows one image, video or audio file. Give it a key, so its state resets with the URL. */
const MediaView = ({ kind, url, name }: MediaViewProps) => {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const handleReady = () => setStatus("ready");
  const handleError = () => setStatus("failed");

  if (status === "failed") {
    return (
      <p className="text-center text-muted-foreground p-4">
        Your browser can&apos;t preview this file. You can still convert and download it.
      </p>
    );
  }

  return (
    <div className="relative">
      {kind === "image" && (
        <div className="relative h-[70vh]">
          <Image
            src={url}
            alt={name}
            fill
            className="object-contain rounded-lg"
            onLoad={handleReady}
            onError={handleError}
          />
        </div>
      )}
      {kind === "video" && (
        <video
          src={url}
          controls
          className="w-full max-h-[70vh]"
          onLoadedMetadata={handleReady}
          onError={handleError}
        />
      )}
      {kind === "audio" && (
        <audio
          src={url}
          controls
          className="w-full"
          onLoadedMetadata={handleReady}
          onError={handleError}
        />
      )}
      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/50">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      )}
    </div>
  );
};

/** The dialog's content. Mounted only while the dialog is open. */
const Preview = ({ file: { file, to, url, output } }: { file: MediaFile }) => {
  const [originalUrl, setOriginalUrl] = useState("");
  const [showConverted, setShowConverted] = useState(Boolean(url));

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setOriginalUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="space-y-4">
      {url && (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={showConverted ? "secondary" : "ghost"}
            aria-pressed={showConverted}
            onClick={() => setShowConverted(true)}
          >
            Converted
          </Button>
          <Button
            size="sm"
            variant={showConverted ? "ghost" : "secondary"}
            aria-pressed={!showConverted}
            onClick={() => setShowConverted(false)}
          >
            Original
          </Button>
        </div>
      )}
      {showConverted && url ? (
        <MediaView key={url} kind={getFormatKind(to)} url={url} name={output ?? file.name} />
      ) : (
        originalUrl && (
          <MediaView key={originalUrl} kind={getMediaKind(file.type)} url={originalUrl} name={file.name} />
        )
      )}
    </div>
  );
};

interface FilePreviewDialogProps {
  file: MediaFile;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export const FilePreviewDialog = ({ file, isOpen, onOpenChange }: FilePreviewDialogProps) => (
  <Dialog open={isOpen} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-4xl" aria-describedby={undefined}>
      <DialogHeader className="min-w-0 pr-6">
        <DialogTitle className="break-words leading-tight min-w-0">{file.file.name}</DialogTitle>
      </DialogHeader>
      <Preview file={file} />
    </DialogContent>
  </Dialog>
);
