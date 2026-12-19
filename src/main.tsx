import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import "@fontsource-variable/geist";
import "./style.css";
import { load } from "./api.ts";
import type { Catalog, Subject } from "./grades.ts";
import {
  defaultSelection,
  initialData,
  StateProvider,
  useDashboard,
  yearsFor,
} from "./state.tsx";
import { CalculatorPanel, formatMean } from "./calculator.tsx";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const sortSubjects = (a: Subject, b: Subject) =>
  a.name.localeCompare(b.name, "pt");
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function Header({ catalog }: { catalog?: Catalog }) {
  return (
    <header className="border-b bg-card">
      <div className="shell header-inner">
        <span className="brand">
          <span className="brand-icon">
            <ChartNoAxesColumn size={23} strokeWidth={2.5} />
          </span>
          DevMédias
        </span>
        <div className="institution">
          <span>Instituto Mauá de Tecnologia</span>
          {catalog && <ResetButton catalog={catalog} />}
        </div>
      </div>
    </header>
  );
}
function ResetButton({ catalog }: { catalog: Catalog }) {
  const { dispatch } = useDashboard();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Redefinir dados"
          title="Redefinir dados"
        >
          <RotateCcw />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Redefinir dados?</AlertDialogTitle>
          <AlertDialogDescription>
            Suas notas, médias, matérias selecionadas, curso e ano serão
            apagados deste navegador.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              dispatch({ type: "reset", data: initialData(catalog) })
            }
          >
            Redefinir
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AddSubjects({ catalog }: { catalog: Catalog }) {
  const { state, dispatch } = useDashboard();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const available = catalog.list
    .filter((s) => !state.data.selected.includes(s.code))
    .sort(sortSubjects);
  const filtered = available.filter((s) =>
    normalize(`${s.name} ${s.code}`).includes(normalize(query.trim())),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setQuery("");
        setPending([]);
      }}
    >
      <DialogTrigger asChild>
        <Button className="h-11">
          <Plus /> Adicionar matérias
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>Adicionar matérias</DialogTitle>
          <DialogDescription>
            Selecione matérias de qualquer curso ou ano.
          </DialogDescription>
        </DialogHeader>
        <div className="relative block">
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
          <Input
            className="h-11 pl-9 text-base"
            aria-label="Buscar matérias"
            placeholder="Nome ou código"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-y">
          {filtered.length ? (
            filtered.map((s) => (
              <label
                key={s.code}
                htmlFor={`add-${s.code}`}
                className="flex min-h-14 cursor-pointer items-center gap-3 border-b px-2 py-2 last:border-b-0 hover:bg-muted"
              >
                <Checkbox
                  id={`add-${s.code}`}
                  checked={pending.includes(s.code)}
                  onCheckedChange={(checked) =>
                    setPending((previous) =>
                      checked
                        ? [...previous, s.code]
                        : previous.filter((code) => code !== s.code),
                    )
                  }
                />
                <span className="grid gap-0.5 text-sm">
                  <span className="text-xs text-muted-foreground">
                    {s.code}
                  </span>
                  {s.name}
                </span>
              </label>
            ))
          ) : (
            <p className="p-4 text-sm text-muted-foreground">
              Nenhuma matéria disponível para esta busca.
            </p>
          )}
        </div>
        <Button
          className="h-11 shrink-0"
          disabled={!pending.length}
          onClick={() => {
            dispatch({ type: "add", codes: pending });
            setOpen(false);
          }}
        >
          Adicionar {pending.length}{" "}
          {pending.length === 1 ? "matéria" : "matérias"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
function SubjectCard({
  subject,
  open,
}: {
  subject: Subject;
  open: (button: HTMLButtonElement) => void;
}) {
  const { state, dispatch } = useDashboard();
  const data = state.data.subjects[subject.code];
  const mean = data?.mean;
  const stale = mean && mean.revision !== data.revision;
  return (
    <Card className="subject-card relative gap-0 p-0">
      <button
        type="button"
        className="subject-link"
        onClick={(event) => open(event.currentTarget)}
      >
        <span className="subject-heading">
          <span className="text-xs text-muted-foreground">{subject.code}</span>
          <span className="subject-name">{subject.name}</span>
        </span>
        <span className="card-result">
          <span className="text-xs text-muted-foreground">Última média</span>
          <span className="mean-number">
            {mean ? formatMean(mean.value) : "—"}
          </span>
          {stale && (
            <span className="stale whitespace-nowrap">Desatualizada</span>
          )}
        </span>
        <ChevronRight className="card-arrow size-4 text-muted-foreground" />
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="remove-subject size-11 text-muted-foreground hover:text-destructive"
        aria-label={`Remover ${subject.code}`}
        onClick={() => dispatch({ type: "remove", code: subject.code })}
      >
        <Trash2 />
      </Button>
    </Card>
  );
}
function Dashboard({ catalog }: { catalog: Catalog }) {
  const { state, dispatch } = useDashboard();
  const { course, year, selected } = state.data;
  const [opened, setOpened] = useState<string>();
  const lastOpened = useRef<HTMLButtonElement>(null);
  const active = catalog.list.find((s) => s.code === opened);
  const subjects = catalog.list
    .filter((s) => selected.includes(s.code))
    .sort(sortSubjects);
  function changeContext(course: string, year: number) {
    setOpened(undefined);
    dispatch({
      type: "context",
      course,
      year,
      selected: defaultSelection(catalog, course, year),
    });
  }
  return (
    <>
      <Header catalog={catalog} />
      <main className="shell main-content">
        <div className="intro">
          <h1>Calculadora de notas</h1>
          <p className="text-muted-foreground">
            Acompanhe suas matérias e calcule suas médias.
          </p>
        </div>
        <div className="filters">
          <label htmlFor="course">
            Curso
            <NativeSelect
              id="course"
              value={course}
              onChange={(event) =>
                changeContext(
                  event.target.value,
                  yearsFor(catalog, event.target.value)[0] ?? 0,
                )
              }
            >
              {Object.entries(catalog.names).map(([id, name]) => (
                <NativeSelectOption key={id} value={id}>
                  {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label htmlFor="year">
            Ano
            <NativeSelect
              id="year"
              value={year}
              onChange={(event) =>
                changeContext(course, Number(event.target.value))
              }
            >
              {yearsFor(catalog, course).map((y) => (
                <NativeSelectOption key={y} value={y}>
                  {y}º ano
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
        <section className="subjects-section">
          <div className="section-heading">
            <div>
              <h2>
                Minhas matérias <span className="count">{subjects.length}</span>
              </h2>
              <p className="text-sm text-muted-foreground">
                Selecione uma matéria para calcular.
              </p>
            </div>
            <AddSubjects catalog={catalog} />
          </div>
          {subjects.length ? (
            <div className="subject-grid">
              {subjects.map((subject) => (
                <SubjectCard
                  key={subject.code}
                  subject={subject}
                  open={(button) => {
                    lastOpened.current = button;
                    setOpened(subject.code);
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="empty">
              <BookOpen size={28} />
              <h3>Nenhuma matéria selecionada</h3>
              <p>Adicione matérias para acompanhar suas médias.</p>
            </div>
          )}
        </section>
      </main>
      <Dialog
        open={!!active}
        onOpenChange={(value) => {
          if (!value) setOpened(undefined);
        }}
      >
        {active && (
          <DialogContent
            className="max-h-[90dvh] overflow-y-auto"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              lastOpened.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogDescription>{active.code}</DialogDescription>
              <DialogTitle>{active.name}</DialogTitle>
            </DialogHeader>
            <CalculatorPanel key={active.code} subject={active} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function App() {
  const [data, setData] = useState<Catalog | null>();
  useEffect(() => {
    load()
      .then(setData)
      .catch(() => setData(null));
  }, []);
  if (data)
    return (
      <StateProvider catalog={data}>
        <DashboardWithEpoch catalog={data} />
      </StateProvider>
    );
  return (
    <>
      <Header />
      <main className="shell main-content">
        <h1>Calculadora de notas</h1>
        {data === null ? (
          <div role="alert" className="space-y-4 py-6">
            <p>Falha ao carregar catálogo.</p>
            <Button onClick={() => location.reload()}>Tentar novamente</Button>
          </div>
        ) : (
          <div role="status" className="space-y-4 py-6">
            <p>Carregando matérias…</p>
            <div className="subject-grid">
              {[1, 2, 3].map((n) => (
                <div className="skeleton" key={n} />
              ))}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
function DashboardWithEpoch({ catalog }: { catalog: Catalog }) {
  const { state } = useDashboard();
  return <Dashboard key={state.epoch} catalog={catalog} />;
}
const root = document.getElementById("root");
if (!root) throw Error("Elemento raiz ausente.");
createRoot(root).render(<App />);
