import { Download, Upload, X } from "lucide-react";
import { useState, useRef } from "react";
import type { AppData } from "../types";
import { grammarCatalog } from "../grammarCatalog";
import {
  deleteCatalogTopics,
  topicDeleteSummary,
} from "../utils/grammarManagement";
import {
  context,
  downloadJson,
  prepareImport,
  wordKey,
} from "../utils/materials";
export default function Materials({
  data,
  onChange,
  onClose,
  getBeforeChange,
}: {
  data: AppData;
  onChange: (d: AppData) => Promise<boolean>;
  getBeforeChange: () => AppData | undefined;
  onClose: () => void;
}) {
  const committing = useRef(false);
  const [pending, setPending] = useState(false);
  const [tab, setTab] = useState("words");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [duplicates, setDuplicates] = useState(false);
  const [filter, setFilter] = useState("all");
  const [useWords, setUseWords] = useState(true);
  const [useTopics, setUseTopics] = useState(true);
  const [enrich, setEnrich] = useState(false);
  const [preview, setPreview] = useState<ReturnType<
    typeof prepareImport
  > | null>(null);
  const [base, setBase] = useState<AppData | null>(null);
  const grammar = data.grammar ?? { topics: [], attempts: [] };
  const catalog = grammarCatalog(grammar.topics);
  const counts = new Map<string, number>();
  data.words.forEach((w) =>
    counts.set(wordKey(w), (counts.get(wordKey(w)) ?? 0) + 1),
  );
  const match = (s: string) => s.toLowerCase().includes(query.toLowerCase());
  const status = (x: { archived?: boolean; favorite?: boolean }) =>
    filter === "all" ||
    (filter === "archived"
      ? x.archived
      : filter === "favorite"
        ? x.favorite
        : !x.archived);
  const words = data.words.filter(
    (w) =>
      match(w.polish + " " + w.russian + " " + w.category) &&
      status(w) &&
      (!duplicates || (counts.get(wordKey(w)) ?? 0) > 1),
  );
  const topics = catalog.filter(
    (t) => match(t.title + " " + t.group) && t.sources.some(status),
  );
  async function commit(next: AppData) {
    if (committing.current) return;
    committing.current = true;
    setPending(true);
    setMessage("Сохранение…");
    try {
      const saved = await onChange(next);
      setPreview(null);
      setMessage(
        saved
          ? "Изменения сохранены на устройстве."
          : "Изменения пока только в памяти. Скачай локальную копию и нажми «Обновить».",
      );
    } catch (e) {
      setMessage(String(e));
    } finally {
      committing.current = false;
      setPending(false);
    }
  }
  function toggle(id: string) {
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
    );
  }
  function action(kind: string) {
    if (!selected.length || pending) return;
    if (kind === "delete" && tab === "topics") {
      const confirmed = window.confirm(
        `Удалить выбранные темы (${selected.length}), включая архивные наборы? Будут удалены ${topicDeleteSummary(grammar, selected)}. Перед удалением будет сохранена локальная копия.`,
      );
      if (confirmed) {
        void commit({
          ...data,
          grammar: deleteCatalogTopics(grammar, selected),
        });
        setSelected([]);
      }
      return;
    }
    if (
      (kind === "rename" || kind === "move" || kind === "merge") &&
      !name.trim() &&
      kind !== "move"
    )
      return;
    if (kind === "move" && !folder.trim()) return;
    if (tab === "words") {
      commit({
        ...data,
        words: data.words.map((w) =>
          !selected.includes(w.id)
            ? w
            : kind === "archive"
              ? { ...w, archived: true }
              : kind === "restore"
                ? { ...w, archived: false }
                : kind === "favorite"
                  ? { ...w, favorite: true }
                  : kind === "unfavorite"
                    ? { ...w, favorite: false }
                    : kind === "move"
                      ? { ...w, folder: folder.trim() }
                      : {
                          ...w,
                          category: name.trim(),
                          ...(folder.trim() ? { folder: folder.trim() } : {}),
                        },
        ),
      });
    } else {
      const target = catalog.find((t) => t.id === selected[0]);
      const ids = new Set(
        catalog
          .filter((t) => selected.includes(t.id))
          .flatMap((t) => t.sources.map((s) => s.id)),
      );
      commit({
        ...data,
        grammar: {
          ...grammar,
          topics: grammar.topics.map((t) =>
            !ids.has(t.id)
              ? t
              : kind === "archive"
                ? { ...t, archived: true }
                : kind === "restore"
                  ? { ...t, archived: false }
                  : kind === "favorite"
                    ? { ...t, favorite: true }
                    : kind === "unfavorite"
                      ? { ...t, favorite: false }
                      : kind === "move"
                        ? { ...t, catalogGroup: folder.trim() }
                        : kind === "merge"
                          ? {
                              ...t,
                              catalogKey: target?.id,
                              catalogTitle: name.trim(),
                              catalogGroup: folder.trim() || target?.group,
                            }
                          : { ...t, catalogTitle: name.trim() },
          ),
        },
      });
    }
  }
  function inspect() {
    try {
      setPreview(prepareImport(text, data, useWords, useTopics, enrich));
      setBase(data);
      setMessage("");
    } catch (e) {
      setPreview(null);
      setMessage(String(e));
    }
  }
  return (
    <section className="materials">
      <div className="material-head">
        <h2>Материалы</h2>
        <button
          className="material-close"
          aria-label="Закрыть"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className="material-tabs">
        {[
          ["words", "Словарь"],
          ["topics", "Грамматика"],
          ["ai", "ИИ и импорт"],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setSelected([]);
              setMessage("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "ai" ? (
        <>
          <section className="material-panel">
            <Download size={23} />
            <h3>Контекст для ИИ</h3>
            <p>
              Передай актуальный каталог материалов в ChatGPT или другой ИИ.
            </p>
            <button
              className="material-primary"
              onClick={() =>
                downloadJson("moj-polski-ai-context.json", context(data))
              }
            >
              Экспорт контекста для ИИ
            </button>
          </section>
          <section className="material-panel">
            <Upload size={23} />
            <h3>Импорт материалов</h3>
            <p>Загрузи JSON или вставь его текст.</p>
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setText(await f.text());
                  setPreview(null);
                }
              }}
            />
            <textarea
              rows={5}
              value={text}
              placeholder="Вставь JSON"
              onChange={(e) => {
                setText(e.target.value);
                setPreview(null);
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={useWords}
                onChange={(e) => {
                  setUseWords(e.target.checked);
                  setPreview(null);
                }}
              />{" "}
              Слова
            </label>
            <label>
              <input
                type="checkbox"
                checked={useTopics}
                onChange={(e) => {
                  setUseTopics(e.target.checked);
                  setPreview(null);
                }}
              />{" "}
              Грамматика
            </label>
            <label>
              <input
                type="checkbox"
                checked={enrich}
                onChange={(e) => {
                  setEnrich(e.target.checked);
                  setPreview(null);
                }}
              />{" "}
              Дополнять только пустые поля существующих карточек
            </label>
            <button className="material-primary" onClick={inspect}>
              Проверить импорт
            </button>
            {preview && (
              <div>
                <p>
                  Новые слова: {preview.added}; дубликаты: {preview.duplicates};
                  дополнено: {preview.updated}; неоднозначные совпадения:{" "}
                  {preview.conflicts}; правила: {preview.rules}; упражнения:{" "}
                  {preview.exercises}
                </p>
                <button
                  disabled={pending}
                  onClick={() =>
                    base === data
                      ? commit(preview.data)
                      : setMessage("Данные изменились. Проверь импорт снова.")
                  }
                >
                  Добавить материалы
                </button>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <input
            placeholder="Поиск"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Все</option>
            <option value="active">Активные</option>
            <option value="favorite">Избранное</option>
            <option value="archived">Архив</option>
          </select>
          {tab === "words" && (
            <label>
              <input
                type="checkbox"
                checked={duplicates}
                onChange={(e) => setDuplicates(e.target.checked)}
              />{" "}
              Только одинаковые пары слов
            </label>
          )}
          <div className="material-actions">
            <button
              onClick={() =>
                setSelected(
                  tab === "words"
                    ? words.map((w) => w.id)
                    : topics.map((t) => t.id),
                )
              }
            >
              Выбрать видимые
            </button>
            <button onClick={() => setSelected([])}>Снять выбор</button>
          </div>
          <p>Выбрано: {selected.length}</p>
          {selected.length > 0 && (
            <div className="material-tools">
              <input
                placeholder={
                  tab === "words" ? "Название категории" : "Название темы"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                placeholder={tab === "words" ? "Папка" : "Группа"}
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
              />
              <div className="material-actions">
                {[
                  ["rename", "Переименовать"],
                  ["move", "Переместить"],
                  ["merge", "Объединить"],
                  ["favorite", "В избранное"],
                  ["unfavorite", "Убрать из избранного"],
                  ["archive", "Архивировать"],
                  ["restore", "Восстановить"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    disabled={pending}
                    onClick={() => action(id)}
                  >
                    {label}
                  </button>
                ))}
                {tab === "topics" && (
                  <button
                    className="g-delete-material"
                    disabled={pending}
                    onClick={() => action("delete")}
                  >
                    Удалить темы
                  </button>
                )}
                <button
                  onClick={() =>
                    downloadJson("moj-polski-materials.json", {
                      schemaVersion: 1,
                      ...(tab === "words"
                        ? {
                            words: data.words
                              .filter((w) => selected.includes(w.id))
                              .map(({ progress, createdAt, id, ...w }) => w),
                          }
                        : {
                            topics: catalog
                              .filter((t) => selected.includes(t.id))
                              .flatMap((t) => t.sources),
                          }),
                    })
                  }
                >
                  Экспорт
                </button>
              </div>
            </div>
          )}
          <div className="material-list">
            {tab === "words"
              ? words.map((w) => (
                  <label key={w.id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(w.id)}
                      onChange={() => toggle(w.id)}
                    />
                    <span>
                      <b>{w.polish}</b> — {w.russian}
                      <small>
                        {w.category}
                        {w.archived ? " · Архив" : ""}
                        {w.favorite ? " · ★" : ""}
                      </small>
                    </span>
                  </label>
                ))
              : topics.map((t) => (
                  <label key={t.id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(t.id)}
                      onChange={() => toggle(t.id)}
                    />
                    <span>
                      <b>{t.title}</b>
                      <small>
                        {t.group} ·{" "}
                        {t.sources.reduce((n, s) => n + s.exercises.length, 0)}{" "}
                        заданий
                      </small>
                    </span>
                  </label>
                ))}
          </div>
        </>
      )}
      <button
        onClick={() => {
          try {
            const saved = getBeforeChange();
            if (!saved) throw new Error("Нет локальной копии");
            downloadJson("moj-polski-before-change.json", saved);
          } catch (e) {
            setMessage(String(e));
          }
        }}
      >
        Скачать копию перед последним изменением
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
