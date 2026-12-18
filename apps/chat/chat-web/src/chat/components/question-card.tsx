import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import type { QueryStreamEvent } from "@/chat/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

type Question = Extract<QueryStreamEvent, { type: "question" }>;

export function QuestionCard({
  question,
  submitting,
  error,
  onSubmit,
}: {
  question: Question;
  submitting: boolean;
  error: string | null;
  onSubmit: (answer: string | string[]) => void;
}) {
  const options = question.options ?? [];
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState("");

  function toggle(label: string) {
    if (question.multiple) {
      setSelected((current) =>
        current.includes(label)
          ? current.filter((value) => value !== label)
          : [...current, label],
      );
      return;
    }
    setSelected([label]);
  }

  const customValue = question.allowCustom ? custom.trim() : "";
  const answerValues = question.multiple
    ? [...selected, ...(customValue !== "" ? [customValue] : [])]
    : [customValue !== "" ? customValue : (selected[0] ?? "")].filter(
        (value) => value !== "",
      );
  const canSubmit = answerValues.length > 0 && !submitting;

  return (
    <Card className="gap-3 border-primary/30 bg-primary/5 py-3">
      <CardContent className="flex flex-col gap-3 px-3">
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            onSubmit(
              question.multiple ? answerValues : (answerValues[0] ?? ""),
            );
          }}
        >
          <div className="space-y-1">
            <p className="m-0 font-medium text-primary text-xs uppercase tracking-wide">
              {question.header ?? "Question"}
            </p>
            <p className="m-0 font-medium text-base text-foreground">
              {question.question}
            </p>
          </div>

          {options.length > 0 ? (
            question.multiple ? (
              <div className="flex flex-col gap-2">
                {options.map((option) => {
                  const checked = selected.includes(option.label);
                  return (
                    <Label
                      key={option.label}
                      htmlFor={`q-${question.questionId}-${option.label}`}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5 font-normal transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted/30 has-data-[state=checked]:border-primary/50 has-data-[state=checked]:bg-primary/5 motion-reduce:transition-none"
                    >
                      <Checkbox
                        id={`q-${question.questionId}-${option.label}`}
                        checked={checked}
                        disabled={submitting}
                        onCheckedChange={() => toggle(option.label)}
                      />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-foreground text-sm">
                          {option.label}
                        </span>
                        {option.description ? (
                          <span className="text-muted-foreground text-xs">
                            {option.description}
                          </span>
                        ) : null}
                      </span>
                    </Label>
                  );
                })}
              </div>
            ) : (
              <RadioGroup
                value={selected[0] ?? ""}
                disabled={submitting}
                onValueChange={(value) => toggle(value)}
                className="gap-2"
              >
                {options.map((option) => (
                  <Label
                    key={option.label}
                    htmlFor={`q-${question.questionId}-${option.label}`}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5 font-normal transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted/30 has-data-[state=checked]:border-primary/50 has-data-[state=checked]:bg-primary/5 motion-reduce:transition-none"
                  >
                    <RadioGroupItem
                      id={`q-${question.questionId}-${option.label}`}
                      value={option.label}
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-foreground text-sm">
                        {option.label}
                      </span>
                      {option.description ? (
                        <span className="text-muted-foreground text-xs">
                          {option.description}
                        </span>
                      ) : null}
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            )
          ) : null}

          {question.allowCustom ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`q-${question.questionId}-custom`}>
                {options.length > 0 ? "Or type an answer" : "Your answer"}
              </Label>
              <Input
                id={`q-${question.questionId}-custom`}
                value={custom}
                disabled={submitting}
                onChange={(event) => setCustom(event.target.value)}
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="m-0 text-destructive text-sm">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="self-start" disabled={!canSubmit}>
            {submitting ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 motion-safe:animate-spin"
              />
            ) : null}
            {submitting ? "Sending answer…" : "Send answer"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
