import { useEffect, useState, useRef } from "react";
import type { Session } from "@supabase/supabase-js";
import type { AppData } from "../types";
import { supabase } from "../lib/supabase";
import { readCloud, writeCloud } from "../lib/cloud";
import { exportBackup } from "../utils/storage";
import {
  initializeLocal,
  readOldAccount,
  sameSnapshot,
  writeLocal,
} from "../utils/localDatabase";
import type { Cache, LocalRecord } from "../utils/localDatabase";
import App from "../App";

const empty: AppData = { words: [], reviews: [], dailyGoal: 20 };

function Account({ user }: { user: string }) {
  const [cache, setCache] = useState<Cache | null>(null);
  const record = useRef<LocalRecord | null>(null);
  const persistedVersion = useRef<string | null>(null);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const initialized = useRef(false);
  const legacy = useRef<AppData | null>(null);
  const [recovery, setRecovery] = useState<AppData | null>(null);
  const [status, setStatus] = useState("Подготовка локального словаря…");
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState(false);
  const [conflict, setConflict] = useState(false);
  const busy = useRef(false);
  const migrationDeferred = useRef(false);

  function persist(next: LocalRecord): Promise<boolean> {
    setSaving(true);
    // Keep writes in order, even during rapid answers or cloud synchronization.
    const job = queue.current.then(async () => {
      try {
        await writeLocal(user, next, persistedVersion.current);
        persistedVersion.current = next.version;
        if (record.current?.version === next.version) {
          setLocalError(false);
          setSaving(false);
        }
        return true;
      } catch {
        if (record.current?.version === next.version) {
          setLocalError(true);
          setSaving(false);
        }
        return false;
      }
    });
    queue.current = job;
    return job;
  }

  function store(next: Cache, before?: AppData): Promise<boolean> {
    const value: LocalRecord = {
      ...record.current,
      version: crypto.randomUUID(),
      cache: next,
      ...(before ? { before } : {}),
    };
    // Update the in-memory state immediately. If disk saving fails, the
    // user can download these changes and retry without losing the session.
    record.current = value;
    setCache(next);
    return persist(value);
  }

  async function ensurePersisted(): Promise<boolean> {
    await queue.current;
    const current = record.current;
    if (!current || current.version === persistedVersion.current) return true;
    return persist(current);
  }

  async function sync() {
    if (busy.current || migrationDeferred.current) return;
    busy.current = true;
    try {
      if (!initialized.current) {
        try {
          const saved = await initializeLocal(user);
          record.current = saved.record;
          persistedVersion.current = saved.record?.version ?? null;
          legacy.current = saved.legacy;
          setRecovery(saved.recovery);
          setCache(saved.record?.cache ?? null);
          initialized.current = true;
          setLocalError(false);
        } catch {
          setLocalError(true);
          setStatus("Не удалось перенести локальные данные");
          return;
        }
      }

      if (!(await ensurePersisted())) return;
      const remote = await readCloud(user);
      let current = record.current?.cache;
      if (!current) {
        if (remote) {
          if (!(await store({ ...remote, dirty: false }))) return;
        } else {
          const old = legacy.current;
          const hasLegacy =
            !!old &&
            (old.words.length > 0 ||
              old.reviews.length > 0 ||
              (old.grammar?.topics.length ?? 0) > 0 ||
              (old.grammar?.attempts.length ?? 0) > 0);
          if (
            hasLegacy &&
            !window.confirm(
              "Перенести существующий локальный словарь в облако? Отмена сохранит старые данные и отложит перенос.",
            )
          ) {
            migrationDeferred.current = true;
            setStatus("Перенос отложен");
            return;
          }
          if (
            !(await store({
              revision: 0,
              data: hasLegacy && old ? old : empty,
              dirty: true,
            }))
          )
            return;
        }
      }

      // Changes may have arrived while reading the cloud. Never upload
      // something that has not been successfully committed to IndexedDB.
      current = record.current?.cache;
      if (!current || record.current?.version !== persistedVersion.current)
        return;
      if (current.dirty) {
        if ((remote?.revision ?? 0) !== current.revision) {
          // A previous upload may have succeeded before the connection closed.
          // Only acknowledge it when the complete data matches.
          if (remote && sameSnapshot(remote.data, current.data)) {
            if (
              !(await store({
                ...current,
                revision: remote.revision,
                dirty: false,
              }))
            )
              return;
          } else {
            setConflict(true);
            setStatus("Конфликт: изменения сохранены локально");
            return;
          }
        } else {
          const revision = await writeCloud(
            user,
            current.revision,
            current.data,
          );
          const latest = record.current?.cache;
          if (!latest) return;
          if (
            !(await store({
              ...latest,
              revision,
              dirty: latest.data !== current.data,
            }))
          )
            return;
        }
      } else if (remote && remote.revision !== current.revision) {
        if (!(await store({ ...remote, dirty: false }))) return;
      } else if (!remote && current.revision > 0) {
        setConflict(true);
        setStatus("Облачная копия отсутствует. Локальные данные сохранены.");
        return;
      }
      setConflict(false);
      setStatus(
        record.current?.cache?.dirty ? "Ожидает отправки" : "Синхронизировано",
      );
    } catch {
      setStatus("Нет синхронизации — повторим автоматически");
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    void sync();
    const timer = window.setInterval(() => void sync(), 5000);
    const online = () => void sync();
    const visible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [user]);

  function change(
    value: AppData | ((previous: AppData) => AppData),
    preserveBefore = false,
  ): Promise<boolean> {
    const current = record.current?.cache;
    if (!current) return Promise.resolve(false);
    const data = typeof value === "function" ? value(current.data) : value;
    if (current.data === data) return ensurePersisted();
    setStatus("Ожидает отправки");
    return store(
      { ...current, data, dirty: true },
      preserveBefore ? current.data : undefined,
    );
  }

  async function loadRemoteVersion() {
    if (
      busy.current ||
      !window.confirm(
        "Скачать облачную версию? Сначала сохрани локальную копию.",
      )
    )
      return;
    busy.current = true;
    try {
      if (!(await ensurePersisted())) return;
      const original = record.current?.version;
      const remote = await readCloud(user);
      if (record.current?.version !== original) {
        setStatus("Данные изменились. Повтори загрузку облачной версии.");
        return;
      }
      if (remote) {
        if (
          !(await store(
            { ...remote, dirty: false },
            record.current?.cache?.data,
          ))
        )
          return;
        setConflict(false);
        setStatus("Синхронизировано");
      } else {
        setStatus("Облачная копия отсутствует");
      }
    } catch {
      setStatus("Не удалось загрузить облако");
    } finally {
      busy.current = false;
    }
  }

  function downloadLocal() {
    try {
      const current = record.current?.cache?.data ?? readOldAccount(user);
      if (current) exportBackup(current);
      else window.alert("Локальная копия не найдена");
    } catch {
      window.alert(
        "Не удалось прочитать локальную копию. Не удаляй данные приложения.",
      );
    }
  }

  function retry() {
    migrationDeferred.current = false;
    void sync();
  }

  return (
    <>
      <div className="cloud-bar" role="status">
        <span>
          {localError
            ? cache
              ? "Ошибка сохранения на устройстве. Скачай копию, не закрывая приложение."
              : "Не удалось открыть хранилище. Старые данные не удалены."
            : saving
              ? "Сохраняется на устройстве…"
              : status}
        </span>
        <button onClick={retry}>Обновить</button>
        {(conflict || localError) && (
          <button onClick={downloadLocal}>Скачать локальную копию</button>
        )}
        {conflict && (
          <button onClick={() => void loadRemoteVersion()}>
            Загрузить облачную версию
          </button>
        )}
        {recovery && (
          <button onClick={() => exportBackup(recovery)}>
            Скачать старую локальную версию
          </button>
        )}
      </div>
      {cache ? (
        <App
          data={cache.data}
          onDataChange={change}
          getBeforeChange={() => record.current?.before}
        />
      ) : (
        <div className="cloud-login">
          <p>
            {localError
              ? "Словарь не загружен. Повтори попытку."
              : "Загрузка словаря…"}
          </p>
          <button className="secondary-button" onClick={retry}>
            Повторить
          </button>
        </div>
      )}
    </>
  );
}
export default function CloudGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, value) => {
      setSession(value);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  if (!ready) return <div className="cloud-login">Загрузка…</div>;
  if (session) return <Account key={session.user.id} user={session.user.id} />;
  return (
    <div className="cloud-login">
      <div className="brand-icon">PL</div>
      <h1>Mój Polski</h1>
      <p>Вход в личный словарь</p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          setError("");
          try {
            const result = await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            });
            if (result.error)
              setError("Не удалось войти. Проверь почту и пароль.");
          } catch {
            setError("Ошибка подключения");
          } finally {
            setPending(false);
          }
        }}
      >
        <label>
          Email
          <input
            className="field"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Пароль
          <input
            className="field"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="message">{error}</p>}
        <button className="primary-button" disabled={pending}>
          {pending ? "Вход…" : "Войти"}
        </button>
      </form>
    </div>
  );
}
