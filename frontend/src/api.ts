export type Language = "ta" | "en";
export type Service = {
  id: string;
  code: string;
  name: Record<Language, string>;
  note: Record<Language, string>;
  support_level: "guidance_only" | "unverified";
  sources: {
    id: string;
    url: string;
    authority: string;
    retrieved_at: string;
  }[];
};
export type Job = {
  id: string;
  version: number;
  service_id: string;
  expires_at: number;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail = "",
  ) {
    super(String(status));
  }
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const result = await fetch("/api/" + path, {
    ...init,
    signal:
      init.signal ??
      AbortSignal.timeout(path.startsWith("assistant/") ? 22000 : 10000),
    credentials: "same-origin",
  });
  if (!result.ok) {
    // Only our own short 4xx messages are shown; server failures stay private.
    const body =
      result.status < 500 ? await result.json().catch(() => null) : null;
    throw new ApiError(
      result.status,
      typeof body?.detail === "string" ? body.detail : "",
    );
  }
  return result.json();
}
