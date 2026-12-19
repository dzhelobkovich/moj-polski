import { createWord } from "../types";
import type { AppData, WordInput } from "../types";
import { importGrammar } from "../grammar";
import { grammarCatalog, hasPractice, practiceTitle } from "../grammarCatalog";
import { persons, normalizeWord } from "./wordDetails";
export const canonical = (s: string) =>
  s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
export const wordKey = (w: WordInput) =>
  JSON.stringify([canonical(w.polish), canonical(w.russian)]);
export function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function context(data: AppData) {
  return {
    schemaVersion: 1,
    instructions:
      "Return a material package with schemaVersion: 1, words and/or topics. Use existing source IDs to append to an existing practice. For a NEW named practice inside an existing catalog topic, use a unique new source id, catalogKey equal to the exact catalog topic id, catalogTitle and catalogGroup matching that topic, practiceName as its desired name, rules: [], and exercises. Never include progress or attempts. Use unique exercise IDs. Words require polish, russian, example, category; optional folder, grammarNote, conjugation (ja,ty,on,my,wy,oni). Avoid existing word pairs and exercise questions unless explicitly enriching missing example, grammarNote or conjugation. Existing values are never overwritten. See examples and supported exercise types.",
    exerciseTypes: [
      "fill_blank",
      "conjugation",
      "case",
      "correction",
      "transformation",
      "translation",
      "choice",
      "table",
    ],
    words: data.words.map(({ progress, createdAt, ...w }) => w),
    catalog: grammarCatalog(data.grammar?.topics ?? []).map((topic) => ({
      id: topic.id,
      title: topic.title,
      group: topic.group,
      sources: topic.sources.map((source) => ({
        id: source.id,
        practiceName: hasPractice(source) ? practiceTitle(source) : undefined,
        exerciseCount: source.exercises.length,
        archived: !!source.archived,
      })),
    })),
    topics: data.grammar?.topics ?? [],
    example: {
      schemaVersion: 1,
      words: [
        {
          polish: "czytać",
          russian: "читать",
          example: "Czytam książkę.",
          category: "Глаголы",
        },
      ],
      topics: [
        {
          id: "example-topic",
          title: "Пример",
          group: "Глаголы",
          rules: [{ title: "Правило", content: "Текст" }],
          exercises: [],
        },
        {
          id: "example-practice-sentences",
          title: "Глаголы в предложениях",
          group: "Глаголы",
          catalogKey: "example-topic",
          catalogTitle: "Пример",
          catalogGroup: "Глаголы",
          practiceName: "Глаголы в предложениях",
          rules: [],
          exercises: [
            {
              id: "example-1",
              type: "fill_blank",
              question: "Ja ___ książkę.",
              fields: [{ hint: "czytać", answers: ["czytam"] }],
              explanation: "Ja czytam.",
              tags: [],
            },
          ],
        },
      ],
    },
  };
}
export function prepareImport(
  text: string,
  data: AppData,
  useWords = true,
  useTopics = true,
  enrich = false,
) {
  const x = JSON.parse(text);
  if (
    !x ||
    x.schemaVersion !== 1 ||
    (!Array.isArray(x.words) && !Array.isArray(x.topics))
  )
    throw new Error("Нужен schemaVersion: 1 и массив words или topics");
  const words = [...data.words];
  const keys = new Set(words.map(wordKey));
  let added = 0,
    duplicates = 0,
    updated = 0,
    conflicts = 0;
  if (useWords && x.words !== undefined) {
    if (!Array.isArray(x.words)) throw new Error("words должен быть массивом");
    for (const w of x.words) {
      if (
        !w ||
        !["polish", "russian", "example", "category"].every(
          (k) => typeof w[k] === "string",
        ) ||
        !w.polish.trim() ||
        !w.russian.trim()
      )
        throw new Error("Некорректная карточка");
      for (const k of ["folder", "grammarNote"])
        if (w[k] !== undefined && typeof w[k] !== "string")
          throw new Error("Некорректное поле " + k);
      if (
        w.conjugation !== undefined &&
        (!w.conjugation ||
          !persons.every(
            (p) =>
              typeof w.conjugation[p] === "string" && w.conjugation[p].trim(),
          ))
      )
        throw new Error("Некорректное спряжение");
      const input: WordInput = {
        polish: w.polish,
        russian: w.russian,
        example: w.example,
        category: w.category,
        folder: w.folder,
        grammarNote: w.grammarNote,
        conjugation: w.conjugation,
      };
      const k = wordKey(normalizeWord(input));
      if (keys.has(k)) {
        const matches = words
          .map((word, i) => ({ word, i }))
          .filter(({ word }) => wordKey(word) === k);
        if (!enrich) {
          duplicates++;
          continue;
        }
        if (matches.length !== 1) {
          conflicts++;
          continue;
        }
        const { word, i } = matches[0];
        const incoming = normalizeWord(input);
        const next = { ...word };
        if (!word.example.trim() && incoming.example.trim())
          next.example = incoming.example;
        if (!word.grammarNote?.trim() && incoming.grammarNote?.trim())
          next.grammarNote = incoming.grammarNote;
        if (!word.conjugation && incoming.conjugation)
          next.conjugation = incoming.conjugation;
        if (JSON.stringify(next) !== JSON.stringify(word)) {
          words[i] = next;
          updated++;
        } else duplicates++;
        continue;
      }
      keys.add(k);
      words.push(createWord(input));
      added++;
    }
  }
  const old = data.grammar ?? { topics: [], attempts: [] };
  const grammar =
    useTopics && x.topics !== undefined
      ? importGrammar(
          JSON.stringify({ schemaVersion: 1, topics: x.topics }),
          old,
        )
      : old;
  return {
    data: { ...data, words, grammar },
    added,
    duplicates,
    updated,
    conflicts,
    rules:
      grammar.topics.reduce((n, t) => n + t.rules.length, 0) -
      old.topics.reduce((n, t) => n + t.rules.length, 0),
    exercises:
      grammar.topics.reduce((n, t) => n + t.exercises.length, 0) -
      old.topics.reduce((n, t) => n + t.exercises.length, 0),
  };
}
