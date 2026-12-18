// Typed fetch layer over the FastAPI backend. Base is the relative "/api" prefix so the
// same code works in dev (Vite proxies /api → :8001) and behind a single origin in prod.
export function apiUrl(path: string, basePath = import.meta.env.BASE_URL): string {
  const base = basePath.replace(/\/+$/, "");
  return `${base}/api${path.startsWith("/") ? path : `/${path}`}`;
}

// Fields are declared, not constructor parameter properties: tsconfig sets
// erasableSyntaxOnly, which rejects `constructor(readonly status: number)`.
export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type JsonBody = unknown;

async function request<T>(method: string, path: string, body?: JsonBody): Promise<T> {
  // Auth rides the httpOnly session cookie automatically — never add auth headers here.
  const res = await fetch(apiUrl(path), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  // FastAPI reports request-validation failures as 422 with a {detail: [...]} body.
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export class RegistrationSubmitError extends Error {
  code?: string;
  errors: string[];

  constructor(message: string, options?: { code?: string; errors?: string[] }) {
    super(message);
    this.name = "RegistrationSubmitError";
    this.code = options?.code;
    this.errors = options?.errors ?? [];
  }
}

export async function submitRegistrationRequest<T = unknown>(eventIdOrSlug: string, formData: FormData, fallback?: string): Promise<T> {
  const isId = formData.get("consent_locale") === "id";
  const resolvedFallback = fallback ?? (isId ? "Pendaftaran gagal." : "Registration failed.");
  const res = await fetch(apiUrl(`/registrations/${encodeURIComponent(eventIdOrSlug)}`), {
    method: "POST",
    body: formData,
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (res.ok) return body as T;
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") throw new RegistrationSubmitError(detail);
  if (detail && typeof detail === "object") {
    const value = detail as { code?: string; message?: string; missing?: string[]; errors?: string[] };
    if (value.code === "consent_policy_changed") {
      throw new RegistrationSubmitError(value.message || (isId ? "Kebijakan privasi telah diperbarui." : "Policy changed."), { code: value.code });
    }
    const requiredText = isId ? "Wajib diisi" : "This field is required";
    const list = [
      ...(value.missing ?? []).map((field) => `${field}: ${requiredText}`),
      ...(value.errors ?? []),
    ];
    throw new RegistrationSubmitError(list.join(". ") || value.message || resolvedFallback, { errors: list });
  }
  throw new RegistrationSubmitError(resolvedFallback);
}

// The response type is yours to declare: nothing infers across the Python boundary, so a
// TS interface here mirrors the endpoint's Pydantic model by hand — keep the two in sync.
export const apiGet = <T>(path: string) => request<T>("GET", path);
export const apiPost = <T>(path: string, body?: JsonBody) => request<T>("POST", path, body ?? null);
export const apiPut = <T>(path: string, body?: JsonBody) => request<T>("PUT", path, body ?? null);
export const apiPatch = <T>(path: string, body?: JsonBody) =>
  request<T>("PATCH", path, body ?? null);
export const apiDelete = <T>(path: string) => request<T>("DELETE", path);
