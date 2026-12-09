import type { AppData, WordInput } from "../types";
export const persons = ["ja", "ty", "on", "my", "wy", "oni"] as const;
export type Conjugation = Record<(typeof persons)[number], string>;
export function extractConjugation(value: string): {
  russian: string;
  conjugation?: Conjugation;
} {
  const match = value.match(
    /^(.+?)\s*\|\s*ja\s+([^,]+),\s*ty\s+([^,]+),\s*on\s+([^,]+),\s*my\s+([^,]+),\s*wy\s+([^,]+),\s*oni\s+([^,]+)$/u,
  );
  if (!match) return { russian: value };
  return {
    russian: match[1].trim(),
    conjugation: Object.fromEntries(
      persons.map((p, i) => [p, match[i + 2].trim()]),
    ) as Conjugation,
  };
}
export function normalizeWord<T extends WordInput>(word: T): T {
  const parsed = extractConjugation(word.russian);
  return parsed.conjugation
    ? {
        ...word,
        ...parsed,
        conjugation: word.conjugation ?? parsed.conjugation,
      }
    : word;
}
export function migrateWords(data: AppData): AppData {
  return { ...data, words: data.words.map(normalizeWord) };
}
export function folderOf(category: string, folder?: string): string {
  if (folder?.trim()) return folder.trim();
  if (/koniugacja|спряжен|глагол/i.test(category)) return "Глаголы";
  if (/местоимен/i.test(category)) return "Местоимения";
  if (/biernik|narzędnik|падеж/i.test(category)) return "Падежи";
  if (/ubran|buty|одежд|покуп/i.test(category)) return "Одежда и покупки";
  if (/числ|время|дни недели/i.test(category)) return "Числа и время";
  if (/разговор|связующ/i.test(category)) return "Разговорный польский";
  return "Повседневная лексика";
}
