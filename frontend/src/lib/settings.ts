import { NO_CALLS, type CallAccount } from "./calls";
import type { Lang } from "./types";

export type AgentModel =
  "sarvam-105b" | "glm5.3-flash" | "gemma4" | "deepseekv4.1-flash-1214";

/** What customers read when the operator gave no name of their own. */
export const CENTRE = "SevaiDesk Center";

export interface Settings {
  lang: Lang;
  theme: "light" | "dark";
  /** The name of the centre and the number customers may call back. */
  centre: string;
  phone: string;
  /** Where the centre is, as "TN". It decides which services and which portal are shown. */
  state: string;
  apiKey: string;
  agentModel: AgentModel;
  /** careful: two models read every page. quick: only the vision model. */
  reading: "careful" | "quick";
  /** Sarvam AI reads the papers that are added. Off means they stay on this computer. */
  readPapers: boolean;
  speak: boolean;
  /** Estimated rupees one case may use before the agent stops. */
  caseLimit: number;
  /** Customers and applications are kept on this computer, encrypted. */
  keepWork: boolean;
  keepDays: number;
  lockMinutes: number;
  /** The operator's own agent for calls to customers. */
  calls: CallAccount;
}

export const DEFAULTS: Settings = {
  lang: "ta",
  theme: "light",
  centre: "",
  phone: "",
  state: "TN",
  apiKey: "",
  agentModel: "sarvam-105b",
  reading: "careful",
  readPapers: true,
  speak: true,
  caseLimit: 25,
  keepWork: true,
  keepDays: 7,
  lockMinutes: 15,
  calls: NO_CALLS,
};

export const MODELS: { id: AgentModel; name: string; price: string }[] = [
  { id: "sarvam-105b", name: "Sarvam 105B", price: "₹10 / ₹25" },
  { id: "glm5.3-flash", name: "GLM 5.3 Flash", price: "₹13.5 / ₹45" },
  {
    id: "deepseekv4.1-flash-1214",
    name: "DeepSeek V4.1 Flash",
    price: "₹14 / ₹55",
  },
  { id: "gemma4", name: "Gemma 4 31B", price: "₹35 / ₹90" },
];
