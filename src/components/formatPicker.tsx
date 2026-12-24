import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { FormatGroup } from "@/lib/types";

type Props = {
  target: string; // What is being converted, for screen readers: a file name or "all files"
  placeholder: string;
  value: string;
  groups: FormatGroup[];
  onChange: (format: string) => void;
};

/** Dropdown with output formats, grouped by kind */
const FormatPicker = ({ target, placeholder, value, groups, onChange }: Props) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger
      className="w-full sm:w-[180px]"
      aria-label={value ? `Convert ${target} to ${value}` : `Choose a format for ${target}`}
    >
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent className="h-fit">
      {groups.map(({ label, formats }) => (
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

export default FormatPicker;
