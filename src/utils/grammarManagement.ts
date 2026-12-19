import { mergeExercises } from "../grammar";
import type { Exercise, GrammarData } from "../grammar";
import { catalogKeyOf } from "../grammarCatalog";
import type { CatalogTopic } from "../grammarCatalog";

export function createPractice(
  data: GrammarData,
  catalog: CatalogTopic,
  name: string,
  exercises: Exercise[],
): GrammarData {
  if (!name.trim()) throw new Error("Укажи название практики");
  if (!data.topics.some((t) => catalogKeyOf(t) === catalog.id && !t.archived)) {
    throw new Error("Тема больше не существует");
  }
  return {
    ...data,
    topics: [
      ...data.topics,
      {
        id: "practice-" + crypto.randomUUID(),
        title: name.trim(),
        group: catalog.group,
        catalogKey: catalog.id,
        catalogTitle: catalog.title,
        catalogGroup: catalog.group,
        practiceName: name.trim(),
        rules: [],
        exercises,
      },
    ],
  };
}

export function updatePractice(
  data: GrammarData,
  id: string,
  name: string,
  exercises: Exercise[] = [],
): GrammarData {
  if (!name.trim()) throw new Error("Укажи название практики");
  if (!data.topics.some((t) => t.id === id)) {
    throw new Error("Практика больше не существует");
  }
  return {
    ...data,
    topics: data.topics.map((t) =>
      t.id === id
        ? {
            ...t,
            practiceName: name.trim(),
            exercises: mergeExercises(t.exercises, exercises),
          }
        : t,
    ),
  };
}

export function deletePractice(data: GrammarData, id: string): GrammarData {
  const target = data.topics.find((t) => t.id === id);
  if (!target) return data;
  // A legacy topic may store its rules and practice together.
  // Never delete its rules, or the last visible anchor of the catalog topic.
  const hasOtherSource = data.topics.some(
    (t) =>
      t.id !== id && catalogKeyOf(t) === catalogKeyOf(target) && !t.archived,
  );
  const keepTopic =
    target.rules.length > 0 ||
    !hasOtherSource ||
    catalogKeyOf(target) === target.id;
  return {
    ...data,
    topics: keepTopic
      ? data.topics.map((t) =>
          t.id === id ? { ...t, exercises: [], practiceName: undefined } : t,
        )
      : data.topics.filter((t) => t.id !== id),
    attempts: data.attempts.filter((a) => a.topicId !== id),
  };
}

export function deleteCatalogTopics(
  data: GrammarData,
  catalogIds: string[],
): GrammarData {
  const ids = new Set(
    data.topics
      .filter((t) => catalogIds.includes(catalogKeyOf(t)))
      .map((t) => t.id),
  );
  return {
    ...data,
    topics: data.topics.filter((t) => !ids.has(t.id)),
    attempts: data.attempts.filter((a) => !ids.has(a.topicId)),
  };
}

export function topicDeleteSummary(data: GrammarData, catalogIds: string[]) {
  const sources = data.topics.filter((t) =>
    catalogIds.includes(catalogKeyOf(t)),
  );
  const ids = new Set(sources.map((t) => t.id));
  const rules = sources.reduce((n, t) => n + t.rules.length, 0);
  const exercises = sources.reduce((n, t) => n + t.exercises.length, 0);
  const attempts = data.attempts.filter((a) => ids.has(a.topicId)).length;
  return `${rules} правил, ${exercises} заданий и ${attempts} записей прогресса`;
}
