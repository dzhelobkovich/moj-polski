export type ExerciseType =
  | "fill_blank"
  | "conjugation"
  | "case"
  | "correction"
  | "transformation"
  | "translation"
  | "choice"
  | "table";
export interface Field {
  hint: string;
  answers: string[];
}
export interface Exercise {
  id: string;
  type: ExerciseType;
  question: string;
  translation?: string;
  fields: Field[];
  options?: string[];
  explanation: string;
  tags: string[];
}
export interface Topic {
  archived?: boolean;
  favorite?: boolean;
  catalogKey?: string;
  catalogTitle?: string;
  catalogGroup?: string;
  id: string;
  title: string;
  group: string;
  rules: { title: string; content: string }[];
  exercises: Exercise[];
}
export interface Attempt {
  topicId: string;
  exerciseId: string;
  answers: string[];
  correct: boolean;
  date: number;
  tags: string[];
}
export interface GrammarData {
  topics: Topic[];
  attempts: Attempt[];
}
export const emptyGrammar: GrammarData = { topics: [], attempts: [] };
const obj = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === "string";
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every(str);
const nonempty = (x: unknown): x is string => str(x) && !!x.trim();
const types = [
  "fill_blank",
  "conjugation",
  "case",
  "correction",
  "transformation",
  "translation",
  "choice",
  "table",
];
function validExercise(x: unknown): x is Exercise {
  return (
    obj(x) &&
    nonempty(x.id) &&
    str(x.type) &&
    types.includes(x.type) &&
    nonempty(x.question) &&
    (x.translation === undefined || str(x.translation)) &&
    str(x.explanation) &&
    strings(x.tags) &&
    Array.isArray(x.fields) &&
    x.fields.length > 0 &&
    x.fields.every(
      (f) =>
        obj(f) &&
        str(f.hint) &&
        strings(f.answers) &&
        f.answers.length > 0 &&
        f.answers.every(nonempty),
    ) &&
    (x.options === undefined || strings(x.options)) &&
    (!x.options || x.fields.length === 1)
  );
}
function validTopic(x: unknown): x is Topic {
  return (
    obj(x) &&
    nonempty(x.id) &&
    nonempty(x.title) &&
    nonempty(x.group) &&
    Array.isArray(x.rules) &&
    x.rules.every((r) => obj(r) && nonempty(r.title) && str(r.content)) &&
    Array.isArray(x.exercises) &&
    x.exercises.every(validExercise) &&
    new Set(x.exercises.map((e) => e.id)).size === x.exercises.length
  );
}
export function parseGrammar(x: unknown): GrammarData {
  if (x === undefined) return { topics: [], attempts: [] };
  if (
    !obj(x) ||
    !Array.isArray(x.topics) ||
    !x.topics.every(validTopic) ||
    new Set(x.topics.map((t) => t.id)).size !== x.topics.length ||
    !Array.isArray(x.attempts) ||
    !x.attempts.every(
      (a) =>
        obj(a) &&
        str(a.topicId) &&
        str(a.exerciseId) &&
        strings(a.answers) &&
        typeof a.correct === "boolean" &&
        typeof a.date === "number" &&
        Number.isFinite(a.date) &&
        strings(a.tags),
    )
  )
    throw new Error("Некорректные данные грамматики");
  return x as unknown as GrammarData;
}
export function importGrammar(text: string, current: GrammarData): GrammarData {
  const x: unknown = JSON.parse(text);
  if (
    !obj(x) ||
    x.schemaVersion !== 1 ||
    !Array.isArray(x.topics) ||
    !x.topics.every(validTopic) ||
    new Set(x.topics.map((t) => t.id)).size !== x.topics.length
  )
    throw new Error("Неверный формат: нужен schemaVersion: 1 и topics");
  const topics = [...current.topics];
  for (const t of x.topics) {
    const i = topics.findIndex((a) => a.id === t.id);
    if (i < 0)
      topics.push({
        id: t.id,
        title: t.title,
        group: t.group,
        rules: t.rules,
        exercises: t.exercises,
      });
    else {
      const old = topics[i];
      const exercises = [...old.exercises];
      for (const e of t.exercises) {
        const j = exercises.findIndex((a) => a.id === e.id);
        if (j < 0) exercises.push(e);
        else if (JSON.stringify(exercises[j]) !== JSON.stringify(e))
          throw new Error(
            "ID упражнения уже занят: " +
              e.id +
              ". Для измененного задания используй новый ID.",
          );
      }
      topics[i] = {
        ...old,
        title: old.title,
        group: old.group,
        rules: [
          ...old.rules,
          ...t.rules.filter(
            (r) =>
              !old.rules.some(
                (o) => o.title === r.title && o.content === r.content,
              ),
          ),
        ],
        exercises,
      };
    }
  }
  return { ...current, topics };
}
export const normalizeGrammar = (s: string) =>
  s
    .normalize("NFC")
    .trim()
    .toLocaleLowerCase("pl")
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
export const correctField = (f: Field, a: string) =>
  f.answers.some((v) => normalizeGrammar(v) === normalizeGrammar(a));
