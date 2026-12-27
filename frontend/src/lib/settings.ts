import type { Lang } from "./types";

export type AgentModel =
  "sarvam-105b" | "glm5.3-flash" | "gemma4" | "deepseekv4.1-flash-1214";

export interface Settings {
  lang: Lang;
  apiKey: string;
  accessCode: string;
  agentModel: AgentModel;
  /** careful: two models read every page. quick: only the vision model. */
  reading: "careful" | "quick";
  /** The operator has the customer's consent as a standing practice. */
  autoRead: boolean;
  speak: boolean;
  /** Estimated rupees one case may use before the agent stops. */
  caseLimit: number;
  saveCases: boolean;
  keepDays: number;
  lockMinutes: number;
}

export const DEFAULTS: Settings = {
  lang: "ta",
  apiKey: "",
  accessCode: "",
  agentModel: "sarvam-105b",
  reading: "careful",
  autoRead: false,
  speak: true,
  caseLimit: 25,
  saveCases: false,
  keepDays: 7,
  lockMinutes: 15,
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
