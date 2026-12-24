import ReactDropzone, { type FileRejection } from "react-dropzone";
import { Button } from "./ui/button";
import { cn, getBytesToSize } from "@/lib/utils";
import { accepted_files, MAX_FILE_SIZE } from "@/lib/constants";

type Props = {
  compact: boolean; // Small version, shown above a list of files
  onDrop: (accepted: File[], rejected: FileRejection[]) => void;
};

/** Area to drop files on, or click to browse for them */
const UploadArea = ({ compact, onDrop }: Props) => (
  <ReactDropzone onDrop={onDrop} accept={accepted_files} maxSize={MAX_FILE_SIZE}>
    {({ getRootProps, getInputProps, isDragActive }) => (
      <div
        {...getRootProps()}
        className={cn(
          "flex items-center justify-center border-2 border-dashed shadow-sm cursor-pointer bg-background border-secondary",
          compact
            ? "w-[80%] rounded-xl p-4"
            : "h-72 lg:h-80 xl:h-96 w-4/5 md:w-3/5 rounded-3xl"
        )}
      >
        <input {...getInputProps()} aria-label="Choose files to convert" />
        {isDragActive ? (
          <p className="text-lg font-bold">Yes, go on, drop them here.</p>
        ) : compact ? (
          <Button variant="outline">Add Files</Button>
        ) : (
          <div className="space-y-4 text-foreground flex flex-col justify-center items-center">
            <p className="text-lg font-bold">Drag & Drop your files here</p>
            <p className="text-base">or</p>
            <Button variant="default" size="lg">
              Browse Files
            </Button>
            <p className="text-sm text-muted-foreground">
              Maximum file size: {getBytesToSize(MAX_FILE_SIZE)}
            </p>
          </div>
        )}
      </div>
    )}
  </ReactDropzone>
);

export default UploadArea;
