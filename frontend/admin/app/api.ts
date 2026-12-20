const gateway = (import.meta.env.VITE_GATEWAY_URL || "http://localhost:4000").replace(/\/$/, "");

export class ApiError extends Error {
  public constructor(public status: number, message: string) {
    super(message);
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: object;
  signal?: AbortSignal;
};

export async function request<T>(path: string, options: RequestOptions = {}, token = ""): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(gateway + path, {
    method: options.method,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
    credentials: "include",
    headers,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new ApiError(response.status, body?.message || "Запрос завершился ошибкой");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Сеанс истёк или код неверен.";
    if (error.status === 403) return "Для этого действия нужны права администратора.";
    if (error.status === 429) return "Подождите минуту перед повторной отправкой кода.";
    if (error.status >= 500) return "Сервис временно недоступен. Повторите запрос позже.";
    return error.message;
  }
  return "Не удалось связаться с сервером.";
}

export type AdminClient = {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
  logout(): Promise<void>;
};

export function createAdminClient(accessToken: string): AdminClient {
  let token = accessToken;
  let renewing: Promise<void> | undefined;
  let loggedOut = false;

  async function renew() {
    if (loggedOut) throw new ApiError(401, "Session expired");
    renewing ??= request<{ accessToken: string }>("/auth/refresh", { method: "POST" })
      .then((data) => { token = data.accessToken; })
      .finally(() => { renewing = undefined; });
    return renewing;
  }

  return {
    async request<T>(path: string, options?: RequestOptions): Promise<T> {
      const attemptedToken = token;
      try {
        return await request<T>(path, options, attemptedToken);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || options?.signal?.aborted) {
          throw error;
        }
        if (token === attemptedToken) await renew();
        if (options?.signal?.aborted) throw new DOMException("Request aborted", "AbortError");
        return request<T>(path, options, token);
      }
    },
    async logout() {
      loggedOut = true;
      await renewing?.catch(() => undefined);
      await request("/auth/logout", { method: "POST" }, token);
    },
  };
}
