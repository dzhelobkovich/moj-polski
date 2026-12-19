import type { Topic } from "./grammar";

export interface CatalogTopic {
  id: string;
  title: string;
  group: string;
  sources: Topic[];
}
const aliases: Record<string, string> = {
  "koniugacja-2-teoria": "koniugacja-2",
  "koniugacja-2-practice-level-1": "koniugacja-2",
  "koniugacja-2-practice-level-2": "koniugacja-2",
  "koniugacja-2-practice-level-3": "koniugacja-2",
  "lekcja8-extra-verbs": "koniugacja-2",
};
export const catalogKeyOf = (source: Topic) =>
  source.catalogKey ?? aliases[source.id] ?? source.id;

export const hasPractice = (source: Topic) =>
  source.exercises.length > 0 || !!source.practiceName;

export function grammarCatalog(topics: Topic[]): CatalogTopic[] {
  const result = new Map<string, CatalogTopic>();
  for (const source of topics) {
    const id = catalogKeyOf(source);
    let entry = result.get(id);
    if (!entry) {
      entry = {
        id,
        title:
          source.catalogTitle ??
          (id === "koniugacja-2" ? "II koniugacja" : source.title),
        group:
          source.catalogGroup ??
          (id === "koniugacja-2" ? "Глаголы" : source.group),
        sources: [],
      };
      result.set(id, entry);
    }
    entry.sources.push(source);
  }
  return [...result.values()];
}
export function practiceTitle(t: Topic): string {
  return (
    t.practiceName ??
    (
      {
        "koniugacja-2-practice-level-1": "A1 · Формы и чередования",
        "koniugacja-2-practice-level-2": "A1+ · Глаголы в предложениях",
        "koniugacja-2-practice-level-3": "A2 · Сравнение II и III спряжений",
        "lekcja8-extra-verbs": "LEKCJA 8 · Дополнительная практика",
      } as Record<string, string>
    )[t.id] ??
    t.title
  );
}
