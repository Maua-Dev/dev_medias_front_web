import { useEffect, useRef, useState, type FormEvent } from "react";
import { Calculator, Target } from "lucide-react";
import { calculate, type Calculation } from "./api.ts";
import { hasGrade, type Slot, type Subject } from "./grades.ts";
import { emptySubjectData, useDashboard } from "./state.tsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

let calculationSequence = 0;
const formatMean = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export { formatMean };

export function CalculatorPanel({ subject }: { subject: Subject }) {
  const { state, dispatch } = useDashboard();
  const subjectData = state.data.subjects[subject.code] ?? emptySubjectData;
  const { grades, revision } = subjectData;
  const [mode, setMode] = useState("mean");
  const [target, setTarget] = useState("6");
  const [result, setResult] = useState<Calculation>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result || error)
      statusRef.current?.scrollIntoView({ block: "nearest" });
  }, [result, error]);
  const goal = mode === "goal";
  const slots = [...subject.exams, ...subject.assignments];
  const filled = slots.filter((g) => hasGrade(grades, g.name)).length;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(undefined);
    const request = ++calculationSequence;
    try {
      const answer = await calculate(subject, grades, goal ? target : null);
      if ("media" in answer) {
        dispatch({
          type: "mean",
          code: subject.code,
          value: answer.media,
          revision,
          epoch: state.epoch,
          request,
        });
      }
      setResult(answer);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Falha ao calcular notas.",
      );
    } finally {
      setBusy(false);
    }
  }
  function group(title: string, slots: Slot[], weight: number) {
    if (!slots.length) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-semibold">{title}</h3>
          <span className="text-sm text-muted-foreground">
            {Math.round(weight * 100)}% da média
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {slots.map((slot) => (
            <label
              key={slot.name}
              htmlFor={`grade-${slot.name}`}
              className="grid gap-1.5 text-sm font-medium"
            >
              {slot.name}
              <Input
                className="h-11 text-base"
                id={`grade-${slot.name}`}
                type="number"
                min="0"
                max="10"
                step="any"
                inputMode="decimal"
                placeholder="—"
                value={grades[slot.name] ?? ""}
                onChange={(event) => {
                  dispatch({
                    type: "grade",
                    code: subject.code,
                    name: slot.name,
                    value: event.target.value,
                  });
                  setResult(undefined);
                  setError("");
                }}
              />
            </label>
          ))}
        </div>
      </section>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <Tabs
          value={mode}
          onValueChange={(value) => {
            setMode(value);
            setResult(undefined);
            setError("");
          }}
        >
          <TabsList className="grid w-full grid-cols-2 group-data-[orientation=horizontal]/tabs:h-[52px]">
            <TabsTrigger
              value="mean"
              className="px-1 text-xs sm:px-2 sm:text-sm"
            >
              <Calculator className="max-[400px]:hidden" /> Minha média
            </TabsTrigger>
            <TabsTrigger
              value="goal"
              className="px-1 text-xs sm:px-2 sm:text-sm"
            >
              <Target className="max-[400px]:hidden" /> Quanto preciso?
            </TabsTrigger>
          </TabsList>
          <TabsContent value={mode} className="space-y-5 pt-3">
            {group("Provas", subject.exams, subject.examWeight)}
            {group("Trabalhos", subject.assignments, subject.assignmentWeight)}
            {goal && (
              <label
                htmlFor="target"
                className="grid gap-1.5 text-sm font-medium"
              >
                Média desejada
                <Input
                  className="h-11 text-base"
                  id="target"
                  required
                  type="number"
                  step="any"
                  min="0"
                  max="10"
                  value={target}
                  onChange={(event) => {
                    setTarget(event.target.value);
                    setResult(undefined);
                    setError("");
                  }}
                />
              </label>
            )}
            <p className="text-sm text-muted-foreground">
              {!slots.length
                ? "Sem avaliações cadastradas."
                : goal
                  ? "Deixe em branco as notas que deseja descobrir."
                  : "Notas de 0 a 10. Campos vazios contam como zero."}
            </p>
            <Button
              className="h-11 w-full"
              disabled={busy || (goal ? filled === slots.length : !filled)}
            >
              {busy
                ? "Calculando…"
                : goal
                  ? "Calcular notas"
                  : "Calcular média"}
            </Button>
          </TabsContent>
        </Tabs>
      </fieldset>
      <div ref={statusRef} role="status" aria-live="polite">
        {error && (
          <p className="rounded-md border border-destructive p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {result && "media" in result && (
          <div className="result-panel result-mean">
            <span className="text-sm font-medium">Média final</span>
            <strong className="mean-number">{formatMean(result.media)}</strong>
          </div>
        )}
        {result && "suggestions" in result && (
          <div className="result-panel">
            <strong className="text-sm">Notas sugeridas</strong>
            {result.suggestions.map(([name, value]) => (
              <p
                key={name}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span>{name}</span>
                <strong className="mean-number">{formatMean(value)}</strong>
              </p>
            ))}
          </div>
        )}
      </div>
    </form>
  );
}
