import type { Word } from "../types";
import { persons } from "../utils/wordDetails";
export default function WordDetails({ word }: { word: Word }) {
  if (!word.conjugation && !word.grammarNote) return null;
  return (
    <span className="word-details">
      {word.conjugation && (
        <>
          <small>Спряжение</small>
          <span className="word-forms">
            {persons.map((p) => (
              <span key={p}>
                <small>{p}</small>
                <strong>{word.conjugation?.[p]}</strong>
              </span>
            ))}
          </span>
        </>
      )}
      {word.grammarNote && (
        <span className="word-note">{word.grammarNote}</span>
      )}
    </span>
  );
}
