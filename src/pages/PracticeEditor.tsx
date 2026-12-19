import { useState } from "react";
import { ChevronLeft, FileUp, FileCheck } from "lucide-react";
import { parsePracticeFile, mergeExercises } from "../grammar";
import type { Exercise } from "../grammar";

export type PracticeEditMode = "create" | "rename" | "append";

export default function PracticeEditor({
  mode,
  initialName,
  existing,
  onBack,
  onSave,
}: {
  mode: PracticeEditMode;
  initialName: string;
  existing: Exercise[];
  onBack: () => void;
  onSave: (name: string, exercises: Exercise[]) => Promise<boolean>;
}) {
  const [name, setName] = useState(initialName);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [pending, setPending] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  let count = 0;
  let error = "";
  let exercises: Exercise[] = [];
  if (text.trim()) {
    try {
      exercises = parsePracticeFile(text);
      count = mergeExercises(existing, exercises).length - existing.length;
    } catch (e) {
      error = e instanceof Error ? e.message : "Не удалось прочитать файл";
    }
  }
  const title =
    mode === "create"
      ? "Новая практика"
      : mode === "rename"
        ? "Название практики"
        : "Добавить задания";
  const canSave =
    !pending &&
    !reading &&
    !!name.trim() &&
    !error &&
    (mode !== "append" || count > 0);

  async function save() {
    if (!canSave) return;
    setPending(true);
    setMessage("");
    try {
      await onSave(name.trim(), exercises);
      onBack();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Не удалось сохранить");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page grammar-page">
      <div className="g-heading">
        <button
          className="icon-button"
          aria-label="Назад"
          disabled={pending}
          onClick={onBack}
        >
          <ChevronLeft />
        </button>
        <h2>{title}</h2>
      </div>
      <section className="tip-card practice-editor">
        <label>
          Название
          <input
            className="field"
            value={name}
            disabled={pending || mode === "append"}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Глаголы в предложениях"
            maxLength={120}
          />
        </label>
        {mode !== "rename" && (
          <>
            <label className="practice-file">
              <FileUp size={22} />
              <span>{fileName || "Выбрать JSON-файл"}</span>
              <input
                type="file"
                accept=".json,application/json"
                disabled={reading || pending}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setReading(true);
                  try {
                    const value = await file.text();
                    setText(value);
                    setFileName(file.name);
                    setMessage("");
                  } catch {
                    setMessage("Не удалось прочитать файл");
                  } finally {
                    setReading(false);
                  }
                }}
              />
            </label>
            <label>
              Или вставь JSON
              <textarea
                className="field"
                rows={5}
                value={text}
                disabled={reading || pending}
                onChange={(e) => {
                  setText(e.target.value);
                  setFileName("");
                }}
                placeholder='{"schemaVersion": 1, "exercises": [...]}'
              />
            </label>
            <p className="muted">
              {mode === "create"
                ? "Можно создать пустой набор и заполнить его позднее. Из файла добавляются только задания, не правила."
                : "Старые задания и прогресс сохраняются. Совпадающие задания пропускаются."}
            </p>
            {text.trim() &&
              (error ? (
                <p role="alert" className="grammar-bad">
                  {error}
                </p>
              ) : (
                <div className="practice-file-result" role="status">
                  <FileCheck size={19} />
                  <span>Новых заданий: {count}</span>
                </div>
              ))}
          </>
        )}
        {message && (
          <p role="alert" className="grammar-bad">
            {message}
          </p>
        )}
        <button
          className="primary-button"
          disabled={!canSave}
          onClick={() => void save()}
        >
          {pending
            ? "Сохранение…"
            : mode === "create"
              ? "Создать практику"
              : mode === "append"
                ? "Добавить задания"
                : "Сохранить название"}
        </button>
      </section>
    </div>
  );
}
