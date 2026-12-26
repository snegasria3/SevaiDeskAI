import type {
  AiMode,
  Answer,
  Evaluation,
  Fields,
  Lang,
  Mime,
  Service,
  ServiceSummary,
} from "./types";

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

let accessCode = "";
/** Kept in memory only, so closing the tab forgets it. */
export function setAccessCode(code: string) {
  accessCode = code.trim();
}

async function request(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.method === "POST") headers.set("X-SevaiDesk", "1");
  if (accessCode) headers.set("X-Access-Code", accessCode);
  let response: Response;
  try {
    response = await fetch("/api" + path, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError("network");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.detail?.code ?? "server");
  }
  return response;
}

async function post<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  return response.json();
}

export interface FileFacts {
  requirement_id: string;
  mime: Mime;
  bytes: number;
  width: number | null;
  height: number | null;
  pages: number;
  quality_ok: boolean;
}

export interface JobFacts {
  service_id: string;
  answers: Record<string, Answer>;
  files: FileFacts[];
  done: string[];
}

export type ToolName =
  | "photo"
  | "sheet"
  | "idcard"
  | "scan"
  | "merge"
  | "split"
  | "compress"
  | "images";

export type AgentAction =
  | { type: "open_service"; service_id: string }
  | { type: "set_answer"; question_id: string; value: Answer }
  | { type: "prepare_file"; file_id: string; requirement_id: string }
  | { type: "open_tool"; tool: ToolName; target_kb: number | null }
  | { type: "confirm_clear" };

export interface AgentResult {
  reply: string;
  actions: AgentAction[];
  log: { tool: string; ok: boolean }[];
}

export const api = {
  health: async (): Promise<{ ai: AiMode }> =>
    (await request("/health")).json(),
  services: async (): Promise<{
    categories: { id: string; label_en: string; label_ta: string }[];
    services: ServiceSummary[];
  }> => (await request("/services")).json(),
  service: async (id: string): Promise<Service> =>
    (await request("/services/" + encodeURIComponent(id))).json(),
  search: (text: string) =>
    post<{
      services: ServiceSummary[];
      tool: { tool: ToolName; target_kb?: number | null } | null;
    }>("/search", { text }),
  evaluate: (
    job: JobFacts & { open_conflicts: number },
    signal?: AbortSignal,
  ) => post<Evaluation>("/evaluate", job, signal),
  agent: (body: unknown) => post<AgentResult>("/agent", body),
  speak: async (job: JobFacts, lang: Lang) =>
    (
      await request("/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...job, lang }),
      })
    ).blob(),
  transcribe: async (clip: Blob, lang: Lang): Promise<string> =>
    (
      await (
        await request(`/transcribe?language=${lang}-IN`, {
          method: "POST",
          body: clip,
        })
      ).json()
    ).text,
  extract: async (page: Blob, signal?: AbortSignal): Promise<Fields> => {
    const started = await request("/extract?consent=true&language=ta-IN", {
      method: "POST",
      headers: { "Content-Type": page.type },
      body: page,
      signal,
    });
    const { token } = await started.json();
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      const out = await post<{ status: string; fields: Fields | null }>(
        "/extract/result",
        { token },
        signal,
      );
      if (out.status === "completed") return out.fields ?? {};
      if (out.status === "failed") throw new ApiError("provider_unavailable");
    }
    throw new ApiError("provider_timeout");
  },
};
