import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesColumn,
  GraduationCap,
  ChevronRight,
  Calculator,
  ArrowRight,
  BookOpen,
  Target,
} from "lucide-react";
import "@fontsource-variable/geist";
import "./style.css";
import { load, calculate } from "./api.js";

function CalculatorPanel({ subject, values, save }) {
  const [goal, setGoal] = useState(false);
  const [target, setTarget] = useState("6");
  const [result, setResult] = useState({});
  const slots = [...subject.exams, ...subject.assignments];
  const filled = slots.filter((g) => values[g.name]).length;
  async function submit(event) {
    event.preventDefault();
    setResult({ busy: true });
    try {
      setResult(await calculate(subject, values, goal ? target : null));
    } catch (error) {
      setResult({ error: error.message });
    }
  }
  function group(title, grades, weight) {
    if (!grades.length) return null;
    return (
      <section>
        <h3>
          {title}{" "}
          <small>
            {Math.round(weight > 1 ? weight : weight * 100)}% da média
          </small>
        </h3>
        <div className="fields">
          {grades.map((g) => (
            <label key={g.name}>
              {g.name}
              <input
                type="number"
                min="0"
                max="10"
                step="any"
                inputMode="decimal"
                placeholder="—"
                value={values[g.name] ?? ""}
                onChange={(e) => save({ ...values, [g.name]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </section>
    );
  }
  return (
    <form onSubmit={submit} onChange={() => setResult({})}>
      <small>{subject.code}</small>
      <h2>{subject.name}</h2>
      <fieldset disabled={result.busy}>
        <div className="tabs">
          {[false, true].map((mode) => (
            <button
              type="button"
              key={String(mode)}
              aria-pressed={mode === goal}
              onClick={() => {
                setGoal(mode);
                setResult({});
              }}
            >
              {mode ? <Target /> : <Calculator />}
              {mode ? "Quanto preciso?" : "Minha média"}
            </button>
          ))}
        </div>
        {group(
          "Provas",
          subject.exams,
          subject.examWeight ?? subject.exam_weight,
        )}
        {group(
          "Trabalhos",
          subject.assignments,
          subject.assignmentWeight ?? subject.assignment_weight,
        )}
        {goal && (
          <label>
            Média desejada
            <input
              required
              type="number"
              step="any"
              min="0"
              max="10"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
        )}
        <p>
          {!slots.length
            ? "Sem avaliações cadastradas."
            : goal
              ? "Deixe em branco as notas que deseja descobrir."
              : "Notas de 0 a 10. Campos vazios contam como zero."}
        </p>
        <button
          className="primary"
          disabled={goal ? filled === slots.length : !filled}
        >
          {result.busy
            ? "Calculando…"
            : goal
              ? "Calcular notas"
              : "Calcular média"}
          <ArrowRight />
        </button>
      </fieldset>
      <div role="status">
        {result.error}
        {result.media != null && (
          <strong>Média final · {result.media.toLocaleString("pt-BR")}</strong>
        )}
        {result.suggestions && (
          <>
            <b>Notas sugeridas</b>
            {result.suggestions.map(([name, n]) => (
              <div key={name}>
                {name} · {n.toLocaleString("pt-BR")}
              </div>
            ))}
          </>
        )}
      </div>
    </form>
  );
}

function Dashboard({ names, list }) {
  const [course, setCourse] = useState(Object.keys(names)[0]);
  const [year, setYear] = useState("");
  const [code, setCode] = useState("");
  const [grades, setGrades] = useState({});
  const years = [
    ...new Set(list.map((s) => s.courses?.[course]).filter(Boolean)),
  ].sort();
  const current = Number(year || years[0]);
  const subjects = list
    .filter((s) => s.courses?.[course] === current)
    .sort((a, b) => a.name.localeCompare(b.name, "pt"));
  const selected = subjects.find((s) => s.code === code) ?? subjects[0];
  return (
    <>
      <h1>Calculadora de notas</h1>
      <p>Selecione seu curso e ano para consultar as matérias.</p>
      <div className="filters">
        <label>
          Curso
          <select
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              setYear("");
              setCode("");
            }}
          >
            {Object.entries(names).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ano
          <select
            value={current}
            onChange={(e) => {
              setYear(e.target.value);
              setCode("");
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}º ano
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="workspace">
        <aside>
          <h3>
            <BookOpen />
            Matérias <small>{subjects.length}</small>
          </h3>
          {subjects.map((s) => (
            <button
              key={s.code}
              aria-pressed={selected === s}
              onClick={() => setCode(s.code)}
            >
              <span>
                {s.name}
                <small>{s.code}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
          <select
            aria-label="Matéria"
            value={selected?.code}
            onChange={(e) => setCode(e.target.value)}
          >
            {subjects.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name} · {s.code}
              </option>
            ))}
          </select>
        </aside>
        {selected ? (
          <CalculatorPanel
            key={selected.code}
            subject={selected}
            values={grades[selected.code] ?? {}}
            save={(v) => setGrades({ ...grades, [selected.code]: v })}
          />
        ) : (
          <p>Sem matérias para este curso.</p>
        )}
      </div>
    </>
  );
}

function App() {
  const [data, setData] = useState();
  useEffect(() => {
    load()
      .then(setData)
      .catch(() => setData(null));
  }, []);
  return (
    <>
      <header>
        <nav>
          <i>
            <ChartNoAxesColumn />
          </i>
          DevMédias
          <span>
            <GraduationCap /> Instituto Mauá de Tecnologia
          </span>
        </nav>
      </header>
      <main>
        {data ? (
          <Dashboard {...data} />
        ) : data === null ? (
          <p>
            Falha ao carregar catálogo.{" "}
            <button onClick={() => location.reload()}>Tentar novamente</button>
          </p>
        ) : (
          "Carregando matérias…"
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
