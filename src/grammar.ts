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
  practiceName?: string;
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
    ["catalogKey", "catalogTitle", "catalogGroup", "practiceName"].every(
      (key) => x[key] === undefined || nonempty(x[key]),
    ) &&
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
        ...(t.catalogKey ? { catalogKey: t.catalogKey } : {}),
        ...(t.catalogTitle ? { catalogTitle: t.catalogTitle } : {}),
        ...(t.catalogGroup ? { catalogGroup: t.catalogGroup } : {}),
        ...(t.practiceName ? { practiceName: t.practiceName } : {}),
      });
    else {
      const old = topics[i];
      const exercises = mergeExercises(old.exercises, t.exercises);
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
// A cloud JSONB round trip may reorder object keys, without changing content.
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
}

export function mergeExercises(
  existing: Exercise[],
  incoming: Exercise[],
): Exercise[] {
  const result = [...existing];
  const byId = new Map(existing.map((exercise) => [exercise.id, exercise]));
  for (const exercise of incoming) {
    const old = byId.get(exercise.id);
    if (!old) {
      result.push(exercise);
      byId.set(exercise.id, exercise);
    } else if (stableJson(old) !== stableJson(exercise)) {
      throw new Error(
        "ID упражнения уже занят: " +
          exercise.id +
          ". Для нового варианта используй другой ID.",
      );
    }
  }
  return result;
}

export function parsePracticeFile(text: string): Exercise[] {
  const value: unknown = JSON.parse(text);
  if (!obj(value) || value.schemaVersion !== 1) {
    throw new Error("Нужен JSON с schemaVersion: 1");
  }
  let exercises: unknown[];
  if (Array.isArray(value.exercises)) {
    exercises = value.exercises;
  } else if (Array.isArray(value.topics) && value.topics.every(validTopic)) {
    exercises = value.topics.flatMap((topic) => topic.exercises);
  } else {
    throw new Error("Нужен массив exercises или стандартный файл topics");
  }
  if (!exercises.length || !exercises.every(validExercise)) {
    throw new Error("В файле нет корректных упражнений");
  }
  if (
    new Set(exercises.map((exercise) => exercise.id)).size !== exercises.length
  ) {
    throw new Error("ID упражнений в одном наборе должны быть уникальными");
  }
  return exercises;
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
