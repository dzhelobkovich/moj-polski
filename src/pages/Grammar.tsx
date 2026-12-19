import { useState } from "react";
import {
  ChevronLeft,
  FolderOpen,
  ChevronDown,
  Shuffle,
  ChevronRight,
  Ellipsis,
  RotateCcw,
  ChartNoAxesColumn,
  BookOpen,
  CheckCircle,
  XCircle,
  X,
  Plus,
  Trash2,
  Pencil,
  Upload,
} from "lucide-react";
import { correctField, importGrammar } from "../grammar";
import type { GrammarData, Topic, Exercise } from "../grammar";
import "../Grammar.css";
import RuleContent from "./RuleContent";
import { grammarCatalog, practiceTitle, hasPractice } from "../grammarCatalog";
import {
  createPractice,
  updatePractice,
  deletePractice,
  deleteCatalogTopics,
  topicDeleteSummary,
} from "../utils/grammarManagement";
import PracticeEditor from "./PracticeEditor";
import type { PracticeEditMode } from "./PracticeEditor";
type Item = { topic: Topic; exercise: Exercise };
type View =
  | "home"
  | "group"
  | "topic"
  | "setup"
  | "manage"
  | "errors"
  | "stats"
  | "rule"
  | "edit"
  | "practice-edit";
const key = (i: Item) => i.topic.id + "\0" + i.exercise.id;
export default function Grammar({
  data,
  onChange,
}: {
  data: GrammarData;
  onChange: (data: GrammarData, preserveBefore?: boolean) => Promise<boolean>;
}) {
  const [importing, setImporting] = useState(false);
  const [view, setView] = useState<View>("home");
  const [group, setGroup] = useState("");
  const [topicId, setTopicId] = useState("");
  const [catalogId, setCatalogId] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("theory");
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [session, setSession] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<Item[]>([]);
  const [active, setActive] = useState(0);
  const [limit, setLimit] = useState(20);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [hide, setHide] = useState(true);
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleText, setRuleText] = useState("");
  const [preview, setPreview] = useState<GrammarData | null>(null);
  const [ruleIndex, setRuleIndex] = useState(-1);
  const [rulePreview, setRulePreview] = useState(false);
  const [ruleMenu, setRuleMenu] = useState(false);
  const [actions, setActions] = useState<
    { scope: "topic" } | { scope: "practice"; id: string } | null
  >(null);
  const [editor, setEditor] = useState<{
    mode: PracticeEditMode;
    id?: string;
  } | null>(null);
  const [managing, setManaging] = useState(false);
  const chosenTopic = data.topics.find((t) => t.id === topicId);
  const all = data.topics
    .filter((t) => !t.archived)
    .flatMap((t) => t.exercises.map((exercise) => ({ topic: t, exercise })));
  const catalog = grammarCatalog(data.topics.filter((t) => !t.archived));
  const entry = catalog.find((t) => t.id === catalogId);
  const topic =
    entry?.sources.find((t) => t.id === topicId) ??
    entry?.sources[0] ??
    chosenTopic;
  const sources = entry?.sources ?? (topic ? [topic] : []);
  const sourceIds = sources.map((t) => t.id);
  const topicItems = all.filter((i) => sourceIds.includes(i.topic.id));
  const visibleCatalog = catalog.filter((t) =>
    [
      t.title,
      t.group,
      ...t.sources.flatMap((s) => [
        s.title,
        practiceTitle(s),
        ...s.rules.map((r) => r.title),
      ]),
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  function openTopic(t: (typeof catalog)[number]) {
    setMessage("");
    setActions(null);
    setCatalogId(t.id);
    setGroup(t.group);
    setTopicId(t.sources.find((s) => s.rules.length)?.id ?? t.sources[0].id);
    setTab(t.sources.some((s) => s.rules.length) ? "theory" : "practice");
    setView("topic");
  }
  const current = session[index];
  const latest = new Map(
    data.attempts.map((a) => [a.topicId + "\0" + a.exerciseId, a]),
  );
  const errors = all.filter((i) => latest.get(key(i))?.correct === false);
  const pool = (onlyErrors ? errors : all).filter((i) =>
    selected.includes(i.topic.id),
  );
  function start(items: Item[]) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const s = copy.slice(0, limit || copy.length);
    if (!s.length) return;
    setSession(s);
    setIndex(0);
    setAnswers(s[0].exercise.fields.map(() => ""));
    setActive(0);
    setChecked(false);
    setFinished(false);
    setScore(0);
    setMissed([]);
  }
  function check(skip = false) {
    if (checked || !current) return;
    const correct =
      !skip &&
      current.exercise.fields.every((f, i) =>
        correctField(f, answers[i] ?? ""),
      );
    const submitted = skip ? answers.map(() => "") : [...answers];
    setAnswers(submitted);
    onChange({
      ...data,
      attempts: [
        ...data.attempts,
        {
          topicId: current.topic.id,
          exerciseId: current.exercise.id,
          answers: submitted,
          correct,
          date: Date.now(),
          tags: current.exercise.tags,
        },
      ],
    });
    setChecked(true);
    if (correct) setScore((s) => s + 1);
    else setMissed((m) => [...m, current]);
  }
  function next() {
    if (index + 1 >= session.length) {
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setAnswers(session[index + 1].exercise.fields.map(() => ""));
    setActive(0);
    setChecked(false);
  }
  function setup(ids: string[], err = false) {
    setExpanded([]);
    setSelected(ids);
    setOnlyErrors(err);
    setView("setup");
  }
  function inspect(value: string) {
    setPreview(null);
    try {
      setPreview(importGrammar(value, data));
      setMessage("Формат проверен. Подтверди импорт.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Ошибка импорта");
    }
  }
  function back() {
    setView(view === "topic" ? "group" : "home");
    setMessage("");
    setPreview(null);
  }
  const stats = (t: Topic) => {
    const items = all.filter((i) => i.topic.id === t.id);
    return items.filter((i) => latest.get(key(i))?.correct).length;
  };
  const heading = (title: string) => (
    <div className="g-heading">
      <button className="icon-button" aria-label="Назад" onClick={back}>
        <ChevronLeft />
      </button>
      <h2>{title}</h2>
    </div>
  );
  const row = (title: string, sub: string, action: () => void) => (
    <button className="g-row" onClick={action}>
      <span>
        <strong>{title}</strong>
        <small>{sub}</small>
      </span>
      <ChevronRight size={19} />
    </button>
  );
  const errorList = (items: Item[]) =>
    items.length ? (
      items.map((i) => (
        <article className="tip-card" key={key(i)}>
          <strong>{i.exercise.question}</strong>
          <p className="grammar-bad">
            Твой ответ: {latest.get(key(i))?.answers.join(" / ") || "—"}
          </p>
          <p className="grammar-good">
            Правильно:{" "}
            {i.exercise.fields.map((f) => f.answers.join(" / ")).join("; ")}
          </p>
          <p>{i.exercise.explanation}</p>
        </article>
      ))
    ) : (
      <p className="g-empty">Нет ошибок к повторению.</p>
    );
  if (finished)
    return (
      <div className="page grammar-page">
        <section className="tip-card g-result">
          <CheckCircle size={42} />
          <h2>Тренировка завершена</h2>
          <strong className="g-score">
            {Math.round((score / session.length) * 100)}%
          </strong>
          <p>
            {score} правильно · {session.length - score} ошибок
          </p>
          {missed.length > 0 && (
            <button className="primary-button" onClick={() => start(missed)}>
              Повторить ошибки
            </button>
          )}
          <button
            className="secondary-button"
            onClick={() => {
              setFinished(false);
              setSession([]);
              setView("home");
            }}
          >
            К грамматике
          </button>
        </section>
      </div>
    );
  if (current) {
    const good = current.exercise.fields.every((f, i) =>
      correctField(f, answers[i] ?? ""),
    );
    return (
      <div className="page grammar-page g-training">
        <div className="g-heading">
          <button
            className="icon-button"
            aria-label="Закрыть"
            onClick={() => {
              if (
                confirm("Завершить тренировку? Проверенные ответы сохранены.")
              )
                setSession([]);
            }}
          >
            <X />
          </button>
          <span>
            {index + 1} из {session.length}
          </span>
          <span>
            {Math.round(((index + Number(checked)) / session.length) * 100)}%
          </span>
        </div>
        <div className="g-track">
          <div
            style={{
              width: `${((index + Number(checked)) / session.length) * 100}%`,
            }}
          />
        </div>
        <p className="g-kicker">
          {hide && !checked ? "ГРАММАТИЧЕСКАЯ ПРАКТИКА" : current.topic.title}
        </p>
        <section className="tip-card g-question">
          <p className="muted">
            {current.exercise.type === "correction"
              ? "Исправь ошибку"
              : current.exercise.type === "translation"
                ? "Переведи"
                : current.exercise.type === "choice"
                  ? "Выбери ответ"
                  : "Поставь в правильную форму"}
          </p>
          <h2>{current.exercise.question}</h2>
          {current.exercise.translation && (
            <p className="muted">{current.exercise.translation}</p>
          )}
        </section>
        <form
          className="g-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!checked && !answers.some((a) => !a.trim())) check();
          }}
        >
          {current.exercise.fields.map((f, i) => (
            <label key={i}>
              {f.hint && <span>{f.hint}</span>}
              {current.exercise.options ? (
                <select
                  className={
                    "field " +
                    (checked
                      ? correctField(f, answers[i])
                        ? "g-valid"
                        : "g-invalid"
                      : "")
                  }
                  disabled={checked}
                  value={answers[i]}
                  onChange={(e) =>
                    setAnswers((a) =>
                      a.map((v, j) => (j === i ? e.target.value : v)),
                    )
                  }
                >
                  <option value="">Выбери ответ</option>
                  {current.exercise.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input
                  className={
                    "field " +
                    (checked
                      ? correctField(f, answers[i])
                        ? "g-valid"
                        : "g-invalid"
                      : "")
                  }
                  placeholder="Введи ответ…"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={checked}
                  value={answers[i]}
                  onFocus={() => setActive(i)}
                  onChange={(e) =>
                    setAnswers((a) =>
                      a.map((v, j) => (j === i ? e.target.value : v)),
                    )
                  }
                />
              )}{" "}
            </label>
          ))}
          {!current.exercise.options && !checked && (
            <div className="g-keyboard">
              {Array.from("ąćęłńóśźż").map((l) => (
                <button
                  type="button"
                  key={l}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() =>
                    setAnswers((a) =>
                      a.map((v, i) => (i === active ? v + l : v)),
                    )
                  }
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {checked ? (
            <>
              <section
                className={"g-feedback " + (good ? "g-ok" : "g-no")}
                role="status"
              >
                <h3>
                  {good ? <CheckCircle size={21} /> : <XCircle size={21} />}{" "}
                  {good ? "Правильно!" : "Есть ошибки"}
                </h3>
                {current.exercise.fields.map((f, i) => (
                  <div className="g-feedback-item" key={i}>
                    {f.hint && (
                      <span className="g-feedback-hint">{f.hint}</span>
                    )}
                    {!correctField(f, answers[i]) && (
                      <p>Твой ответ: {answers[i] || "—"}</p>
                    )}
                    <span className="g-answer-label">Правильный ответ</span>
                    <strong className="grammar-good">
                      {f.answers.join(" / ")}
                    </strong>
                  </div>
                ))}
                {current.exercise.explanation && (
                  <p className="g-explanation">
                    {current.exercise.explanation}
                  </p>
                )}
              </section>
              <button type="button" className="primary-button" onClick={next}>
                Далее
              </button>
            </>
          ) : (
            <>
              <button
                className="primary-button"
                disabled={answers.some((a) => !a.trim())}
              >
                Проверить
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => check(true)}
              >
                Не знаю ответ
              </button>
            </>
          )}
        </form>
      </div>
    );
  }
  if (view === "setup")
    return (
      <div className="page grammar-page">
        {heading("Настройки практики")}
        <section className="tip-card">
          <h3>Темы</h3>
          <div className="practice-toolbar">
            <span>{pool.length} заданий доступно</span>
            <button
              className="text-button"
              onClick={() =>
                setSelected(
                  all.every((i) => selected.includes(i.topic.id))
                    ? []
                    : [...new Set(all.map((i) => i.topic.id))],
                )
              }
            >
              {all.every((i) => selected.includes(i.topic.id))
                ? "Снять все"
                : "Выбрать все"}
            </button>
          </div>
          {[...new Set(catalog.map((t) => t.group))].map((g) => {
            const entries = catalog.filter(
              (t) => t.group === g && t.sources.some((s) => s.exercises.length),
            );
            const ids = entries.flatMap((t) =>
              t.sources.filter((s) => s.exercises.length).map((s) => s.id),
            );
            if (!ids.length) return null;
            const count = ids.filter((id) => selected.includes(id)).length;
            const toggle = (list: string[]) =>
              setSelected((old) =>
                list.every((id) => old.includes(id))
                  ? old.filter((id) => !list.includes(id))
                  : [...new Set([...old, ...list])],
              );
            return (
              <div className="practice-group" key={g}>
                <div className="practice-group-head">
                  <input
                    type="checkbox"
                    aria-label={"Выбрать раздел " + g}
                    checked={count === ids.length}
                    ref={(el) => {
                      if (el)
                        el.indeterminate = count > 0 && count < ids.length;
                    }}
                    onChange={() => toggle(ids)}
                  />
                  <button
                    aria-expanded={expanded.includes(g)}
                    onClick={() =>
                      setExpanded((old) =>
                        old.includes(g)
                          ? old.filter((x) => x !== g)
                          : [...old, g],
                      )
                    }
                  >
                    <span>
                      {g}
                      <small>
                        Выбрано {count} из {ids.length} наборов
                      </small>
                    </span>
                    <ChevronDown size={18} />
                  </button>
                </div>
                {expanded.includes(g) &&
                  entries.map((t) => {
                    const sets = t.sources.filter((s) => s.exercises.length);
                    const keys = sets.map((s) => s.id);
                    return (
                      <div className="practice-topic" key={t.id}>
                        <label className="g-check">
                          <input
                            type="checkbox"
                            checked={keys.every((id) => selected.includes(id))}
                            ref={(el) => {
                              if (el)
                                el.indeterminate =
                                  keys.some((id) => selected.includes(id)) &&
                                  !keys.every((id) => selected.includes(id));
                            }}
                            onChange={() => toggle(keys)}
                          />
                          {t.title}
                        </label>
                        {(sets.length > 1 ||
                          sets.some((s) => s.practiceName)) && (
                          <div className="practice-subsets">
                            {sets.map((s) => (
                              <label className="g-check" key={s.id}>
                                <input
                                  type="checkbox"
                                  checked={selected.includes(s.id)}
                                  onChange={() => toggle([s.id])}
                                />
                                {practiceTitle(s)}{" "}
                                <small>· {s.exercises.length}</small>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            );
          })}
          <label>
            Количество заданий
            <select
              className="field"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            >
              {[10, 20, 50, 0].map((n) => (
                <option value={n} key={n}>
                  {n || "Все"}
                </option>
              ))}
            </select>
          </label>
          <label className="g-check">
            <input
              type="checkbox"
              checked={hide}
              onChange={(e) => setHide(e.target.checked)}
            />
            Скрывать название темы
          </label>
          <label className="g-check">
            <input
              type="checkbox"
              checked={onlyErrors}
              onChange={(e) => setOnlyErrors(e.target.checked)}
            />
            Только ошибки
          </label>
          <button
            className="primary-button"
            disabled={!pool.length}
            onClick={() => start(pool)}
          >
            Начать · {Math.min(pool.length, limit || pool.length)}
          </button>
        </section>
      </div>
    );
  if (view === "manage")
    return (
      <div className="page grammar-page">
        {heading("Материалы")}
        <section className="tip-card">
          <h3>Импорт материалов</h3>
          <p className="muted">
            Добавь правила и упражнения из JSON-файла. Существующий прогресс
            сохраняется.
          </p>
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f)
                try {
                  const value = await f.text();
                  setText(value);
                  inspect(value);
                } catch {
                  setMessage("Не удалось прочитать файл");
                }
            }}
          />
          <textarea
            className="field"
            rows={5}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPreview(null);
            }}
            placeholder="Или вставь JSON"
          />
          <button
            className="secondary-button"
            disabled={!text.trim()}
            onClick={() => inspect(text)}
          >
            Проверить файл
          </button>
          {message && <p role="status">{message}</p>}
          {preview && (
            <>
              <p>
                Новых тем: {preview.topics.length - data.topics.length}. Новых
                заданий:{" "}
                {preview.topics.reduce((n, t) => n + t.exercises.length, 0) -
                  all.length}
                .
              </p>
              <button
                className="primary-button"
                disabled={importing}
                onClick={async () => {
                  setImporting(true);
                  try {
                    const saved = await onChange(
                      importGrammar(text, data),
                      true,
                    );
                    setPreview(null);
                    setText("");
                    setMessage(
                      saved
                        ? "Импорт завершен"
                        : "Импорт пока только в памяти. Скачай локальную копию и нажми «Обновить».",
                    );
                  } catch (e) {
                    setMessage(String(e));
                  } finally {
                    setImporting(false);
                  }
                }}
              >
                Подтвердить импорт
              </button>
            </>
          )}
        </section>
      </div>
    );
  if (view === "errors")
    return (
      <div className="page grammar-page">
        {heading("Мои ошибки")}
        <button
          className="primary-button"
          disabled={!errors.length}
          onClick={() =>
            setup(
              data.topics.map((t) => t.id),
              true,
            )
          }
        >
          Повторить ошибки · {errors.length}
        </button>
        {errorList(errors)}
      </div>
    );
  if (view === "stats")
    return (
      <div className="page grammar-page">
        {heading("Прогресс грамматики")}
        <section className="tip-card">
          <h3>{data.attempts.length} ответов</h3>
          <p>
            Точность:{" "}
            {data.attempts.length
              ? Math.round(
                  (data.attempts.filter((a) => a.correct).length /
                    data.attempts.length) *
                    100,
                )
              : 0}
            %
          </p>
        </section>
        {data.topics.map((t) => (
          <section className="tip-card" key={t.id}>
            <strong>{practiceTitle(t)}</strong>
            <p>
              {stats(t)} из {t.exercises.length} — последний ответ верный
            </p>
            <div className="g-track">
              <div
                style={{
                  width: `${t.exercises.length ? (stats(t) / t.exercises.length) * 100 : 0}%`,
                }}
              />
            </div>
          </section>
        ))}
      </div>
    );
  function editRule(i: number) {
    setRuleIndex(i);
    setRuleTitle(topic?.rules[i]?.title ?? "");
    setRuleText(topic?.rules[i]?.content ?? "");
    setRulePreview(false);
    setRuleMenu(false);
    setView("edit");
  }
  function saveRule() {
    if (!topic || !ruleTitle.trim() || !ruleText.trim()) return;
    const rules = [...topic.rules];
    const rule = {
      ...rules[ruleIndex],
      title: ruleTitle.trim(),
      content: ruleText,
    };
    const i = ruleIndex < 0 ? rules.length : ruleIndex;
    rules[i] = rule;
    onChange({
      ...data,
      topics: data.topics.map((t) => (t.id === topic.id ? { ...t, rules } : t)),
    });
    setRuleIndex(i);
    setView("rule");
  }
  if (view === "edit" && topic)
    return (
      <div className="page grammar-page">
        <div className="g-heading">
          <button
            className="icon-button"
            aria-label="Назад"
            onClick={() => {
              if (confirm("Выйти без сохранения?"))
                setView(ruleIndex < 0 ? "topic" : "rule");
            }}
          >
            <ChevronLeft />
          </button>
          <h2>{ruleIndex < 0 ? "Новое правило" : "Редактирование"}</h2>
        </div>
        <section className="tip-card">
          <label>
            Название
            <input
              className="field"
              value={ruleTitle}
              onChange={(e) => setRuleTitle(e.target.value)}
            />
          </label>
          <div className="g-tabs rule-tabs">
            <button
              className={!rulePreview ? "active" : ""}
              onClick={() => setRulePreview(false)}
            >
              Редактор
            </button>
            <button
              className={rulePreview ? "active" : ""}
              onClick={() => setRulePreview(true)}
            >
              Предпросмотр
            </button>
          </div>
          {rulePreview ? (
            <RuleContent content={ruleText} />
          ) : (
            <>
              <div className="rule-tools">
                {[
                  ["H", "## Заголовок"],
                  ["B", "**Текст**"],
                  ["I", "*Текст*"],
                  ["•", "- Пункт"],
                  ["▦", "| Род | Окончание |\n|---|---|\n| Женский | -ą |"],
                ].map(([label, value]) => (
                  <button
                    key={label}
                    className="secondary-button"
                    onClick={() => setRuleText((t) => t + "\n\n" + value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <textarea
                className="field rule-editor"
                rows={12}
                value={ruleText}
                onChange={(e) => setRuleText(e.target.value)}
                placeholder="Правило и примеры"
              />
            </>
          )}
          <button
            className="primary-button"
            disabled={!ruleTitle.trim() || !ruleText.trim()}
            onClick={saveRule}
          >
            Сохранить
          </button>
        </section>
      </div>
    );
  if (view === "rule" && topic && topic.rules[ruleIndex]) {
    const r = topic.rules[ruleIndex];
    return (
      <div className="page grammar-page">
        <div className="g-heading">
          <button
            className="icon-button"
            aria-label="Назад"
            onClick={() => {
              setRuleMenu(false);
              setView("topic");
            }}
          >
            <ChevronLeft />
          </button>
          <h2>{topic.title}</h2>
          <button
            className="icon-button"
            aria-label="Действия с правилом"
            onClick={() => setRuleMenu((v) => !v)}
          >
            <Ellipsis />
          </button>
        </div>
        {ruleMenu && (
          <section className="g-list">
            <button className="g-row" onClick={() => editRule(ruleIndex)}>
              Редактировать
            </button>
            <button
              className="g-row danger-text"
              onClick={() => {
                if (
                  confirm(
                    "Удалить это правило? Упражнения и прогресс останутся.",
                  )
                ) {
                  onChange({
                    ...data,
                    topics: data.topics.map((t) =>
                      t.id === topic.id
                        ? {
                            ...t,
                            rules: t.rules.filter((_, i) => i !== ruleIndex),
                          }
                        : t,
                    ),
                  });
                  setRuleMenu(false);
                  setView("topic");
                }
              }}
            >
              Удалить
            </button>
          </section>
        )}
        <article className="tip-card grammar-rule">
          <h2>{r.title}</h2>
          <RuleContent content={r.content} />
        </article>
        <button
          className="primary-button"
          disabled={!topicItems.length}
          onClick={() => setup(sourceIds)}
        >
          Начать практику
        </button>
      </div>
    );
  }
  function editPractice(mode: PracticeEditMode, id?: string) {
    setActions(null);
    setMessage("");
    setEditor({ mode, id });
    setView("practice-edit");
  }

  async function saveManaged(next: GrammarData, success: string) {
    setManaging(true);
    try {
      const saved = await onChange(next, true);
      setMessage(
        saved
          ? success
          : "Изменения пока только в памяти. Скачай локальную копию и нажми «Обновить».",
      );
      return saved;
    } catch (e) {
      setMessage(String(e));
      throw e;
    } finally {
      setManaging(false);
    }
  }

  async function removePractice(id: string) {
    const target = sources.find((t) => t.id === id);
    if (!target || managing) return;
    if (
      !window.confirm(
        `Удалить практику «${practiceTitle(target)}»? Будут удалены ${target.exercises.length} заданий и их история ответов (${data.attempts.filter((a) => a.topicId === id).length}). Правила и остальные практики останутся. Перед удалением будет сохранена локальная копия.`,
      )
    )
      return;
    setActions(null);
    try {
      await saveManaged(deletePractice(data, id), "Практика удалена");
    } catch {
      // The visible status already reports the error.
    }
  }

  async function removeTopic() {
    if (!entry || managing) return;
    if (
      !window.confirm(
        `Удалить тему «${entry.title}» целиком, включая архивные наборы? Будут удалены ${topicDeleteSummary(data, [entry.id])}. Перед удалением будет сохранена локальная копия.`,
      )
    )
      return;
    setActions(null);
    setView("group");
    try {
      await saveManaged(deleteCatalogTopics(data, [entry.id]), "Тема удалена");
    } catch {
      // The visible status already reports the error.
    }
  }

  if (view === "practice-edit" && entry && editor) {
    const target = editor.id
      ? sources.find((t) => t.id === editor.id)
      : undefined;
    if (editor.mode === "create" || target) {
      return (
        <PracticeEditor
          key={editor.mode + (editor.id ?? "")}
          mode={editor.mode}
          initialName={target ? practiceTitle(target) : ""}
          existing={target?.exercises ?? []}
          onBack={() => {
            setEditor(null);
            setView("topic");
            setTab("practice");
          }}
          onSave={(name, exercises) =>
            saveManaged(
              target
                ? updatePractice(data, target.id, name, exercises)
                : createPractice(data, entry, name, exercises),
              editor.mode === "create"
                ? "Практика создана"
                : editor.mode === "append"
                  ? "Задания добавлены"
                  : "Название сохранено",
            )
          }
        />
      );
    }
  }
  if (view === "topic" && topic)
    return (
      <div className="page grammar-page">
        <div className="g-heading">
          <button className="icon-button" aria-label="Назад" onClick={back}>
            <ChevronLeft />
          </button>
          <h2>{entry?.title ?? topic.title}</h2>
          {entry && (
            <button
              className="icon-button"
              aria-label="Действия с темой"
              disabled={managing}
              onClick={() => setActions({ scope: "topic" })}
            >
              <Ellipsis />
            </button>
          )}
        </div>
        {message && (
          <p className="g-management-message" role="status">
            {message}
          </p>
        )}
        <p className="muted">
          {topicItems.filter((i) => latest.get(key(i))?.correct).length} из{" "}
          {topicItems.length} заданий выполнено верно при последней попытке
        </p>
        <div className="g-tabs">
          {[
            [
              "theory",
              `Теория · ${sources.reduce((n, t) => n + t.rules.length, 0)}`,
            ],
            ["practice", `Практика · ${topicItems.length}`],
            [
              "errors",
              `Ошибки · ${errors.filter((i) => sourceIds.includes(i.topic.id)).length}`,
            ],
          ].map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "theory" ? (
          <>
            <div className="section-heading">
              <h3>Правила</h3>
              <button className="text-button" onClick={() => editRule(-1)}>
                + Добавить
              </button>
            </div>
            {sources.some((t) => t.rules.length) ? (
              <section className="g-list">
                {sources.flatMap((t) =>
                  t.rules.map((r, i) => (
                    <div key={t.id + ":" + i}>
                      {row(
                        r.title,
                        `${r.content.trim().split(/\s+/).length} слов · теория`,
                        () => {
                          setTopicId(t.id);
                          setRuleIndex(i);
                          setRuleMenu(false);
                          setView("rule");
                        },
                      )}
                    </div>
                  )),
                )}
              </section>
            ) : (
              <p className="g-empty">Правил пока нет.</p>
            )}
          </>
        ) : tab === "practice" ? (
          <>
            <div className="g-practice-heading">
              <h3>Наборы заданий</h3>
              <button
                className="g-add-practice"
                disabled={!entry || managing}
                onClick={() => editPractice("create")}
              >
                <Plus size={18} /> Добавить
              </button>
            </div>
            {topicItems.length > 0 && (
              <button
                className="primary-button"
                onClick={() => setup(sourceIds)}
              >
                Вся практика · {topicItems.length}
              </button>
            )}
            {sources.filter(hasPractice).map((t) => (
              <section className="tip-card practice-set-card" key={t.id}>
                <div className="practice-set-head">
                  <div>
                    <h3>{practiceTitle(t)}</h3>
                    <p className="muted">
                      {t.exercises.length} заданий · {stats(t)} верно
                    </p>
                  </div>
                  <button
                    className="icon-button"
                    aria-label={"Действия с практикой " + practiceTitle(t)}
                    disabled={managing}
                    onClick={() => setActions({ scope: "practice", id: t.id })}
                  >
                    <Ellipsis size={22} />
                  </button>
                </div>
                {t.exercises.length ? (
                  <>
                    <div className="g-track" aria-hidden="true">
                      <div
                        style={{
                          width: `${(stats(t) / t.exercises.length) * 100}%`,
                        }}
                      />
                    </div>
                    <button
                      className="g-practice-start"
                      onClick={() => setup([t.id])}
                    >
                      Начать практику <ChevronRight size={19} />
                    </button>
                  </>
                ) : (
                  <button
                    className="g-practice-start"
                    onClick={() => editPractice("append", t.id)}
                  >
                    Добавить задания <Plus size={18} />
                  </button>
                )}
              </section>
            ))}
            {!sources.some(hasPractice) && (
              <p className="g-empty">Пока нет практик. Создай первый набор.</p>
            )}
          </>
        ) : (
          errorList(errors.filter((i) => sourceIds.includes(i.topic.id)))
        )}
        {actions && (
          <div className="modal-overlay" onClick={() => setActions(null)}>
            <section
              className="modal g-actions-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={
                actions.scope === "topic"
                  ? "Действия с темой"
                  : "Действия с практикой"
              }
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === "Escape") setActions(null);
              }}
            >
              <div className="modal-handle" />
              <div className="g-actions-head">
                <h3>
                  {actions.scope === "topic"
                    ? entry?.title
                    : practiceTitle(
                        sources.find((t) => t.id === actions.id) ?? topic,
                      )}
                </h3>
                <button
                  className="icon-button"
                  aria-label="Закрыть меню"
                  onClick={() => setActions(null)}
                >
                  <X size={20} />
                </button>
              </div>
              <div className="g-actions-list">
                {actions.scope === "topic" ? (
                  <>
                    <button
                      onClick={() => {
                        setTab("practice");
                        editPractice("create");
                      }}
                    >
                      <Plus size={20} /> Новая практика
                    </button>
                    <button
                      className="danger-text"
                      onClick={() => void removeTopic()}
                    >
                      <Trash2 size={20} /> Удалить тему целиком
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => editPractice("rename", actions.id)}>
                      <Pencil size={20} /> Переименовать
                    </button>
                    <button onClick={() => editPractice("append", actions.id)}>
                      <Upload size={20} /> Добавить задания
                    </button>
                    <button
                      className="danger-text"
                      onClick={() => void removePractice(actions.id)}
                    >
                      <Trash2 size={20} /> Удалить практику
                    </button>
                  </>
                )}
              </div>
              <button
                className="secondary-button full-width"
                onClick={() => setActions(null)}
              >
                Отмена
              </button>
            </section>
          </div>
        )}
      </div>
    );
  if (view === "group")
    return (
      <div className="page grammar-page">
        {heading(group)}
        {message && (
          <p className="g-management-message" role="status">
            {message}
          </p>
        )}
        {!catalog.some((t) => t.group === group) && (
          <p className="g-empty">В этом разделе больше нет тем.</p>
        )}
        <section className="g-list">
          {catalog
            .filter((t) => t.group === group)
            .map((t) => (
              <div key={t.id}>
                {row(
                  t.title,
                  `${t.sources.reduce((n, s) => n + s.rules.length, 0)} правил · ${t.sources.reduce((n, s) => n + s.exercises.length, 0)} заданий`,
                  () => openTopic(t),
                )}
              </div>
            ))}
        </section>
      </div>
    );
  return (
    <div className="page grammar-page grammar-home">
      <div className="section-heading">
        <div>
          <h2>Грамматика</h2>
          <p className="muted">Правила и практика</p>
        </div>
        <button
          className="icon-button"
          aria-label="Управление материалами"
          onClick={() => setView("manage")}
        >
          <Ellipsis />
        </button>
      </div>
      <button
        className="g-hero"
        disabled={!all.length}
        onClick={() => setup(data.topics.map((t) => t.id))}
      >
        <Shuffle size={23} />
        <strong>Смешанная тренировка</strong>
        <span>
          Выбери темы для тренировки <ChevronRight size={18} />
        </span>
      </button>
      <div className="g-shortcuts">
        <button onClick={() => setView("errors")}>
          <RotateCcw />
          <strong>Мои ошибки</strong>
          <small>{errors.length} к повторению</small>
        </button>
        <button onClick={() => setView("stats")}>
          <ChartNoAxesColumn />
          <strong>Прогресс</strong>
          <small>По темам</small>
        </button>
      </div>
      <h3>Грамматические темы</h3>
      <input
        className="field"
        type="search"
        aria-label="Поиск по грамматике"
        placeholder="Найти тему или правило"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {catalog.length ? (
        <section className={search.trim() ? "g-list" : "g-category-grid"}>
          {search.trim()
            ? visibleCatalog.map((t) => (
                <div key={t.id}>
                  {row(t.title, t.group, () => openTopic(t))}
                </div>
              ))
            : [...new Set(catalog.map((t) => t.group))].map((g) => (
                <div key={g}>
                  <FolderOpen className="category-icon" size={23} />
                  {row(
                    g,
                    `${catalog.filter((t) => t.group === g).length} тем`,
                    () => {
                      setGroup(g);
                      setView("group");
                    },
                  )}
                </div>
              ))}
          {search.trim() && !visibleCatalog.length && (
            <p className="g-empty">Ничего не найдено.</p>
          )}
        </section>
      ) : (
        <section className="tip-card">
          <BookOpen />
          <p>Добавь первые материалы, чтобы начать обучение.</p>
          <button
            className="secondary-button"
            onClick={() => setView("manage")}
          >
            Импортировать
          </button>
        </section>
      )}
    </div>
  );
}
