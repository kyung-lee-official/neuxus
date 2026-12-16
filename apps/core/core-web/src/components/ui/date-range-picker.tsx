import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function DateRangePicker({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: DateRange | undefined;
  onChange: (range: DateRange | undefined) => void;
}) {
  const from = value?.from;
  const to = value?.to;
  const label =
    from && to
      ? `${format(from, "LLL dd, y")} - ${format(to, "LLL dd, y")}`
      : from
        ? format(from, "LLL dd, y")
        : null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          data-empty={!from}
          className="w-full justify-start text-left font-normal data-[empty=true]:text-muted-foreground"
        >
          <CalendarIcon />
          {label ?? <span>Pick a date range</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-dvh w-auto overflow-auto p-0"
        align="start"
      >
        <Calendar
          mode="range"
          selected={value}
          onSelect={onChange}
          numberOfMonths={2}
        />
      </PopoverContent>
    </Popover>
  );
}
