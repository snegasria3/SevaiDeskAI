import type { CallAccount } from "./calls";
import type { Both } from "./lang";
import type {
  AiMode,
  Answer,
  Evaluation,
  Fields,
  Lang,
  Mime,
  Service,
  ServiceSummary,
  State,
} from "./types";

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

let ownKey = "";
/** Sent only to this app's own server, which uses the key for one request and forgets it. */
export function setKey(key: string) {
  ownKey = key.trim();
}

let server = "";
/** The extension's pages have another address, so they name the server. */
export function setServer(origin: string) {
  server = origin;
}

/** One paid call: what kind, which model, how long and about how much. */
export interface Used {
  op: string;
  model: string;
  ms: number;
  inr: number;
}
let onSignedOut: () => void = () => undefined;
export function listenSignedOut(listener: () => void) {
  onSignedOut = listener;
}
/** Several calls may find the session old at once. It is renewed only once. */
let renewing: Promise<boolean> | null = null;
function renew(): Promise<boolean> {
  renewing ??= api.session().then(
    () => true,
    () => false,
  );
  return renewing.finally(() => (renewing = null));
}
let onUsed: (used: Used[]) => void = () => undefined;
export function listenUsed(listener: typeof onUsed) {
  onUsed = listener;
}

async function request(
  path: string,
  init: RequestInit = {},
  again = true,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.method === "POST") headers.set("X-SevaiDesk", "1");
  if (ownKey) headers.set("X-Sarvam-Key", ownKey);
  let response: Response;
  try {
    response = await fetch(server + "/api" + path, {
      credentials: server ? "include" : "same-origin",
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
    const code = body?.detail?.code ?? "server";
    if (code === "signed_out" && !path.startsWith("/auth/")) {
      if (again && (await renew())) return request(path, init, false);
      onSignedOut();
    }
    throw new ApiError(code);
  }
  const used = response.headers.get("X-Used");
  if (used && path !== "/agent") onUsed(JSON.parse(used) as Used[]);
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
  | "fix"
  | "photo"
  | "sheet"
  | "idcard"
  | "newcard"
  | "print"
  | "white"
  | "cover"
  | "rename"
  | "letter"
  | "biodata"
  | "scan"
  | "merge"
  | "split"
  | "compress"
  | "images"
  | "qr"
  | "age";

export type AgentAction =
  | { type: "open_service"; service_id: string }
  | { type: "set_answer"; question_id: string; value: Answer }
  | { type: "prepare_file"; file_id: string; requirement_id: string }
  | { type: "open_tool"; tool: ToolName; target_kb: number | null }
  | { type: "show_applications"; shelf: "todo" | "sent" | "all" }
  | { type: "read_documents"; file_ids: string[] }
  | { type: "build_package" }
  | { type: "customer_note"; language: string }
  | { type: "hand_to_portal" }
  | { type: "confirm_clear" };

/** What the agent beside a portal's form may ask the browser to do. */
export type DeskAction =
  | { type: "choose_customer"; name_english: string; name_tamil: string }
  | { type: "fill_form" }
  | { type: "check_form" }
  | { type: "submit_form" }
  | { type: "run_job"; name: string }
  | { type: "set_detail"; key: string; value: string }
  | {
      type: "open_official_site";
      url: string;
      service: string;
      label: Both;
    };
export interface DeskSeen {
  did: Exclude<DeskAction["type"], "open_official_site">;
  ok: boolean;
  result?: string;
  filled?: number;
  pages?: number;
  problems?: string[];
}

export type AgentEvent =
  | ({ type: "model" } & Used)
  | {
      type: "tool";
      id: number;
      tool: string;
      status: "running" | "done" | "failed";
      about?: string;
      ms?: number;
    }
  | ({ type: "done" } & AgentResult)
  | { type: "error"; code: string };

export interface Look {
  found: boolean;
  papers: [number, number][][];
  side: "one" | "front" | "back" | "both";
  turns: number;
  kind: string;
  title: string;
  legible: boolean;
  cut_off: boolean;
  fields: Fields;
  /** What another model read on the same page. */
  second?: Fields | null;
}

/** Left, top, right and bottom in 0..1 of the picture. */
type Box4 = [number, number, number, number];

export interface AgentResult {
  reply: string;
  actions: AgentAction[];
  log: { tool: string; ok: boolean }[];
  sources?: Source[];
}
/** The official page behind an answer. */
export interface Source {
  title: string;
  url: string;
  checked: string;
}

export interface OfficialRow {
  department: string;
  name: string;
  days: string;
  application_fee: string;
  service_charge: string;
  documents: string[];
  changed?: boolean;
}

export interface OfficialList {
  live: boolean;
  url: string;
  page_updated: string | null;
  checked_at: string;
  rows: OfficialRow[];
}

export interface OfficialService {
  live: boolean;
  list_url: string;
  page_updated: string | null;
  checked_at: string;
  rows: OfficialRow[];
  sources: {
    id: string;
    state: "same" | "changed" | "unreachable" | "unknown";
  }[];
  /** One for each reviewed fee: whether the page still prints that amount. */
  fees: ("same" | "changed" | "unreachable" | "unknown")[];
  notices: { text: string; url: string }[];
  site: "ok" | "unreachable" | "unknown";
}

export interface Profile {
  id: string;
  name: string;
  centre: string;
  vault_key: string;
}

export const api = {
  accountOptions: async (): Promise<{
    accounts: "cloud" | "device";
    google: boolean;
  }> => (await request("/auth/options")).json(),
  signUp: (b: {
    email: string;
    password: string;
    name: string;
    centre: string;
    phone: string;
    state: string;
  }) => post<{ signed_in: boolean }>("/auth/signup", b),
  signIn: (b: { email: string; password: string }) =>
    post<{ signed_in: boolean }>("/auth/signin", b),
  session: () => post<Profile>("/auth/session", {}),
  signOut: () => post<{ ok: boolean }>("/auth/signout", {}),
  deleteAccount: () => post<{ ok: boolean }>("/auth/delete", {}),
  official: async (): Promise<OfficialList> =>
    (await request("/official")).json(),
  officialService: async (id: string): Promise<OfficialService> =>
    (await request("/official/" + encodeURIComponent(id))).json(),
  /** A draft with marks such as {name}. The browser puts the values in. */
  letter: (
    about: string,
    lang: Lang,
    format: "letter" | "body" | "school-transfer" = "letter",
    signal?: AbortSignal,
  ) => post<{ text: string }>("/letter", { about, lang, format }, signal),
  /** Rings one customer through the operator's own calling agent. */
  call: async (
    account: CallAccount,
    to: string,
    words: string,
    lang: Lang,
  ): Promise<void> => {
    const { org, workspace, agent, connection } = account;
    await request("/call", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Calling-Key": account.key.trim(),
      },
      body: JSON.stringify({
        org: org.trim(),
        workspace: workspace.trim(),
        agent: agent.trim(),
        connection: connection.trim(),
        version: +account.version,
        caller: account.caller.replace(/[\s-]/g, ""),
        to,
        words,
        lang,
      }),
    });
  },
  /** `feeling` is for messages to customers, where the voice can show it. */
  say: async (text: string, lang: string, feeling = "") =>
    (
      await request("/say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang, feeling }),
      })
    ).blob(),
  health: async (): Promise<{ ai: AiMode }> =>
    (await request("/health")).json(),
  services: async (): Promise<{
    categories: { id: string; label_en: string; label_ta: string }[];
    states: State[];
    services: ServiceSummary[];
  }> => (await request("/services")).json(),
  service: async (id: string): Promise<Service> =>
    (await request("/services/" + encodeURIComponent(id))).json(),
  search: (text: string, state: string) =>
    post<{
      services: ServiceSummary[];
      tool: { tool: ToolName; target_kb?: number | null } | null;
    }>("/search", { text, state }),
  evaluate: (
    job: JobFacts & { open_conflicts: number },
    signal?: AbortSignal,
  ) => post<Evaluation>("/evaluate", job, signal),
  /** Follows the agent step by step and returns its final answer. */
  agent: async (
    body: unknown,
    onEvent: (e: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<AgentResult> => {
    const response = await request("/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const reader = response.body!.getReader();
    const text = new TextDecoder();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      rest += text.decode(value, { stream: !done });
      const lines = rest.split("\n");
      rest = lines.pop()!;
      for (const line of done ? [...lines, rest] : lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as AgentEvent;
        if (event.type === "error") throw new ApiError(event.code);
        onEvent(event);
        if (event.type === "done") return event;
      }
      // The connection ended before the agent finished.
      if (done) throw new ApiError("network");
    }
  },
  look: async (page: Blob, signal?: AbortSignal): Promise<Look> =>
    (
      await request("/look?consent=true", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: page,
        signal,
      })
    ).json(),
  /** Two models read the straightened page. */
  read: async (page: Blob, signal?: AbortSignal): Promise<Look> =>
    (
      await request("/read?consent=true", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: page,
        signal,
      })
    ).json(),
  portrait: async (
    picture: Blob,
    signal?: AbortSignal,
  ): Promise<{ photo: Box4 | null; head: Box4 | null; people: number }> =>
    (
      await request("/portrait?consent=true", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: picture,
        signal,
      })
    ).json(),
  tamilName: (name: string) =>
    post<{ name: string }>("/tamil-name", { consent: true, name }),
  judge: (pairs: { id: string; a: string; b: string }[]) =>
    post<{ same: Record<string, number> }>("/judge", { consent: true, pairs }),
  note: (job: JobFacts, language: string) =>
    post<{ text: string; papers: number }>("/note", { ...job, language }),
  match: (
    boxes: { id: number; label: string; section: string; options: string[] }[],
    details: { key: string; name: string }[],
    signal?: AbortSignal,
  ) =>
    post<{ matches: { id: number; key: string; sure: boolean }[] }>(
      "/match",
      { boxes, details },
      signal,
    ),
  desk: (
    turn: {
      text: string;
      lang: Lang;
      state: string;
      form_open: boolean;
      form_title: string;
      customer_chosen: boolean;
      jobs: string[];
      missing_details: { key: string; name: string }[];
      can_write: { key: string; name: string }[];
      seen: DeskSeen[];
    },
    signal?: AbortSignal,
  ) => post<{ reply: string; actions: DeskAction[] }>("/desk", turn, signal),
  checkKey: () => post<{ ok: boolean }>("/key", {}),
  speak: async (job: JobFacts, lang: Lang) =>
    (
      await request("/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...job, lang }),
      })
    ).blob(),
  /**
   * `tidy` gives clean written text for the chat. Orders beside a portal are taken as spoken.
   * `language` is what is spoken most at the counter.
   */
  transcribe: async (
    clip: Blob,
    language: Lang,
    tidy = false,
  ): Promise<string> =>
    (
      await (
        await request(`/transcribe?language=${language}&tidy=${tidy}`, {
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
