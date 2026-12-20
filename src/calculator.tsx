import { useEffect, useRef, useState, type FormEvent } from "react";
import { Calculator, LoaderCircle, Target } from "lucide-react";
import { calculate, type Calculation } from "./api.ts";
import { hasGrade, type Slot, type Subject } from "./grades.ts";
import { emptySubjectData, useDashboard } from "./state.tsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const formatMean = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export { formatMean };

export function MeanSpinner() {
  return (
    <span className="inline-flex items-center text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      <span className="sr-only">Calculando média…</span>
    </span>
  );
}

export function CalculatorPanel({ subject }: { subject: Subject }) {
  const { state, updateGrade, updateGrades, calculateMean } = useDashboard();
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
  const mean = "mean" in subjectData ? subjectData.mean : undefined;
  const currentMean = mean?.revision === revision ? mean.value : undefined;
  const pending = state.pendingMeans[subject.code];
  const displayedMean = pending ? mean?.value : currentMean;
  const displayedError =
    error || (!goal && !busy ? state.meanErrors[subject.code] : undefined);
  const slots = [...subject.exams, ...subject.assignments];
  const filled = slots.filter((g) => hasGrade(grades, g.name)).length;
  const suggestions =
    result && "suggestions" in result ? new Map(result.suggestions) : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const answer = goal
        ? await calculate(subject, grades, target)
        : await calculateMean(subject);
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
          {slots.map((slot) => {
            const suggestion = suggestions?.get(slot.name);
            const preview =
              suggestion === undefined ? undefined : formatMean(suggestion);
            return (
              <label
                key={slot.name}
                htmlFor={`grade-${slot.name}`}
                className="grid gap-1.5 text-sm font-medium"
              >
                {slot.name}
                <Input
                  className={`h-11 border-border bg-card text-base ${preview === undefined ? "" : "border-dashed border-muted-foreground bg-accent/40 placeholder:italic"}`}
                  id={`grade-${slot.name}`}
                  type="number"
                  min="0"
                  max="10"
                  step="any"
                  inputMode="decimal"
                  placeholder={preview ?? "—"}
                  aria-description={
                    preview === undefined
                      ? undefined
                      : `Nota sugerida: ${preview}`
                  }
                  value={grades[slot.name] ?? ""}
                  onChange={(event) => {
                    updateGrade(subject, slot.name, event.target.value);
                    setResult(undefined);
                    setError("");
                  }}
                />
              </label>
            );
          })}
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
          <TabsList className="grid w-full grid-cols-2 border border-border bg-background group-data-[orientation=horizontal]/tabs:h-[52px]">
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
                  className="h-11 border-border bg-card text-base"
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
                  ? suggestions
                    ? "Campos tracejados mostram as notas sugeridas."
                    : "Deixe em branco as notas que deseja descobrir."
                  : "Notas de 0 a 10. Campos vazios contam como zero. A média é atualizada automaticamente."}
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
        {displayedError && (
          <p className="rounded-md border border-destructive p-3 text-sm text-destructive">
            {displayedError}
          </p>
        )}
        {!goal && !displayedError && (pending || currentMean !== undefined) && (
          <div className="result-panel result-mean">
            <span className="text-sm font-medium">Média final</span>
            <span className="flex items-center gap-2">
              {displayedMean !== undefined && (
                <strong className="mean-number">
                  {formatMean(displayedMean)}
                </strong>
              )}
              {pending && <MeanSpinner />}
            </span>
          </div>
        )}
        {result && "suggestions" in result && (
          <div className="result-panel">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <strong className="text-sm">Notas sugeridas</strong>
              <span className="text-xs text-muted-foreground">
                {result.suggestions.length}{" "}
                {result.suggestions.length === 1 ? "avaliação" : "avaliações"}
              </span>
            </div>
            <Button
              type="button"
              className="h-11 w-full"
              onClick={() => {
                updateGrades(
                  subject,
                  Object.fromEntries(
                    result.suggestions
                      .filter(([name]) => !hasGrade(grades, name))
                      .map(([name, value]) => [name, String(value)]),
                  ),
                );
                setMode("mean");
                setResult(undefined);
                setError("");
              }}
            >
              Preencher notas sugeridas
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}
