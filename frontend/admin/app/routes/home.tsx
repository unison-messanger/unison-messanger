import { useEffect, useState, type FormEvent } from "react";
import { AdminLogin } from "../AdminLogin";
import { ApiError, errorText, type AdminClient } from "../api";

export function meta() {
  return [{ title: "Администрирование STREAM" }];
}

type Account = {
  id: string;
  phone: string;
  status: "active" | "blocked" | "unverified";
  admin?: boolean;
  createdAt: string;
};

type Report = {
  id: string;
  reporterId: string;
  targetUserId: string;
  reason: "spam" | "harassment" | "other";
  outcome?: "confirmed" | "dismissed";
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
};

type AuditEvent = {
  id: string;
  source: string;
  action: string;
  actorId?: string;
  targetId?: string;
  createdAt: string;
};

type StatusOverview = {
  checkedAt: string;
  uptimeSeconds: number;
  gateway?: { rssBytes: number; eventLoopUtilization: number; eventLoopWindowMs?: number };
  services: Array<{ service: string; status: "ok" | "unavailable"; durationMs?: number }>;
};

type Section = "accounts" | "reports" | "audit" | "health";
const sections: Record<Section, string> = {
  accounts: "Аккаунты",
  reports: "Жалобы",
  audit: "Журнал событий",
  health: "Состояние сервисов",
};
const statuses = { active: "Активен", blocked: "Заблокирован", unverified: "Не подтверждён" };
const reasons = { spam: "Спам", harassment: "Домогательства", other: "Другое" };
const outcomes = { confirmed: "Подтверждена", dismissed: "Отклонена" };
const auditActions: Record<string, string> = {
  "account.created": "Регистрация",
  "auth.signed_in": "Вход",
  "auth.refreshed": "Обновление сеанса",
  "account.block": "Блокировка аккаунта",
  "account.unblock": "Разблокировка аккаунта",
  "account.delete": "Удаление аккаунта",
  "report.created": "Подана жалоба",
  "report.confirmed": "Жалоба подтверждена",
  "report.dismissed": "Жалоба отклонена",
};

const formatDate = new Intl.DateTimeFormat("ru", { dateStyle: "short", timeStyle: "short" });

function date(value?: string) {
  return value ? formatDate.format(new Date(value)) : "—";
}

function isSessionError(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

function useResource<T>(client: AdminClient, path: string, revision: number, onSessionEnd: () => void) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    setResult({});
    client.request<T>(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ data }); },
      (error) => {
        if (controller.signal.aborted) return;
        if (isSessionError(error)) onSessionEnd();
        else setResult({ error: errorText(error) });
      },
    );
    return () => controller.abort();
  }, [client, path, revision, onSessionEnd]);
  return result;
}

type PanelProps = { client: AdminClient; revision: number; onSessionEnd: () => void };

function usePagination() {
  const [pages, setPages] = useState([""]);
  return {
    cursor: pages.at(-1) ?? "",
    canGoBack: pages.length > 1,
    next: (cursor: string) => setPages((current) => [...current, cursor]),
    back: () => setPages((current) => current.slice(0, -1)),
    reset: () => setPages([""]),
  };
}

function PageButtons({ page, nextCursor }: { page: ReturnType<typeof usePagination>; nextCursor: string }) {
  if (!page.canGoBack && !nextCursor) return null;
  return (
    <div className="actions pagination">
      <button disabled={!page.canGoBack} onClick={page.back}>Назад</button>
      <button disabled={!nextCursor} onClick={() => page.next(nextCursor)}>Далее</button>
    </div>
  );
}

function Loading({ error }: { error?: string }) {
  return error
    ? <p className="error" role="alert">{error}</p>
    : <p role="status">Загрузка…</p>;
}

function AccountsPanel({ client, revision, onSessionEnd, initialQuery }: PanelProps & { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const [updated, setUpdated] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const page = usePagination();
  const search = new URLSearchParams({ q: submitted, cursor: page.cursor });
  const { data, error } = useResource<{ accounts: Account[]; nextCursor: string }>(
    client, `/admin/accounts?${search}`, revision + updated, onSessionEnd,
  );

  function find(event: FormEvent) {
    event.preventDefault();
    page.reset();
    setSubmitted(query.trim());
  }

  async function change(account: Account, action: "block" | "unblock" | "delete") {
    if (action === "delete" && !window.confirm(`Удалить учётную запись ${account.phone} вместе с профилем, контактами и аватарами? Отменить удаление нельзя.`)) return;
    setActionError("");
    setBusy(true);
    try {
      const path = `/admin/accounts/${encodeURIComponent(account.id)}`;
      await client.request(path, action === "delete"
        ? { method: "DELETE" }
        : { method: "PATCH", body: { action } });
    } catch (error) {
      const interrupted = action === "delete" && (!(error instanceof ApiError) || error.status >= 500);
      setActionError(interrupted
        ? "Удаление не подтверждено. Проверьте статус аккаунта в списке. Если аккаунт заблокирован, повторите удаление после восстановления сервиса."
        : errorText(error));
    } finally {
      // Profile cleanup can fail after the account has already been blocked.
      setUpdated((value) => value + 1);
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <form className="search" onSubmit={find}>
        <label htmlFor="account-search">Поиск по номеру или ID</label>
        <input id="account-search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} maxLength={128} />
        <button type="submit">Найти</button>
      </form>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {!data ? <Loading error={error} /> : data.accounts.length === 0 ? <p>Аккаунты не найдены.</p> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Аккаунт</th><th>Статус</th><th>Создан</th><th>Действия</th></tr></thead>
            <tbody>
              {data.accounts.map((account) => (
                <tr key={account.id}>
                  <td><strong>{account.phone}</strong><code>{account.id}</code></td>
                  <td>{statuses[account.status]}{account.admin && <small>Администратор</small>}</td>
                  <td>{date(account.createdAt)}</td>
                  <td>{!account.admin && (
                    <div className="actions">
                      {account.status === "blocked"
                        ? <button disabled={busy} onClick={() => void change(account, "unblock")}>Разблокировать</button>
                        : <button disabled={busy} onClick={() => void change(account, "block")}>Заблокировать</button>}
                      <button className="danger" disabled={busy} onClick={() => void change(account, "delete")}>Удалить</button>
                    </div>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <PageButtons page={page} nextCursor={data.nextCursor} />}
    </section>
  );
}

function ReportsPanel({ client, revision, onSessionEnd, openAccount }: PanelProps & { openAccount: (id: string) => void }) {
  const [pendingOnly, setPendingOnly] = useState(true);
  const [updated, setUpdated] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const page = usePagination();
  const search = new URLSearchParams({ pending: String(pendingOnly), cursor: page.cursor });
  const { data, error } = useResource<{ reports: Report[]; nextCursor: string }>(
    client, `/admin/reports?${search}`, revision + updated, onSessionEnd,
  );

  async function resolve(report: Report, outcome: "confirmed" | "dismissed") {
    setBusy(true);
    setActionError("");
    try {
      await client.request(`/admin/reports/${encodeURIComponent(report.id)}`, {
        method: "PATCH", body: { outcome },
      });
      setUpdated((value) => value + 1);
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <label className="check">
        <input type="checkbox" checked={pendingOnly} onChange={(event) => {
          page.reset();
          setPendingOnly(event.currentTarget.checked);
        }} />
        Только открытые жалобы
      </label>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {!data ? <Loading error={error} /> : data.reports.length === 0 ? <p>Жалоб нет.</p> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Причина</th><th>Заявитель</th><th>Аккаунт</th><th>Решение</th></tr></thead>
            <tbody>
              {data.reports.map((report) => (
                <tr key={report.id}>
                  <td><strong>{reasons[report.reason]}</strong><small>{date(report.createdAt)}</small></td>
                  <td><code>{report.reporterId}</code></td>
                  <td><button onClick={() => openAccount(report.targetUserId)}>{report.targetUserId}</button></td>
                  <td>{report.outcome ? (
                    <><strong>{outcomes[report.outcome]}</strong>
                      <small>{date(report.reviewedAt)}</small>
                      {report.reviewedBy && <code>{report.reviewedBy}</code>}
                    </>
                  ) : (
                    <div className="actions">
                      <button disabled={busy} onClick={() => void resolve(report, "confirmed")}>Подтвердить</button>
                      <button disabled={busy} onClick={() => void resolve(report, "dismissed")}>Отклонить</button>
                    </div>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <PageButtons page={page} nextCursor={data.nextCursor} />}
    </section>
  );
}

function AuditPanel({ client, revision, onSessionEnd }: PanelProps) {
  const page = usePagination();
  const { data, error } = useResource<{ events: AuditEvent[]; nextCursor: string }>(
    client, `/admin/audit?cursor=${encodeURIComponent(page.cursor)}`, revision, onSessionEnd,
  );
  return (
    <section className="panel">
      {!data ? <Loading error={error} /> : data.events.length === 0 ? <p>Записей пока нет.</p> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Время</th><th>Событие</th><th>Участник</th><th>Объект</th></tr></thead>
            <tbody>
              {data.events.map((event) => (
                <tr key={event.id}>
                  <td>{date(event.createdAt)}</td>
                  <td>{auditActions[event.action] || event.action}<small>{event.source}</small></td>
                  <td><code>{event.actorId || "—"}</code></td>
                  <td><code>{event.targetId || "—"}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <PageButtons page={page} nextCursor={data.nextCursor} />}
    </section>
  );
}

function HealthPanel({ client, revision, onSessionEnd }: PanelProps) {
  const { data, error } = useResource<StatusOverview>(client, "/admin/health", revision, onSessionEnd);
  return (
    <section className="panel">
      {!data ? <Loading error={error} /> : (
        <>
          <p>Последняя проверка {date(data.checkedAt)}. Шлюз работает {data.uptimeSeconds} с.</p>
          {data.gateway && (
            <p>
              Память шлюза (RSS) {(data.gateway.rssBytes / 1024 ** 2).toLocaleString("ru", { maximumFractionDigits: 1 })} МиБ.
              {" "}Занятость цикла событий {data.gateway.eventLoopWindowMs
                ? `за последние ${(data.gateway.eventLoopWindowMs / 1000).toLocaleString("ru", { maximumFractionDigits: 1 })} с`
                : "с запуска"} {data.gateway.eventLoopUtilization.toLocaleString("ru", { style: "percent", maximumFractionDigits: 2 })}.
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead><tr><th>Компонент</th><th>Состояние</th><th>Время ответа</th></tr></thead>
              <tbody>
                {data.services.map((service) => (
                  <tr key={service.service}>
                    <td><strong>{service.service}</strong></td>
                    <td><span className={service.status === "ok" ? "ok" : "error"}>
                      {service.status === "ok" ? "В норме" : "Недоступен"}
                    </span></td>
                    <td>{service.durationMs === undefined ? "—" : `${service.durationMs} мс`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default function Home() {
  const [client, setClient] = useState<AdminClient | null>(null);
  const [section, setSection] = useState<Section>("accounts");
  const [initialQuery, setInitialQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [sessionEnd] = useState(() => () => setClient(null));
  const [logoutError, setLogoutError] = useState("");
  const [leaving, setLeaving] = useState(false);

  if (!client) return <AdminLogin onLogin={setClient} />;

  const props = { client, revision, onSessionEnd: sessionEnd };

  function openAccount(id: string) {
    setInitialQuery(id);
    setSection("accounts");
  }

  async function logout() {
    if (!client) return;
    setLeaving(true);
    setLogoutError("");
    try {
      await client.logout();
      sessionEnd();
    } catch (error) {
      setLogoutError(errorText(error));
    } finally {
      setLeaving(false);
    }
  }

  return (
    <main className="dashboard">
      <header className="dashboard-top">
        <p className="brand">STREAM</p>
        <button disabled={leaving} onClick={() => void logout()}>Выйти</button>
      </header>
      {logoutError && <p className="error" role="alert">{logoutError}</p>}
      <nav aria-label="Управление STREAM">
        {(Object.keys(sections) as Section[]).map((key) => (
          <button key={key} aria-current={key === section ? "page" : undefined}
            onClick={() => {
              setSection(key);
              setInitialQuery("");
            }}>{sections[key]}</button>
        ))}
      </nav>
      <div className="section-top">
        <h1>{sections[section]}</h1>
        <button onClick={() => setRevision((value) => value + 1)}>Обновить</button>
      </div>
      {section === "accounts" && <AccountsPanel key={initialQuery} {...props} initialQuery={initialQuery} />}
      {section === "reports" && <ReportsPanel {...props} openAccount={openAccount} />}
      {section === "audit" && <AuditPanel {...props} />}
      {section === "health" && <HealthPanel {...props} />}
    </main>
  );
}
