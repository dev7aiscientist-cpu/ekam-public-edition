// EKAM — Public Edition server actions.
//
// Accounts are per-visitor (name + email, session token). Everything —
// the key, chats, runs, history, learning — is scoped to the user.
//
// ONE KEY, BEST MODEL PER JOB (founder's direction, 2 Dec 2026 —
// "not only nvidia we want best models"): EKAM Public runs on ONE
// thing — the HOUSE NVIDIA API key (build.nvidia.com / NIM), set once
// by the founder in the server environment (NVIDIA_API_KEY). No visitor
// pastes a key any more (finalise, 9 Dec 2026 — all paste sections
// removed). The key unlocks the whole NVIDIA catalogue. The team is the
// BEST model for each job, picked from the whole catalogue, whatever lab
// made it — NVIDIA's own Nemotron family and the other strong models
// NVIDIA hosts. Model names live only in the server — the chat, the team
// columns and the Adjust seats show capability labels only.
//
// The workspace is a simple chat. Behind it the engine works invisibly
// on the NVIDIA NIM API (https://integrate.api.nvidia.com/v1) with the
// house key: the ONE Brain decides per task whether to DIVIDE, MULTIPLY
// or answer SINGLE (founder's direction, 5 Dec 2026 — bench 9/10; one
// brain does everything, confirmed 9 Dec 2026). The Qwen model divides
// and combines first (founder's pick, 1 Dec 2026 — bench 67/72), the
// vision model sees images, and each capability routes to its chosen
// model — best first — with the flagship family as fallback.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

// ---------------------------------------------------------------------------
// The NVIDIA catalogue — the models EKAM Public is built on. These ids
// and page URLs come from the founder's own catalogue screenshots and
// the task brief, verbatim.
// ---------------------------------------------------------------------------

const NVIDIA_CHAT_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

const FLAGSHIP = "nvidia/nemotron-3-ultra-550b-a55b";
const SUPER_VL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const DEEPSEEK_FLASH = "deepseek-ai/deepseek-v4.1-flash";
const LAGUNA = "poolside/laguna-xs-2.1";
const LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b";
const GLM_FLASH = "z-ai/glm-5.3-flash"; // NOTE: the callable model id uses a DOT (5.3). The build.nvidia.com page URL uses dashes (glm-5-3-flash) — that dashed id 404s on the chat endpoint, which is why the research seat failed on 5 Dec 2026. Do not "fix" this back to dashes.
const STEP5 = "stepfun-ai/step-5-preview";
const FLUX_KLEIN = "black-forest-labs/flux-3-image-klein";
// The 10-model team (founder's pick, 2 Dec 2026 — best model per job,
// any maker, all served by the one NVIDIA key):
const MINIMAX = "minimaxai/minimax-m3.1-flash"; // coding lead
const MISTRAL_LARGE = "mistralai/mistral-large-4-1t-a52b"; // documents lead
const GEMMA4 = "google/gemma-4-31b-it"; // everyday lead
const GPT_OSS = "openai/gpt-oss-20b"; // deep backup
const FLUX_SCHNELL = "black-forest-labs/flux.1-schnell"; // image, fast
const FLUX_DEV = "black-forest-labs/flux.1-dev"; // image, quality
const FLUX2_KLEIN = "black-forest-labs/flux.2-klein-4b"; // image, strong + fast (FLUX.2 Klein 4B — verified on NVIDIA NIM, live-tested 2026-10-17; FLUX 3.1 is NOT served by NVIDIA, so this is the best verified image model not already in the chain)

// The Divider's brain (founder's pick, 1 Dec 2026): Qwen2.5-7B-Instruct —
// bench 67/72 vs Groq gpt-oss-120b 64/72, same 12 tasks and prompt.
// Served by NVIDIA NIM on the visitor's key; if NVIDIA ever stops
// serving it, the Divider falls back to the flagship automatically.
const QWEN_DIVIDER = "qwen/qwen2.5-7b-instruct";

// Neutral route labels used everywhere outside Developer setup (the
// "How this was made" view, the learning record) — never a model name.
const MODEL_ROUTE_LABELS: Record<string, string> = {
  [FLAGSHIP]: "the flagship route",
  [SUPER_VL]: "the vision route",
  [DEEPSEEK_FLASH]: "the reasoning route",
  [LAGUNA]: "the coding backup route",
  [MINIMAX]: "the coding route",
  [MISTRAL_LARGE]: "the documents route",
  [GEMMA4]: "the everyday route",
  [GPT_OSS]: "the backup route",
  [LIGHTNING]: "the fast route",
  [GLM_FLASH]: "the multimodal route",
  [STEP5]: "the experimental flagship route",
  [QWEN_DIVIDER]: "the Qwen route",
  [FLUX_KLEIN]: "the image route",
  [FLUX_SCHNELL]: "the fast image route",
  [FLUX_DEV]: "the quality image route",
  [FLUX2_KLEIN]: "the fast quality image route",
};

function routeLabelFor(model: string): string {
  return MODEL_ROUTE_LABELS[model] ?? "the NVIDIA route";
}

// ---------------------------------------------------------------------------
// The task board — Developer setup's sections. Core sections are the
// seats the chat engine works through; "More NVIDIA powers" are further
// catalogue models the same one key unlocks (presented as catalogue
// powers — the chat engine is not claimed to call them).
// ---------------------------------------------------------------------------

type TaskSection = {
  id: string;
  task: string;
  model: string;
  modelUrl: string;
  group: "core" | "more";
  blurb: string;
};

const TASK_BOARD: TaskSection[] = [
  { id: "brain", task: "The brain — dividing every task", model: QWEN_DIVIDER, modelUrl: "https://build.nvidia.com/settings/api-keys", group: "core", blurb: "EKAM's Divider brain — it splits your ask into parts and combines the specialists' work into one final answer. Bench 67/72, founder's pick." },
  { id: "flagship", task: "Deepest reasoning — the flagship", model: FLAGSHIP, modelUrl: "https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b", group: "core", blurb: "EKAM's deepest mind — the strongest reasoning, and the fallback behind every seat when another model can't answer." },
  { id: "vision", task: "Vision — seeing images & screenshots", model: SUPER_VL, modelUrl: "https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b", group: "core", blurb: "Looks at the photos and screenshots you attach and describes what it sees, so the chat can work with them." },
  { id: "reasoning", task: "Reasoning & maths", model: DEEPSEEK_FLASH, modelUrl: "https://build.nvidia.com/deepseek-ai/deepseek-v4.1-flash", group: "core", blurb: "Deep step-by-step thinking for maths, logic and hard problems." },
  { id: "coding", task: "Coding", model: MINIMAX, modelUrl: "https://build.nvidia.com/minimaxai/minimax-m3.1-flash", group: "core", blurb: "Writes and fixes code — the coding seat's first model, built for long agentic jobs." },
  { id: "fast", task: "Fast replies", model: LIGHTNING, modelUrl: "https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b", group: "core", blurb: "The quick seat — everyday questions answered fast." },
  { id: "multimodal", task: "Fast writing & multimodal chat", model: GLM_FLASH, modelUrl: "https://build.nvidia.com/z-ai/glm-5-3-flash", group: "core", blurb: "Fast, polished writing and a multimodal all-rounder that backs up the vision and chat seats." },
  { id: "experimental", task: "Long research & experimental flagship", model: STEP5, modelUrl: "https://build.nvidia.com/stepfun-ai/step-5-preview", group: "core", blurb: "A preview flagship with a huge context — the long-research seat and the alternate strong mind when the flagship is busy." },
  { id: "image", task: "Image creation & editing", model: FLUX_KLEIN, modelUrl: "https://build.nvidia.com/black-forest-labs/flux-3-image-klein", group: "core", blurb: "The picture seat — ask the chat for an image and this is the model EKAM asks first. If NVIDIA's image endpoint doesn't serve it, the chat says so honestly instead of faking a picture." },
  { id: "image-flux2", task: "Image creation — FLUX.2 Klein", model: FLUX2_KLEIN, modelUrl: "https://build.nvidia.com/black-forest-labs/flux.2-klein-4b", group: "core", blurb: "The FLUX.2 picture route — a strong, fast image model EKAM tries second when the first picture model doesn't serve." },
  { id: "image-fast", task: "Image creation — fast", model: FLUX_SCHNELL, modelUrl: "https://build.nvidia.com/black-forest-labs/flux.1-schnell", group: "core", blurb: "The fast picture route — if the first picture model doesn't serve, EKAM tries this one next." },
  { id: "image-quality", task: "Image creation — quality", model: FLUX_DEV, modelUrl: "https://build.nvidia.com/black-forest-labs/flux.1-dev", group: "core", blurb: "The quality picture route — the last try when the other picture models don't serve." },
  { id: "documents", task: "Documents — reading & explaining", model: MISTRAL_LARGE, modelUrl: "https://build.nvidia.com/mistralai/mistral-large-4-1t-a52b", group: "core", blurb: "Reads documents, tables and long text and explains them clearly — the documents seat's first model." },
  { id: "everyday", task: "Everyday answers", model: GEMMA4, modelUrl: "https://build.nvidia.com/google/gemma-4-31b-it", group: "core", blurb: "The everyday seat — clear, helpful answers to ordinary questions." },
  { id: "translation", task: "Translation", model: "nvidia/riva-translate-4b-instruct-v2", modelUrl: "https://build.nvidia.com/nvidia/riva-translate-4b-instruct-v2", group: "core", blurb: "Translation across 37 languages, for pages, messages and documents." },
  { id: "speech-to-text", task: "Speech to text", model: "nvidia/parakeet-tdt-0.6b", modelUrl: "https://build.nvidia.com/nvidia/parakeet-tdt-0.6b", group: "core", blurb: "Turns spoken audio into text across many languages, with punctuation and timestamps." },
  { id: "text-to-speech", task: "Text to speech", model: "resemble-ai/chatterbox-multilingual-tts", modelUrl: "https://build.nvidia.com/resemble-ai/chatterbox-multilingual-tts", group: "core", blurb: "Natural, expressive voices in 23 languages for anything EKAM writes." },
  { id: "embeddings", task: "Search inside files (embeddings)", model: "nvidia/nemotron-3.5-embed-1b", modelUrl: "https://build.nvidia.com/nvidia/nemotron-3.5-embed-1b", group: "core", blurb: "A 1B multimodal embedding model for text and document-image retrieval in RAG applications — semantic search and retrieval, finding the right passage inside big files and collections." },
  { id: "muse-glimmer", task: "Multimodal reasoning", model: "meta/muse-glimmer-30b", modelUrl: "https://build.nvidia.com/meta/muse-glimmer-30b", group: "more", blurb: "A multimodal reasoning model accepting text and images, with native tool-calling." },
  { id: "kimi-k3", task: "Reasoning flagship", model: "moonshotai/kimi-k3", modelUrl: "https://build.nvidia.com/moonshotai/kimi-k3", group: "more", blurb: "A very large reasoning model with tool calling and image input, unlocked by the same key." },
  { id: "diffusiongemma", task: "Real-time text generation", model: "google/diffusiongemma-26b-a4b-it", modelUrl: "https://build.nvidia.com/google/diffusiongemma-26b-a4b-it", group: "more", blurb: "Diffusion-based text generation for real-time text apps." },
  { id: "nemotron-ocr", task: "Text recognition (OCR)", model: "nvidia/nemotron-ocr-v2", modelUrl: "https://build.nvidia.com/nvidia/nemotron-ocr-v2", group: "more", blurb: "Multilingual end-to-end optical character recognition, tables included." },
  { id: "kumo-tabular", task: "Prediction over tables", model: "nvidia/kumo-tabular", modelUrl: "https://build.nvidia.com/nvidia/kumo-tabular", group: "more", blurb: "Classification and regression over structured tables." },
  { id: "kumo-relational", task: "Prediction over multi-table data", model: "nvidia/kumo-relational", modelUrl: "https://build.nvidia.com/nvidia/kumo-relational", group: "more", blurb: "A relational foundation model for prediction over structured, multi-table data." },
  { id: "body-pose", task: "3D body pose from video", model: "nvidia/3d-body-pose", modelUrl: "https://build.nvidia.com/nvidia/3d-body-pose", group: "more", blurb: "Estimates 3D human body pose and skeleton from video input." },
  { id: "wan-animate", task: "Character animation", model: "wan-ai/wan2.2-animate-2-14b", modelUrl: "https://build.nvidia.com/wan-ai/wan2.2-animate-2-14b", group: "more", blurb: "An end-to-end character animation framework for video." },
  { id: "video-super-res", task: "Video upscaling", model: "nvidia/video-super-resolution-nim", modelUrl: "https://build.nvidia.com/nvidia/video-super-resolution-nim", group: "more", blurb: "Upscales encoded video to higher resolutions." },
  { id: "ising", task: "Quantum & vision analysis", model: "nvidia/ising-calibration-1.5-31b", modelUrl: "https://build.nvidia.com/nvidia/ising-calibration-1.5-31b", group: "more", blurb: "A multimodal vision-language model built for quantum-computing analysis." },
  { id: "qwen-image-edit", task: "Image editing — synthetic to photo", model: "nvidia/qwen-image-edit-nvpcb-ovsl2sl", modelUrl: "https://build.nvidia.com/nvidia/qwen-image-edit-nvpcb-ovsl2sl", group: "more", blurb: "An image-edit model specialised in turning synthetic renders photorealistic." },
  { id: "rerank", task: "Reranking search results", model: "nvidia/nemotron-3.5-rerank-8b", modelUrl: "https://build.nvidia.com/nvidia/nemotron-3.5-rerank-8b", group: "more", blurb: "Scores how relevant each retrieved passage is to the question, so the chat reads the best passages first." },
  { id: "documents-ocr", task: "Documents & tables (OCR)", model: "nvidia/nemotron-parse-2.0", modelUrl: "https://build.nvidia.com/nvidia/nemotron-parse-2.0", group: "more", blurb: "Reads documents and pulls text and tables out of pages and images." },
  { id: "laguna", task: "Coding — deep backup", model: LAGUNA, modelUrl: "https://build.nvidia.com/poolside/laguna-xs-2.1", group: "more", blurb: "Built for long, agentic coding jobs and terminal work that runs and runs — kept as a proven deep backup behind the coding seat." },
  { id: "gpt-oss", task: "Everyday & reasoning — deep backup", model: GPT_OSS, modelUrl: "https://build.nvidia.com/openai/gpt-oss-20b", group: "more", blurb: "A proven open reasoning model, kept as a deep backup behind the everyday and reasoning seats." },
];

// ---------------------------------------------------------------------------
// The elite team — capability seats. Each seat lists the NVIDIA models
// that can serve it, best first; every seat is served through the user's
// one NVIDIA key, and the learning record re-orders proven models.
// ---------------------------------------------------------------------------

type Capability = {
  key: string;
  label: string;
  servedBy: "connection" | "platform" | "image";
  models: string[];
  system: string;
};

const CAPABILITIES: Capability[] = [
  { key: "code", label: "Best for code", servedBy: "connection", models: [MINIMAX, LAGUNA, FLAGSHIP, GPT_OSS], system: "You are a specialist in writing clean, complete code. Return production-ready code with brief explanations." },
  { key: "reasoning", label: "Best for reasoning & maths", servedBy: "connection", models: [DEEPSEEK_FLASH, FLAGSHIP, STEP5, GPT_OSS], system: "You are a specialist in deep reasoning, mathematics and logic. Show clear step-by-step thinking and a verified final answer." },
  { key: "planning", label: "Best for planning", servedBy: "connection", models: [QWEN_DIVIDER, FLAGSHIP, STEP5, LIGHTNING], system: "You are a planning specialist. Turn a goal into a clear, ordered, actionable plan." }, // Divider brain: Qwen first (founder's pick, 1 Dec 2026); the Divider and the combiner both run on this capability's models, falling back to flagship if Qwen errors.
  { key: "data", label: "Best for data & formulas", servedBy: "connection", models: [FLAGSHIP, DEEPSEEK_FLASH, STEP5], system: "You are a data specialist. Return clean, valid structured output (JSON, tables, formulas) exactly in the requested shape." },
  { key: "writing", label: "Best for writing", servedBy: "connection", models: [GLM_FLASH, FLAGSHIP, LIGHTNING], system: "You are a writing specialist. Produce polished, well-structured writing that matches the requested tone. Output ONLY the finished writing — never your thinking, reasoning, draft notes, or meta-commentary about how you wrote it." },
  { key: "research", label: "Best for research summaries", servedBy: "connection", models: [LIGHTNING, GLM_FLASH, FLAGSHIP, STEP5], system: "You are a research specialist. Synthesise, summarise and organise material accurately and clearly." }, // Fast models first (5 Dec 2026: the old order [STEP5, FLAGSHIP, GLM] timed out on every route for M1 — the two flagships are too slow to answer a multiplied part inside 30s, so the fast Lightning + GLM lead and the flagships are the strong backup).
  { key: "documents", label: "Best for documents", servedBy: "connection", models: [MISTRAL_LARGE, FLAGSHIP, SUPER_VL, GLM_FLASH], system: "You are a document specialist. Extract, structure and explain content from documents, tables and text clearly." },
  { key: "translation", label: "Best for translation", servedBy: "connection", models: [FLAGSHIP, GLM_FLASH, LIGHTNING], system: "You are a translation specialist covering many languages including all major Indian languages. Translate faithfully and naturally." },
  { key: "general", label: "Best for everyday questions", servedBy: "connection", models: [GEMMA4, LIGHTNING, FLAGSHIP, GPT_OSS], system: "You are a fast, helpful general assistant. Answer concisely and directly, in your own words. Greet back warmly when the user greets you — never repeat the user's own words back to them." },
  { key: "vision", label: "Best for seeing images", servedBy: "connection", models: [SUPER_VL, GLM_FLASH, FLAGSHIP], system: "You are a vision specialist. Analyse visual material described to you and help with image-related work clearly and helpfully." },
  // Image creation is served by the NVIDIA image seat (the flux models on
  // the task board) — never by the divider's text routes; sendMessage
  // routes an image ask straight to it. Voice still needs the platform.
  { key: "image_creation", label: "Best for creating images", servedBy: "image", models: [FLUX_KLEIN, FLUX2_KLEIN, FLUX_SCHNELL, FLUX_DEV], system: "" },
  { key: "voice", label: "Best for voice & audio", servedBy: "platform", models: [], system: "" },
];

const CAP_BY_KEY = new Map(CAPABILITIES.map((c) => [c.key, c]));
const DIVIDER_KEYS = CAPABILITIES.filter((c) => c.servedBy === "connection").map((c) => c.key);

// Model picker (founder's direction, 2026-12-09 — "like Perplexity have
// select the model to answer … when one model is selected it should only
// answer, it doesn't go to brain, and in that one should be like Brain
// option, after selecting that EKAM work normally"). Brain = EKAM
// normally (the one brain decides Single, Divide or Multiply). Any
// other choice is DIRECT: only that one model is called — no brain, no
// divide/multiply/combine/judge, and no fallback if it fails.
type PickerModel = { id: string; label: string; hint: string; kind: "text" | "image"; vision: boolean };
const PICKER_MODELS: PickerModel[] = [
  { id: FLAGSHIP, label: "Nemotron 3 Ultra", hint: "Deepest reasoning — the flagship", kind: "text", vision: false },
  { id: STEP5, label: "Step 5 Preview", hint: "Long research, experimental flagship", kind: "text", vision: false },
  { id: MISTRAL_LARGE, label: "Mistral Large 4", hint: "Documents and strong all-round work", kind: "text", vision: false },
  { id: MINIMAX, label: "MiniMax M3.1 Flash", hint: "Coding, fast with long memory", kind: "text", vision: false },
  { id: DEEPSEEK_FLASH, label: "DeepSeek V4.1 Flash", hint: "Reasoning and maths", kind: "text", vision: false },
  { id: GLM_FLASH, label: "GLM 5.3 Flash", hint: "Fast writing, can see photos", kind: "text", vision: true },
  { id: SUPER_VL, label: "Nemotron 3.5 Super VL", hint: "Vision — seeing photos and screenshots", kind: "text", vision: true },
  { id: GEMMA4, label: "Gemma 4", hint: "Everyday questions", kind: "text", vision: false },
  { id: LIGHTNING, label: "Nemotron 3.5 Lightning", hint: "Fastest replies", kind: "text", vision: false },
  { id: QWEN_DIVIDER, label: "Qwen2.5 7B Instruct", hint: "Small fast model — the divider mind", kind: "text", vision: false },
  { id: LAGUNA, label: "Laguna XS 2.1", hint: "Coding backup", kind: "text", vision: false },
  { id: GPT_OSS, label: "GPT-OSS 20B", hint: "Compact reasoning backup", kind: "text", vision: false },
  { id: FLUX_KLEIN, label: "FLUX.3 Image Klein", hint: "Picture model — makes images only", kind: "image", vision: false },
  { id: FLUX2_KLEIN, label: "FLUX.2 Klein 4B", hint: "Picture model — strong and fast", kind: "image", vision: false },
  { id: FLUX_SCHNELL, label: "FLUX.1 Schnell", hint: "Picture model — fastest pictures", kind: "image", vision: false },
  { id: FLUX_DEV, label: "FLUX.1 Dev", hint: "Picture model — quality pictures", kind: "image", vision: false },
];
const PICKER_BY_ID = new Map(PICKER_MODELS.map((m) => [m.id, m]));

// ---------------------------------------------------------------------------
// Adjust — the user's talking controls for chat. Per user, persisted, and
// they genuinely govern every reply:
//  - seats: which capability seats are ON. A seat can only be on while
//    the NVIDIA key is connected (platform seats never).
//  - howMany: caps how many parts (specialists) one ask may be split into.
//  - thinking: reasoning/token budget — Light < Standard < Deep.
//  - length: output-length target — Brief < Balanced < Detailed.
// ---------------------------------------------------------------------------

export type ThinkingLevel = "light" | "standard" | "deep";
export type LengthLevel = "brief" | "balanced" | "detailed";
export type AdjustSettings = { seats: string[]; howMany: number; thinking: ThinkingLevel; length: LengthLevel };

const PLAN_HARD_CAP = 5;
const DEFAULT_ADJUST: AdjustSettings = { seats: [...DIVIDER_KEYS], howMany: PLAN_HARD_CAP, thinking: "standard", length: "balanced" };

function normalizeAdjust(raw: { seats?: unknown; howMany?: unknown; thinking?: unknown; length?: unknown } | null | undefined): AdjustSettings {
  const seatsRaw = Array.isArray(raw?.seats) ? raw.seats : [];
  const seats = DIVIDER_KEYS.filter((k) => seatsRaw.includes(k));
  const hm = typeof raw?.howMany === "number" && Number.isFinite(raw.howMany) ? Math.round(raw.howMany) : DEFAULT_ADJUST.howMany;
  return {
    seats,
    howMany: Math.min(DIVIDER_KEYS.length, Math.max(1, hm)),
    thinking: raw?.thinking === "light" || raw?.thinking === "deep" ? raw.thinking : "standard",
    length: raw?.length === "brief" || raw?.length === "detailed" ? raw.length : "balanced",
  };
}

// The part count is a fixed internal cap (PLAN_HARD_CAP): the old
// "How many models 1–10" selector was removed — it is still accepted
// from older clients for compatibility but no longer governs anything.
function partCapFor(s: AdjustSettings): number {
  return Math.max(1, Math.min(PLAN_HARD_CAP, Math.max(1, s.seats.length)));
}

function budgetsFor(s: AdjustSettings): { dividerTokens: number; partTokens: number; combineTokens: number; temperature: number } {
  const partTokens = s.thinking === "light" ? 1000 : s.thinking === "deep" ? 3200 : 1800;
  const combineBase = s.length === "brief" ? 1300 : s.length === "detailed" ? 3800 : 2400;
  const combineTokens = Math.round(combineBase * (s.thinking === "light" ? 0.7 : s.thinking === "deep" ? 1.3 : 1));
  return {
    dividerTokens: s.thinking === "deep" ? 1000 : 800,
    partTokens,
    combineTokens,
    temperature: s.thinking === "deep" ? 0.5 : s.thinking === "light" ? 0.8 : 0.7,
  };
}

function thinkingNote(thinking: ThinkingLevel): string {
  if (thinking === "light") return "Thinking level: LIGHT — think briefly and produce your part directly; do not over-deliberate or show long workings.";
  if (thinking === "deep") return "Thinking level: DEEP — before producing your part, reason carefully step by step, weigh alternatives and check your work for mistakes; then present the part clearly.";
  return "Thinking level: STANDARD — think as much as this part genuinely needs, no more, no less.";
}

function lengthNote(length: LengthLevel): string {
  if (length === "brief") return "Length target: BRIEF — keep your output tight and to the point; include only what the goal needs, nothing extra.";
  if (length === "detailed") return "Length target: DETAILED — be thorough and complete; include the detail, structure and examples that make this genuinely useful.";
  return "Length target: BALANCED — complete and clear, with no padding.";
}

async function loadAdjust(ctx: Ctx, userId: number): Promise<AdjustSettings> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId)).limit(1);
  const row = rows[0];
  if (!row) return { ...DEFAULT_ADJUST, seats: [...DEFAULT_ADJUST.seats] };
  let parsed: unknown = null;
  try { parsed = JSON.parse(row.seatsJson); } catch { parsed = null; }
  return normalizeAdjust({ seats: parsed, howMany: row.howMany, thinking: row.thinking, length: row.length });
}

async function saveAdjustRow(ctx: Ctx, userId: number, s: AdjustSettings): Promise<void> {
  const db = ctx.db<typeof schema>();
  const seatsJson = JSON.stringify(s.seats);
  const existing = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId)).limit(1);
  if (existing[0]) {
    await db
      .update(schema.userSettings)
      .set({ seatsJson, howMany: s.howMany, thinking: s.thinking, length: s.length, updatedAt: new Date() })
      .where(eq(schema.userSettings.userId, userId));
  } else {
    await db.insert(schema.userSettings).values({ userId, seatsJson, howMany: s.howMany, thinking: s.thinking, length: s.length });
  }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function base64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Strict time budgets (ChatGPT's fixes, applied 2026-12-09, mirrored
// from the artifact): brain classification 8s, Qwen division 10s, each
// specialist 35s, synthesis/judge 20s, image 75s, overall request 90s.
// Enforced with AbortController; fallback attempts SHARE their stage
// budget — a second model never restarts the clock. One exception,
// proven live: a SINGLE part is the whole job (no division/synthesis
// spent), so it may use the unused allocation inside the 90s cap.
const BUDGET_MS = {
  brainClassification: 8000,
  division: 10000,
  specialist: 35000,
  synthesis: 20000,
  image: 75000,
  overall: 90000,
} as const;

function remainingMs(deadlineAt: number | undefined): number {
  return deadlineAt == null ? Number.POSITIVE_INFINITY : deadlineAt - Date.now();
}

// Execution log for one run: route, seats/models called, ms per part.
// One JSON line to the server log + summary in "How this was made".
// Never contains the key or the user's message text.
type ExecEntry = { stage: string; seat?: string; model?: string; ms: number; ok: boolean; detail?: string };
type ExecLog = {
  route: string;
  startedAt: number;
  entries: ExecEntry[];
  add: (e: ExecEntry) => void;
  summary: () => string;
  flush: (status: string) => void;
};
function createExecLog(route: string): ExecLog {
  const log: ExecLog = {
    route,
    startedAt: Date.now(),
    entries: [],
    add(e) { log.entries.push(e); },
    summary() {
      const parts = log.entries.map((e) => `${e.stage}${e.seat ? `/${e.seat}` : ""}${e.model ? `/${e.model}` : ""} ${(e.ms / 1000).toFixed(1)}s${e.ok ? "" : " (failed)"}`);
      return `Execution log — route: ${log.route}; total ${((Date.now() - log.startedAt) / 1000).toFixed(1)}s${parts.length ? `; ${parts.join("; ")}` : ""}.`;
    },
    flush(status) {
      console.log(JSON.stringify({ ekamRun: true, route: log.route, status, totalMs: Date.now() - log.startedAt, entries: log.entries }));
    },
  };
  return log;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, deadlineAt?: number, externalSignal?: AbortSignal): Promise<Response> {
  const budget = Math.min(timeoutMs, remainingMs(deadlineAt));
  if (budget <= 250) throw new Error("Time budget for this stage is used up");
  const ctrl = new AbortController();
  if (externalSignal) {
    if (externalSignal.aborted) ctrl.abort();
    else externalSignal.addEventListener("abort", () => ctrl.abort(), { once: true });
  }
  const t = setTimeout(() => ctrl.abort(), budget);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw new Error(`Timed out after ${(budget / 1000).toFixed(1)}s (stage budget)`);
    throw e;
  } finally {
    clearTimeout(t);
  }
}

async function userForToken(ctx: Ctx, token: string | undefined): Promise<{ id: number; name: string; email: string } | null> {
  if (!token) return null;
  const db = ctx.db<typeof schema>();
  const hash = await sha256Hex(token);
  const rows = await db.select().from(schema.sessions).where(eq(schema.sessions.tokenHash, hash)).limit(1);
  const session = rows[0];
  if (!session) return null;
  const userRows = await db.select().from(schema.users).where(eq(schema.users.id, session.userId)).limit(1);
  const user = userRows[0];
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email };
}

type NvidiaConn = { apiKey: string; last4: string };

// ---------------------------------------------------------------------------
// Founder config — the small key/value table the Brain API key section
// uses (server/schema.ts: founderConfig). Two rows, both owner-only:
//   "brain_api_key" — the pasted brain key (value = the key, last4 =
//     its last 4 chars). Never returned to any client.
//   "owner_code" — SHA-256 hash of the owner code that protects the key
//     (value = the hash, last4 = null). The code itself is never stored.
// The table is legacy (retired Founder Setup) and nothing else reads it.
// ---------------------------------------------------------------------------
const FOUNDER_KEY_ROW = "brain_api_key";
const FOUNDER_CODE_ROW = "owner_code";

async function getFounderConfig(ctx: Ctx, key: string): Promise<{ value: string; last4: string | null } | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.founderConfig).where(eq(schema.founderConfig.key, key)).limit(1);
  const row = rows[0];
  if (!row) return null;
  return { value: row.value, last4: row.last4 };
}

async function setFounderConfig(ctx: Ctx, key: string, value: string, last4: string | null): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.founderConfig).where(eq(schema.founderConfig.key, key)).limit(1);
  if (existing[0]) {
    await db.update(schema.founderConfig).set({ value, last4, updatedAt: new Date() }).where(eq(schema.founderConfig.key, key));
  } else {
    await db.insert(schema.founderConfig).values({ key, value, last4 });
  }
}

async function deleteFounderConfig(ctx: Ctx, key: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db.delete(schema.founderConfig).where(eq(schema.founderConfig.key, key));
}

// The HOUSE key: one NVIDIA key, set once by the founder, serves every
// visitor — nobody pastes a key any more, except the founder in the
// Brain API key section. Two places it can live, in this order:
//   1. Pasted in EKAM's own Brain API key section (founder_config row
//      "brain_api_key") — the founder pastes it in the app and the
//      server tests it with one real NVIDIA call before storing it.
//   2. The server environment (Render dashboard → Environment →
//      NVIDIA_API_KEY) — the durable path. Render's free tier has no
//      persistent disk, so a key kept in the database may be wiped on
//      a restart or redeploy; the env var is the only place it survives
//      for sure. A pasted key replaces the env key while it is stored,
//      so the founder should also set the env var for the live site if
//      the pasted key ever disappears.
// Returns null when the founder has not set it anywhere yet.
async function houseConn(ctx: Ctx): Promise<NvidiaConn | null> {
  const pasted = await getFounderConfig(ctx, FOUNDER_KEY_ROW);
  const pastedKey = (pasted?.value ?? "").trim();
  if (pastedKey && !/\s/.test(pastedKey) && pastedKey.length >= 10) {
    return { apiKey: pastedKey, last4: pasted.last4 ?? pastedKey.slice(-4) };
  }
  const key = (process.env.NVIDIA_API_KEY ?? "").trim();
  if (!key || /\s/.test(key) || key.length < 10) return null;
  return { apiKey: key, last4: key.slice(-4) };
}

// The NVIDIA connection for one visitor: their own saved key if they
// ever saved one, otherwise the house key. Rows stored for providers
// removed in the NVIDIA-only rebuild are simply never read — they stay
// inert.
async function nvidiaConnFor(ctx: Ctx, userId: number): Promise<NvidiaConn | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.connections)
    .where(and(eq(schema.connections.userId, userId), eq(schema.connections.provider, "nvidia")))
    .limit(1);
  const row = rows[0];
  if (row) return { apiKey: row.apiKey, last4: row.last4 };
  return houseConn(ctx);
}

// Can this capability seat work at all right now? Text and image seats
// work while the one NVIDIA key is connected; platform seats never yet.
function seatServable(cap: Capability, hasConn: boolean): boolean {
  return cap.servedBy !== "platform" && hasConn;
}

// ---------------------------------------------------------------------------
// NVIDIA NIM calls — one OpenAI-compatible chat shape for every model,
// server-side only. Model ids live here and in the task board; they
// never reach the chat UI.
// ---------------------------------------------------------------------------

type OaiChatResponse = {
  choices?: Array<{ message?: { content?: string | null; reasoning?: string | null; reasoning_content?: string | null } }>;
};

function extractOaiText(json: OaiChatResponse): string {
  const m = json.choices?.[0]?.message;
  const content = typeof m?.content === "string" ? m.content.trim() : "";
  // Never return a model's internal reasoning as its answer. Reasoning
  // models put their thinking in reasoning_content (or reasoning) and
  // the finished answer in content. If content is empty, the model did
  // not produce an answer — returning the thinking here leaked raw
  // chain-of-thought into a reply on 5 Dec 2026 (the Diwali poem came
  // back as reasoning about rhymes instead of the poem). The caller
  // treats an empty answer as a failure and falls back to the next
  // model, which is the honest behaviour.
  return content;
}

async function callNvidiaChat(apiKey: string, model: string, system: string, user: string, opts: { maxTokens: number; temperature: number; timeoutMs: number; deadlineAt?: number; signal?: AbortSignal; images?: Array<{ mimeType: string; dataBase64: string }> }): Promise<string> {
  const userContent =
    opts.images && opts.images.length > 0
      ? [
          { type: "text", text: user },
          ...opts.images.map((img) => ({ type: "image_url", image_url: { url: `data:${img.mimeType};base64,${img.dataBase64}` } })),
        ]
      : user;
  const res = await fetchWithTimeout(NVIDIA_CHAT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
      temperature: opts.temperature,
      max_tokens: opts.maxTokens,
    }),
  }, opts.timeoutMs, opts.deadlineAt, opts.signal);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}${body ? `: ${body.slice(0, 140)}` : ""}`);
  }
  const json = (await res.json()) as OaiChatResponse;
  const text = extractOaiText(json);
  if (!text) throw new Error("Empty response");
  return text;
}

// ONE real test call with a pasted key. The board's law: the test is the
// smallest REAL authenticated chat call against the flagship model —
// never a model-list endpoint, which can answer without enforcing the
// key (the NVIDIA lesson). Success means NVIDIA itself accepted the key
// on a genuine completion; anything else is a refusal and nothing is
// stored. A key test gets a full minute, so a slow first connection
// never produces a false "could not reach".
const TEST_TIMEOUT_MS = 60000;

async function testNvidiaKey(apiKey: string): Promise<Response> {
  return fetchWithTimeout(NVIDIA_CHAT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: FLAGSHIP,
      messages: [{ role: "user", content: "Hi" }],
      max_tokens: 1,
      temperature: 0,
    }),
  }, TEST_TIMEOUT_MS);
}

// ---------------------------------------------------------------------------
// Image generation through NVIDIA's image endpoint for the task board's
// picture model (flux-3-image-klein). NVIDIA serves its image models
// from the genai host; if that endpoint does not serve this model, the
// call throws and the chat says so in one honest line — a picture is
// never faked.
// ---------------------------------------------------------------------------

// Image generation through NVIDIA's image endpoint, with a fallback
// chain: flux-3-image-klein, then FLUX.2 Klein 4B (strong + fast), then
// flux.1-schnell (fast), then flux.1-dev (quality). Each model gets its
// OWN parameters — one shared body 422s on all of them, because the
// models accept different values. Parameter ranges are verified against
// NVIDIA's OWN API reference (docs.api.nvidia.com/nim/reference,
// crawled 5 Dec 2026) plus the live re-test of 5 Dec 2026:
// - flux-3-image-klein: NO aspect_ratio field exists in the API schema
//   at all — sending it (any value, "16/9" or "16:9") 422s with a
//   literal_error. Send width/height instead: only 1024 is supported
//   for each. cfg_scale ≤ 20 (3.5 is the default), steps 1–50 (50 is
//   the default). Source: docs.api.nvidia.com/nim/reference/
//   black-forest-labs-flux-3-image-klein-infer.
// - flux.2-klein-4b: cfg_scale MUST be ≥ 1 (default 1). The API
//   reference page says 0–0, but the live re-test of 5 Dec 2026
//   PROVED cfg_scale 0 is rejected as "below the allowed minimum",
//   and an independent live probe (2026-10-17) confirms guidance
//   ≥ 1, default 1. Trust the live endpoint, not the stale doc.
//   steps 1–4 (4 is the default). width/height only 1024. Source:
//   live 422 + pi-nvidia-nim-provider live probe; API reference
//   docs.api.nvidia.com/nim/reference/black-forest-labs-flux_2-
//   klein-4b-infer (steps/width/height).
// - flux.1-schnell: cfg_scale 0 to 0 (MUST be 0), steps 1–4 (4 is
//   the default), width/height only 1024. Source: docs.api.nvidia.
//   com/nim/reference/black-forest-labs-flux_1-schnell-infer.
// - flux.1-dev: cfg_scale ≤ 9 (3.5 is fine, 5 is the default),
//   steps 5–100 (50 is the default), width/height only 1024.
//   Source: docs.api.nvidia.com/nim/reference/black-forest-labs-
//   flux_1-dev-infer.
// If none serves, the error carries NVIDIA's real reason for each
// route, and the chat says so honestly — a picture is never faked.
type ImageParams = { cfg_scale: number; steps: number; width: number; height: number };
const IMAGE_PARAMS: Record<string, ImageParams> = {
  [FLUX_KLEIN]: { cfg_scale: 3.5, steps: 50, width: 1024, height: 1024 },
  [FLUX2_KLEIN]: { cfg_scale: 1, steps: 4, width: 1024, height: 1024 },
  [FLUX_SCHNELL]: { cfg_scale: 0, steps: 4, width: 1024, height: 1024 },
  [FLUX_DEV]: { cfg_scale: 3.5, steps: 50, width: 1024, height: 1024 },
};

const IMAGE_MODELS: string[] = [FLUX_KLEIN, FLUX2_KLEIN, FLUX_SCHNELL, FLUX_DEV];

// NVIDIA returns a Pydantic-style 422 body, e.g.
// {"detail":[{"type":"literal_error","loc":["body","aspect_ratio"],"msg":"Input should be '9:21', ..."}]}.
// The raw JSON is long and used to be cut mid-way by a blind slice, so
// the user saw a broken fragment. Pull out the first field + message
// so the reason is short and complete.
function shortNvidiaImageError(model: string, status: number, body: string): string {
  try {
    const json = JSON.parse(body) as { detail?: Array<{ loc?: unknown; msg?: unknown }> };
    const d = json.detail?.[0];
    const field = Array.isArray(d?.loc) ? String(d.loc[d.loc.length - 1]) : "";
    const msg = typeof d?.msg === "string" ? d.msg : "";
    if (field || msg) return `${model}: HTTP ${status} — ${field ? `${field}: ` : ""}${msg}`.slice(0, 200);
  } catch {
    // Not JSON — fall through to the raw slice below.
  }
  return `${model}: HTTP ${status}${body ? `: ${body.slice(0, 120)}` : ""}`;
}

// NVIDIA image formats must never be mixed (ChatGPT's fix, verified
// 2026-12-09): ONLY format A — POST https://ai.api.nvidia.com/v1/genai/
// <model> with the per-model body and artifacts[0].base64 response, key
// as Authorization: Bearer. Format B (OpenAI-compatible POST
// /v1/images/generations) probed the same day answered plain
// "404 page not found" on NVIDIA's integrate host, while every genai
// route answered 403 "Authorization failed" to a fake key. B is not
// wired at all. mode/seed are not sent (live FLUX schemas rejected seed
// as an extra input, 7 Dec 2026). Full HTTP body is logged on failure.
const IMAGE_TIMEOUT_MS: Record<string, number> = {
  [FLUX_SCHNELL]: 25000,
  [FLUX2_KLEIN]: 25000,
  [FLUX_KLEIN]: 35000,
  [FLUX_DEV]: 35000,
};

async function generateImageNvidia(apiKey: string, prompt: string, onlyModel?: string, opts?: { deadlineAt?: number; log?: ExecLog }): Promise<{ bytes: Uint8Array; contentType: string; model: string }> {
  const errors: string[] = [];
  const deadlineAt = Math.min(opts?.deadlineAt ?? Number.POSITIVE_INFINITY, Date.now() + BUDGET_MS.image);
  // Model picker direct mode passes onlyModel: ONLY that picture model
  // is tried, never the fallback chain.
  for (const model of onlyModel ? [onlyModel] : IMAGE_MODELS) {
    // Per-model parameters: each model validates its own fields, so a
    // body that is valid for one model 422s on another. Width/height
    // are sent explicitly (only 1024 is supported for every model in
    // this chain). aspect_ratio is NEVER sent — it is not a field in
    // any of these models' API schemas, and sending it 422s. seed is
    // NEVER sent either — NVIDIA's FLUX schemas reject it with
    // "seed: Extra inputs are not permitted" (fixed 7 Dec 2026).
    if (remainingMs(deadlineAt) <= 1000) {
      errors.push(`${model}: image time budget used up before this model was tried`);
      break;
    }
    const params = IMAGE_PARAMS[model] ?? { cfg_scale: 0, steps: 4, width: 1024, height: 1024 };
    const body: Record<string, unknown> = { prompt, cfg_scale: params.cfg_scale, steps: params.steps, width: params.width, height: params.height };
    const imgStarted = Date.now();
    let res: Response;
    try {
      res = await fetchWithTimeout(`https://ai.api.nvidia.com/v1/genai/${model}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
      }, IMAGE_TIMEOUT_MS[model] ?? 30000, deadlineAt);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      opts?.log?.add({ stage: "image", seat: "image_creation", model, ms: Date.now() - imgStarted, ok: false, detail: msg.slice(0, 200) });
      errors.push(`${model}: ${msg}`);
      continue;
    }
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      console.log(JSON.stringify({ ekamImage: true, model, status: res.status, body: bodyText.slice(0, 1000) }));
      opts?.log?.add({ stage: "image", seat: "image_creation", model, ms: Date.now() - imgStarted, ok: false, detail: `HTTP ${res.status}` });
      errors.push(shortNvidiaImageError(model, res.status, bodyText));
      continue;
    }
    try {
      const json = (await res.json()) as {
        image?: string;
        artifacts?: Array<{ base64?: string; mime_type?: string }>;
        images?: Array<{ url?: string; content_type?: string; image?: string }>;
      };
      const b64 = typeof json.image === "string" && json.image ? json.image : json.artifacts?.[0]?.base64 ?? json.images?.[0]?.image;
      if (typeof b64 === "string" && b64) {
        opts?.log?.add({ stage: "image", seat: "image_creation", model, ms: Date.now() - imgStarted, ok: true });
        return { bytes: base64ToBytes(b64), contentType: "image/jpeg", model };
      }
      const url = json.images?.[0]?.url;
      if (url) {
        const imgRes = await fetchWithTimeout(url, { method: "GET" }, 30000);
        if (!imgRes.ok) throw new Error(`The generated image could not be downloaded (HTTP ${imgRes.status})`);
        const bytes = new Uint8Array(await imgRes.arrayBuffer());
        if (bytes.length === 0) throw new Error("The generated image was empty");
        return { bytes, contentType: json.images?.[0]?.content_type || "image/jpeg", model };
      }
      errors.push(`${model}: No image came back from NVIDIA's image endpoint`);
    } catch (e) {
      errors.push(`${model}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(errors.join(" · ").slice(0, 400));
}

// ROUTING PRIORITY (ChatGPT's fix, 2026-12-09, mirrored from the
// artifact) — decided before anything else, in this exact order:
//   1. Explicit code/programming request -> CODE. Never image.
//   2. Explicit image-generation request -> IMAGE.
//   3. Everything else -> the brain classifies it.
// "Make a calculator in HTML" is CODE; "Draw a futuristic calculator"
// is IMAGE; plain "make a calculator" builds a working calculator.
const CODE_INTENT_RE = /\b(html|css|javascript|typescript|python|java|c\+\+|c#|php|ruby|kotlin|swift|sql|code|coding|program|programming|website|web\s*app|webpage|function|script)\b/i;
const EXPLICIT_IMAGE_RE = /\b(gen+e?rat\w*|creat\w*|mak\w*|draw\w*|paint\w*|illustrat\w*|design\w*|render\w*|produc\w*)\b[^.?!]{0,40}\b(images?|pics?|pictures?|photos?|photographs?|paintings?|illustrations?|drawings?|posters?|wallpapers?|artworks?|sketches|logos?|banners?)\b|\b(images?|pics?|pictures?|photos?|posters?|logos?)\b[^.?!]{0,30}\b(gen+e?rat\w*|creat\w*|mak\w*|draw\w*)\b/;
const TEXT_SUBJECT_RE = /\b(list|essay|poem|poetry|story|stories|letter|email|mail|report|summary|summaries|plan|plans|table|song|lyrics|notes?|resume|cv|paragraph|article|blog|caption|quote|joke|names?|slogan|tagline|timetable|schedule|routine|chart|graph|diagram|presentation|slides?|document|pdf|file|spreadsheet|worksheet|questions?|answers?|solution|conclusion|decision|choice|booking|reservation|videos?|movies?|animations?)\b/;
const FUNCTIONAL_SUBJECT_RE = /\b(calculator|timer|stopwatch|clock|converter|to-?do(\s*list)?|quiz|calendar|chatbot|game|notes?\s*app|expense\s*tracker|habit\s*tracker)\b/;

type RouteIntent = "code" | "image" | "other";

function routeIntent(text: string): RouteIntent {
  const t = text.trim().toLowerCase();
  if (!t) return "other";
  if (CODE_INTENT_RE.test(t)) return "code";
  if (EXPLICIT_IMAGE_RE.test(t)) return "image";
  if (/^(an?|the)\s+(image|pic|picture|photo|painting|illustration|drawing|poster|wallpaper|sketch)\b/.test(t)) return "image";
  if (!TEXT_SUBJECT_RE.test(t) && (/^(please\s+)?(can you\s+|could you\s+)?(draw|paint|sketch|illustrate)\b/.test(t) || /\b(draw|paint|sketch|illustrate)\s+me\b/.test(t))) return "image";
  if (/\b(make|build|create|develop)\b/.test(t) && FUNCTIONAL_SUBJECT_RE.test(t)) return "code";
  if (!TEXT_SUBJECT_RE.test(t) && /\b(generate|genereate|generete|create|creat|make|produce|render|design)\w*\b/.test(t) && /\b(a|an|one|me)\b/.test(t)) return "image";
  return "other";
}

function isImageRequest(text: string): boolean {
  return routeIntent(text) === "image";
}

// Does this message ALSO ask for text work alongside the picture? A
// mixed task ("Plan a 2-day Jaipur trip under ₹5000 and make a poster
// image for it") wants words back AND a picture. The text verbs below
// are the signal — a plan, a poem, an explanation, a translation, a
// fix. A bare noun ("make a poster image for my trip") is not text
// work: the trip is just context for the picture. When a message is
// mixed, the text pipeline runs first and the picture is a bonus that
// must never swallow the text (5 Dec 2026: the image error killed the
// whole D1 run, so no trip plan and no mode were ever delivered).
function hasTextWork(text: string): boolean {
  const t = text.trim().toLowerCase();
  return /\b(plan|planning|itinerary|schedule|write|writing|essay|poem|story|explain|list|translate|translation|summarise|summarize|summary|fix|code|analyse|analyze|compare|review|guide|calculate|solve|prepare)\b/.test(t);
}

// ---------------------------------------------------------------------------
// Chat attachments ("+" attach in the composer). Files are stored as
// blobs and kept on the message. Treatment by kind: photos are looked
// at by the NVIDIA vision model, documents are read (text extracted and
// given to the pipeline), other files are acknowledged by name. Nothing
// is ever faked: a photo the vision model could not see, and a document
// with no readable text, are both stated plainly in the reply.
// ---------------------------------------------------------------------------

type AttachmentKind = "image" | "document" | "other";
const TEXT_DOC_MIMES = new Set(["text/plain", "text/markdown", "text/csv", "application/json", "text/html"]);

function attachmentKindOf(mimeType: string, fileName: string): AttachmentKind {
  const m = mimeType.toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m === "application/pdf" || TEXT_DOC_MIMES.has(m) || /\.(pdf|txt|md|csv|json|doc|docx|rtf|odt)$/i.test(fileName)) return "document";
  return "other";
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Best-effort readable text from a PDF: pull text shown by Tj/TJ operators
// in uncompressed streams (the text layer). Returns null when nothing
// readable comes out (e.g. a scanned, image-only PDF) — the caller then
// says so honestly instead of pretending to have read it.
function extractPdfText(bytes: Uint8Array): string | null {
  try {
    const raw = new TextDecoder("latin1").decode(bytes);
    const parts: string[] = [];
    const re = /\((?:\\.|[^\\()])*\)\s*Tj|\[(?:[^\]])*\]\s*TJ/g;
    for (const match of raw.matchAll(re)) {
      if (parts.join(" ").length >= 12000) break;
      const strings = match[0].match(/\((?:\\.|[^\\()])*\)/g) ?? [];
      for (const s of strings) {
        parts.push(s.slice(1, -1).replace(/\\([()\\])/g, "$1").replace(/\\n/g, " "));
      }
    }
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    return text.length >= 40 ? text.slice(0, 12000) : null;
  } catch {
    return null;
  }
}

function extractDocumentText(mimeType: string, bytes: Uint8Array): string | null {
  const m = mimeType.toLowerCase();
  if (TEXT_DOC_MIMES.has(m) || m.startsWith("text/")) {
    try {
      const text = new TextDecoder("utf-8").decode(bytes).trim();
      return text.length > 0 ? text.slice(0, 12000) : null;
    } catch { return null; }
  }
  if (m === "application/pdf") return extractPdfText(bytes);
  return null;
}

// The vision models on the user's NVIDIA key, best first: the Super VL
// model, then the multimodal GLM flash as fallback.
const VISION_MODELS: string[] = [SUPER_VL, GLM_FLASH];

const VISION_PROMPT = (userMessage: string) =>
  `The user attached this photo to a chat message. Their message: "${userMessage || "(no text — just the photo)"}". Describe what is in the photo and note anything relevant to what they asked, so the assistant can discuss it with them.`;

async function describeImage(apiKey: string, mimeType: string, dataBase64: string, userMessage: string): Promise<string | null> {
  const prompt = VISION_PROMPT(userMessage);
  const deadlineAt = Date.now() + BUDGET_MS.specialist;
  for (const model of VISION_MODELS) {
    try {
      const res = await fetchWithTimeout(NVIDIA_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${dataBase64}` } },
          ] }],
          temperature: 0.4,
          max_tokens: 800,
        }),
      }, BUDGET_MS.specialist, deadlineAt);
      if (!res.ok) continue;
      const json = (await res.json()) as OaiChatResponse;
      const text = extractOaiText(json);
      if (text) return text;
    } catch {
      // fall through to the next vision model
    }
  }
  return null;
}

type CallOutcome = { text: string; model: string; latencyMs: number };

// Try the capability's NVIDIA models in order, re-ordered by the user's
// learning record (proven models first: successes, then failures
// avoided, then speed).
async function callWithLearning(
  ctx: Ctx,
  userId: number,
  conn: NvidiaConn,
  cap: Capability,
  system: string,
  user: string,
  opts: { maxTokens: number; temperature: number; timeoutMs: number; deadlineAt?: number; log?: ExecLog; stage?: string; race?: number },
): Promise<CallOutcome> {
  const db = ctx.db<typeof schema>();
  if (cap.models.length === 0) throw new Error("No NVIDIA model can serve this part");
  const stats = await db
    .select()
    .from(schema.learningStats)
    .where(and(eq(schema.learningStats.userId, userId), eq(schema.learningStats.capabilityKey, cap.key)));
  const statByModel = new Map(stats.map((s) => [s.routeClass, s]));
  const scored = cap.models.map((model, idx) => {
    const s = statByModel.get(model);
    return {
      model,
      idx,
      done: s?.done ?? 0,
      failed: s?.failed ?? 0,
      avg: s && s.done > 0 ? s.totalLatencyMs / s.done : Number.POSITIVE_INFINITY,
    };
  });
  scored.sort((a, b) => {
    if (b.done !== a.done) return b.done - a.done;
    if (a.failed !== b.failed) return a.failed - b.failed;
    if (a.avg !== b.avg) return a.avg - b.avg;
    return a.idx - b.idx;
  });

  // One stage deadline shared by every fallback attempt.
  const stageDeadline = Math.min(opts.deadlineAt ?? Number.POSITIVE_INFINITY, Date.now() + opts.timeoutMs);
  const errors: string[] = [];
  let startIndex = 0;
  // Racing (single-part runs): first two models concurrently inside the
  // same budget, first real answer wins, loser aborted.
  if ((opts.race ?? 1) > 1 && scored.length > 1 && remainingMs(stageDeadline) > 1000) {
    const racers = scored.slice(0, Math.min(opts.race!, scored.length));
    startIndex = racers.length;
    const ctrl = new AbortController();
    try {
      const winner = await Promise.any(
        racers.map(async (attempt) => {
          const started = Date.now();
          try {
            const text = await callNvidiaChat(conn.apiKey, attempt.model, system, user, { ...opts, deadlineAt: stageDeadline, signal: ctrl.signal });
            opts.log?.add({ stage: opts.stage ?? cap.key, seat: cap.key, model: attempt.model, ms: Date.now() - started, ok: true, detail: "race winner" });
            return { text, model: attempt.model, latencyMs: Date.now() - started };
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            opts.log?.add({ stage: opts.stage ?? cap.key, seat: cap.key, model: attempt.model, ms: Date.now() - started, ok: false, detail: msg.slice(0, 200) });
            errors.push(`${routeLabelFor(attempt.model)}: ${msg}`);
            throw e;
          }
        }),
      );
      ctrl.abort();
      return winner;
    } catch {
      ctrl.abort();
    }
  }
  for (let i = startIndex; i < scored.length; i++) {
    const attempt = scored[i]!;
    const remaining = remainingMs(stageDeadline);
    if (remaining <= 250) {
      errors.push(`${routeLabelFor(attempt.model)}: stage time budget used up`);
      break;
    }
    const attemptsLeft = scored.length - i;
    const sliceMs = attemptsLeft <= 1 ? remaining : Math.min(remaining, Math.max(5000, Math.floor(remaining * 0.65)));
    const started = Date.now();
    try {
      const text = await callNvidiaChat(conn.apiKey, attempt.model, system, user, { ...opts, timeoutMs: sliceMs, deadlineAt: stageDeadline });
      opts.log?.add({ stage: opts.stage ?? cap.key, seat: cap.key, model: attempt.model, ms: Date.now() - started, ok: true });
      return { text, model: attempt.model, latencyMs: Date.now() - started };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      opts.log?.add({ stage: opts.stage ?? cap.key, seat: cap.key, model: attempt.model, ms: Date.now() - started, ok: false, detail: msg.slice(0, 200) });
      errors.push(`${routeLabelFor(attempt.model)}: ${msg}`);
    }
  }
  throw new Error(errors.join(" · ").slice(0, 400));
}

async function recordLearning(ctx: Ctx, userId: number, capabilityKey: string, model: string, ok: boolean, latencyMs: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.learningStats)
    .where(and(eq(schema.learningStats.userId, userId), eq(schema.learningStats.capabilityKey, capabilityKey), eq(schema.learningStats.routeClass, model)))
    .limit(1);
  const existing = rows[0];
  if (existing) {
    await db
      .update(schema.learningStats)
      .set({
        sent: existing.sent + 1,
        done: existing.done + (ok ? 1 : 0),
        failed: existing.failed + (ok ? 0 : 1),
        totalLatencyMs: existing.totalLatencyMs + (ok ? latencyMs : 0),
      })
      .where(eq(schema.learningStats.id, existing.id));
  } else {
    await db.insert(schema.learningStats).values({
      userId,
      capabilityKey,
      routeClass: model,
      sent: 1,
      done: ok ? 1 : 0,
      failed: ok ? 0 : 1,
      totalLatencyMs: ok ? latencyMs : 0,
    });
  }
}

// ---------------------------------------------------------------------------
// The Divider AI — plan contract, validator, repair, fallback, fast path
// ---------------------------------------------------------------------------

type PlanPart = { capability: string; title: string; instruction: string };
type Plan = { goal: string; parts: PlanPart[] };

function dividerSystem(allowedKeys: string[], cap: number): string {
  return `You are the Divider — the Boss of EKAM, a small elite team of AI specialists. Your ONLY job is to divide a task into parts and assign each part to the one specialist capability it belongs to. You never do any part of the work yourself and you never write the final answer.

Capabilities you may use (exact keys): ${allowedKeys.join(", ")}.

Rules:
- Answer with ONLY a JSON object: {"goal": "<one-line goal>", "parts": [{"capability": "<key>", "title": "<short title>", "instruction": "<self-contained instruction>"}]}
- 1 to ${cap} parts. Each part has exactly ONE capability from the list above — never use a capability that is not listed.
- Each instruction must be self-contained: the specialist sees only the goal line and its own instruction, never the other parts. Include everything that specialist needs.
- Stop parts from colliding: if one part writes the words and another builds the thing, say so in each instruction (e.g. "Do not write any code", "Leave a placeholder for the headline").
- Calculations — maths sums, physics problems, anything with numbers and a formula — go to "reasoning". "code" is only for writing actual code like HTML, CSS, Python, or a program.
- Every part must stand alone: never write "based on the other part", "from the previous part", or "as reported above" in an instruction.
- Do not split what does not need splitting. Simple tasks are exactly ONE part: a single-sentence translation, a short poem, one Python function, a greeting, a simple fact. Give each specialist ONE focused instruction for its part only.
- No text outside the JSON object.`;
}

function validatePlan(raw: unknown, allowedKeys: string[], cap: number): Plan | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as { goal?: unknown; parts?: unknown };
  if (typeof obj.goal !== "string" || !obj.goal.trim()) return null;
  if (!Array.isArray(obj.parts) || obj.parts.length < 1 || obj.parts.length > cap) return null;
  const allowed = new Set(allowedKeys);
  const parts: PlanPart[] = [];
  for (const p of obj.parts) {
    if (typeof p !== "object" || p === null) return null;
    const part = p as { capability?: unknown; title?: unknown; instruction?: unknown };
    if (typeof part.capability !== "string" || !allowed.has(part.capability)) return null;
    if (typeof part.instruction !== "string" || !part.instruction.trim()) return null;
    parts.push({
      capability: part.capability,
      title: typeof part.title === "string" && part.title.trim() ? part.title.trim().slice(0, 80) : "Part",
      instruction: part.instruction.trim(),
    });
  }
  return { goal: obj.goal.trim().slice(0, 300), parts };
}

function parsePlanText(text: string, allowedKeys: string[], cap: number): Plan | null {
  let cleaned = text.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence?.[1]) cleaned = fence[1].trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) cleaned = cleaned.slice(start, end + 1);
  try {
    return validatePlan(JSON.parse(cleaned), allowedKeys, cap);
  } catch {
    return null;
  }
}

// Fast path: a simple message is answered directly, with no divider call
// at all. Short single-intent messages go straight to the one seat that
// fits; anything project-sized divides properly.
function fastPathPlan(task: string, allowedKeys: string[]): Plan | null {
  const t = task.trim();
  const lower = t.toLowerCase();
  // Routing priority 1: explicit code -> code seat SINGLE, never image,
  // never divided. Web-shaped asks get complete single-file HTML.
  if (routeIntent(t) === "code" && allowedKeys.includes("code")) {
    const webShaped = /\b(html|css|javascript|website|web\s*app|webpage|calculator|timer|stopwatch|clock|converter|to-?do|quiz|calendar|chatbot|game)\b/i.test(t);
    return {
      goal: t.slice(0, 300),
      parts: [{
        capability: "code",
        title: "Write the code",
        instruction: webShaped
          ? `${t}\n\nReturn ONE complete, working single-file HTML document (inline CSS and JavaScript, no external files) in a fenced html code block, so it can be previewed and used immediately. Make it fully functional, not a picture or a mock-up. Keep the code compact and put no explanation outside the code block.`
          : `${t}\n\nReturn complete, working code with a brief explanation.`,
      }],
    };
  }
  if (t.length > 220) return null;
  if (/\b(poem|haiku|shayari)\b/.test(lower) && allowedKeys.includes("writing")) {
    return { goal: t, parts: [{ capability: "writing", title: "Write it", instruction: t }] };
  }
  const patterns: Array<{ re: RegExp; capability: string; title: string }> = [
    { re: /^(translate|translation of)\b/, capability: "translation", title: "Translate" },
    { re: /\btranslate\b.*\b(to|into)\b/, capability: "translation", title: "Translate" },
    { re: /^(summarise|summarize|summary of)\b/, capability: "research", title: "Summarise" },
    { re: /^(explain|what is|what are|who is|define)\b/, capability: "general", title: "Answer" },
  ];
  for (const p of patterns) {
    if (p.re.test(lower)) {
      if (!allowedKeys.includes(p.capability)) return null;
      return { goal: t, parts: [{ capability: p.capability, title: p.title, instruction: t }] };
    }
  }
  // A short, plainly single ask: one everyday answer, straight from the
  // fast seat for everyday questions.
  if (t.length <= 140 && !/\b(and also|as well as|plus a|build|create|design|develop|website|app|plan for)\b/.test(lower)) {
    const capKey = allowedKeys.includes("general") ? "general" : null;
    if (capKey) return { goal: t, parts: [{ capability: capKey, title: "Answer", instruction: t }] };
  }
  return null;
}

const DIVIDER_CAP: Capability = CAP_BY_KEY.get("planning") ?? CAPABILITIES[0]!;

async function divideTask(ctx: Ctx, userId: number, conn: NvidiaConn, task: string, settings: AdjustSettings, opts?: { deadlineAt?: number; log?: ExecLog; routeText?: string }): Promise<{ plan: Plan; note: string }> {
  const allowedKeys = settings.seats;
  const cap = partCapFor(settings);
  const budgets = budgetsFor(settings);
  const system = dividerSystem(allowedKeys, cap);
  const routeText = opts?.routeText ?? task;

  const fast = fastPathPlan(routeText, allowedKeys);
  if (fast) {
    if (routeText !== task && fast.parts[0]) fast.parts[0].instruction = `${task}\n\n${fast.parts[0].instruction}`;
    return { plan: fast, note: routeIntent(routeText) === "code" ? "Explicit code request routed to the code seat (never image) — answered directly, no division." : "Simple message — answered directly by the best seat, no division needed." };
  }

  // Qwen division: hard 10s budget shared by first call, fallbacks and
  // repair. On timeout the task goes SINGLE to one specialist instead
  // of hanging (the tea-stall fix).
  const divisionDeadline = Math.min(opts?.deadlineAt ?? Number.POSITIVE_INFINITY, Date.now() + BUDGET_MS.division);
  const fallbackSingle = (why: string): { plan: Plan; note: string } => {
    const fallbackKey = allowedKeys.includes("general") ? "general" : allowedKeys[0]!;
    return {
      plan: { goal: task.slice(0, 300), parts: [{ capability: fallbackKey, title: "Complete the task", instruction: task }] },
      note: `SINGLE (safe fallback) — ${why}, so the whole task went to one specialist that is switched on.`,
    };
  };
  let first: CallOutcome;
  try {
    first = await callWithLearning(ctx, userId, conn, DIVIDER_CAP, system, `Task to divide:\n\n${task}`, {
      maxTokens: budgets.dividerTokens,
      temperature: 0.3,
      timeoutMs: BUDGET_MS.division,
      deadlineAt: divisionDeadline,
      log: opts?.log,
      stage: "division",
    });
  } catch {
    return fallbackSingle(`the Divider did not decide within its ${BUDGET_MS.division / 1000}s division budget`);
  }
  const plan = parsePlanText(first.text, allowedKeys, cap);
  if (plan) return { plan, note: `Divided by the Divider AI via ${routeLabelFor(first.model)} in ${(first.latencyMs / 1000).toFixed(1)}s.` };

  if (remainingMs(divisionDeadline) <= 1500) return fallbackSingle("the divider's plan failed validation and the division budget was used up");
  let repair: CallOutcome;
  try {
    repair = await callWithLearning(
      ctx,
      userId,
      conn,
      DIVIDER_CAP,
      system,
      `Task to divide:\n\n${task}\n\nYour previous answer was not valid — it may have used a capability that is switched off, or more parts than allowed. Answer again with ONLY the JSON object in the exact contract: {"goal": "...", "parts": [{"capability": "<one of: ${allowedKeys.join(", ")}>", "title": "...", "instruction": "..."}]} with 1-${cap} parts.`,
      { maxTokens: budgets.dividerTokens, temperature: 0.2, timeoutMs: BUDGET_MS.division, deadlineAt: divisionDeadline, log: opts?.log, stage: "division-repair" },
    );
  } catch {
    return fallbackSingle(`the divider's plan repair did not finish within its ${BUDGET_MS.division / 1000}s division budget`);
  }
  const repaired = parsePlanText(repair.text, allowedKeys, cap);
  if (repaired) return { plan: repaired, note: `Divided by the Divider AI via ${routeLabelFor(repair.model)} in ${(repair.latencyMs / 1000).toFixed(1)}s (plan repaired once by the validator).` };

  return fallbackSingle("the divider's plan failed validation twice");
}

// ---------------------------------------------------------------------------
// The ONE Brain — one brain that decides, per task, whether EKAM should
// DIVIDE the work or MULTIPLY it (founder's direction, 5 Dec 2026).
// ONE single brain, not two: the flagship (Nemotron 3 Ultra) is both the
// mode-decider and the judge. Qwen keeps dividing when the mode is
// DIVIDE. The ONE Brain runs on the visitor's key through the same
// callWithLearning helper as everything else — no keys or endpoints
// are hardcoded here.
// ---------------------------------------------------------------------------

type OneBrainMode = "MULTIPLY" | "DIVIDE" | "SINGLE";

type OneBrainDecision = { mode: OneBrainMode; capability: string | null; reason: string };

// The ONE Brain's seat: the flagship only. Its learning record is never
// written (the mode and judge calls are internal brain calls, not
// specialist parts), so the flagship is always the model that answers.
const ONE_BRAIN_CAP: Capability = {
  key: "one_brain",
  label: "ONE Brain — divide or multiply",
  servedBy: "connection",
  models: [FLAGSHIP],
  system: "",
};

function oneBrainSystem(allowedKeys: string[]): string {
  const capList = allowedKeys
    .map((k) => {
      const c = CAP_BY_KEY.get(k);
      return c ? `${k} (${c.label})` : k;
    })
    .join(", ");
  return `You are the ONE Brain of EKAM, a small elite team of AI specialists. Your ONLY job is to decide, for one task, how EKAM should work on it. You never do any part of the work yourself and you never write the final answer.

Capabilities the task may belong to: ${capList}.

Decide exactly ONE mode:
- MULTIPLY — this is ONE question whose answer matters most, so the SAME part should go to several models and the best answer picked. Use it when the user asks for the BEST, or the question is tricky with one checkable answer, or the decision is high-stakes.
- DIVIDE — the task splits into DIFFERENT jobs for different specialists.
- SINGLE — one trivial ask, one model is enough: a greeting, a simple fact, one small job. Never MULTIPLY a greeting or a simple fact.

Rules:
- Answer with ONLY a JSON object: {"mode": "<MULTIPLY or DIVIDE or SINGLE>", "capability": "<one capability key from the list above, or null>", "reason": "<one short sentence>"}
- "capability" is the ONE capability the task belongs to when the mode is MULTIPLY or SINGLE. When the mode is DIVIDE, set "capability" to null — the Divider will split the task itself.
- A tricky question with one checkable answer is MULTIPLY, not DIVIDE, even if working it out has steps — the answer is one thing and it must be right.
- A question that needs a CALCULATION or a worked-out answer with ONE exact right answer is MULTIPLY, not SINGLE — even if the arithmetic looks simple. A wrong number is a real failure, so send it to several models and pick the right one. Example: a train-speed or distance problem is MULTIPLY, not SINGLE.
- If the user asks for the BEST way, BEST answer, or BEST option — or the decision affects their future (exams, career, money) — it is MULTIPLY, never SINGLE. A "best" question is high-stakes by definition. Example: "the best way to prepare for JEE in 60 days" is MULTIPLY.
- A task with two distinct STEPS is DIVIDE, not SINGLE — even if it ends in one output. If one specialist must examine or analyse something first and a different specialist must fix, change, or build it after, that is DIVIDE. Example: "Look at this code, find the bug, then fix it" is DIVIDE (diagnose, then fix).
- A trivial fact is SINGLE, not MULTIPLY, even to be safe. A greeting is SINGLE. A single small translation is SINGLE.
- A task that asks for TWO different outputs is DIVIDE, not SINGLE — even when it looks like one sentence. The two outputs are different jobs for different specialists. In particular: write something in one language AND translate or convert it into another language is DIVIDE (writing, then translation). Example: "Write a Hindi poem about Diwali and translate it into English" is DIVIDE, not SINGLE.
- When in doubt between MULTIPLY and SINGLE, ask: does a wrong answer matter? If a wrong number, a wrong best pick, or a wrong fix would matter, choose MULTIPLY. Only choose SINGLE when a wrong answer would not matter — a greeting, a fact you could look up, one small job with no stakes.
- No text outside the JSON object.`;
}

function validateMode(raw: unknown, allowedKeys: string[]): OneBrainDecision | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as { mode?: unknown; capability?: unknown; reason?: unknown };
  const mode = typeof obj.mode === "string" ? obj.mode.trim().toUpperCase() : "";
  if (mode !== "MULTIPLY" && mode !== "DIVIDE" && mode !== "SINGLE") return null;
  let capability: string | null = null;
  if (mode === "DIVIDE") {
    capability = null;
  } else {
    if (typeof obj.capability !== "string" || !allowedKeys.includes(obj.capability)) return null;
    capability = obj.capability;
  }
  return {
    mode,
    capability,
    reason: typeof obj.reason === "string" && obj.reason.trim() ? obj.reason.trim().slice(0, 200) : "",
  };
}

function parseModeText(text: string, allowedKeys: string[]): OneBrainDecision | null {
  let cleaned = text.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence?.[1]) cleaned = fence[1].trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) cleaned = cleaned.slice(start, end + 1);
  try {
    return validateMode(JSON.parse(cleaned), allowedKeys);
  } catch {
    return null;
  }
}

async function decideOneBrainMode(
  ctx: Ctx,
  userId: number,
  conn: NvidiaConn,
  task: string,
  settings: AdjustSettings,
  exec?: { deadlineAt?: number; log?: ExecLog },
): Promise<{ decision: OneBrainDecision; note: string }> {
  const allowedKeys = settings.seats;
  const system = oneBrainSystem(allowedKeys);
  const user = `Task to decide:\n\n${task}`;
  // Brain classification: hard 8s budget shared by decision + repair.
  const classDeadline = Math.min(exec?.deadlineAt ?? Number.POSITIVE_INFINITY, Date.now() + BUDGET_MS.brainClassification);
  const opts = { maxTokens: 300, temperature: 0.2, timeoutMs: BUDGET_MS.brainClassification, deadlineAt: classDeadline, log: exec?.log, stage: "brain-classification" };

  const first = await callWithLearning(ctx, userId, conn, ONE_BRAIN_CAP, system, user, opts).catch(() => null);
  if (first) {
    const decision = parseModeText(first.text, allowedKeys);
    if (decision) {
      return {
        decision,
        note: `ONE Brain via ${routeLabelFor(first.model)} in ${(first.latencyMs / 1000).toFixed(1)}s: ${decision.mode}${decision.reason ? ` — ${decision.reason}` : ""}.`,
      };
    }
  }

  const repair = remainingMs(classDeadline) <= 1500 ? null : await callWithLearning(
    ctx,
    userId,
    conn,
    ONE_BRAIN_CAP,
    system,
    `${user}\n\nYour previous answer was not valid. Answer again with ONLY the JSON object in the exact contract: {"mode": "<MULTIPLY or DIVIDE or SINGLE>", "capability": "<one of: ${allowedKeys.join(", ")}> or null>", "reason": "<one short sentence>"}. For DIVIDE, capability is null.`,
    { ...opts, temperature: 0.1 },
  ).catch(() => null);
  if (repair) {
    const repaired = parseModeText(repair.text, allowedKeys);
    if (repaired) {
      return {
        decision: repaired,
        note: `ONE Brain via ${routeLabelFor(repair.model)} in ${(repair.latencyMs / 1000).toFixed(1)}s: ${repaired.mode}${repaired.reason ? ` — ${repaired.reason}` : ""} (decision repaired once by the validator).`,
      };
    }
  }

  // Safe fallback: DIVIDE — the current behaviour. Qwen divides as today.
  return {
    decision: { mode: "DIVIDE", capability: null, reason: "" },
    note: "The ONE Brain's decision could not be read, so EKAM divided the task as usual.",
  };
}

const JUDGE_SYSTEM = `You are the ONE Brain of EKAM, judging answers. Several models answered the SAME question. Pick the single best answer. Judge on correctness first, then completeness, then clarity. Do not invent anything and do not change the wording of the answer you pick.

Answer with ONLY a JSON object: {"best": <the number of the best answer>, "why": "<one short sentence>"}.
No text outside the JSON object.`;

function validateJudge(raw: unknown, count: number): { best: number; why: string } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as { best?: unknown; why?: unknown };
  const best = typeof obj.best === "number" && Number.isInteger(obj.best) ? obj.best : -1;
  if (best < 1 || best > count) return null;
  return { best, why: typeof obj.why === "string" ? obj.why.trim().slice(0, 200) : "" };
}

function parseJudgeText(text: string, count: number): { best: number; why: string } | null {
  let cleaned = text.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence?.[1]) cleaned = fence[1].trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) cleaned = cleaned.slice(start, end + 1);
  try {
    return validateJudge(JSON.parse(cleaned), count);
  } catch {
    return null;
  }
}

async function judgeMultiply(
  ctx: Ctx,
  userId: number,
  conn: NvidiaConn,
  task: string,
  candidates: Array<{ model: string; output: string }>,
  settings: AdjustSettings,
  exec?: { deadlineAt?: number; log?: ExecLog },
): Promise<{ bestIndex: number; note: string }> {
  const numbered = candidates.map((c, i) => `--- Answer ${i + 1} ---\n${c.output}`).join("\n\n");
  const user = `Question:\n${task}\n\nCandidate answers:\n\n${numbered}\n\nPick the single best answer.`;
  const judgeDeadline = Math.min(exec?.deadlineAt ?? Number.POSITIVE_INFINITY, Date.now() + BUDGET_MS.synthesis);
  const opts = { maxTokens: 300, temperature: 0.2, timeoutMs: BUDGET_MS.synthesis, deadlineAt: judgeDeadline, log: exec?.log, stage: "judge" };

  const first = await callWithLearning(ctx, userId, conn, ONE_BRAIN_CAP, JUDGE_SYSTEM, user, opts).catch(() => null);
  if (first) {
    const picked = parseJudgeText(first.text, candidates.length);
    if (picked) {
      return {
        bestIndex: picked.best - 1,
        note: `ONE Brain judged ${candidates.length} answers via ${routeLabelFor(first.model)} in ${(first.latencyMs / 1000).toFixed(1)}s and picked answer ${picked.best}${picked.why ? ` — ${picked.why}` : ""}.`,
      };
    }
  }

  const repair = remainingMs(judgeDeadline) <= 1500 ? null : await callWithLearning(
    ctx,
    userId,
    conn,
    ONE_BRAIN_CAP,
    JUDGE_SYSTEM,
    `${user}\n\nYour previous answer was not valid. Answer again with ONLY the JSON object in the exact contract: {"best": <a number from 1 to ${candidates.length}>, "why": "<one short sentence>"}.`,
    { ...opts, temperature: 0.1 },
  ).catch(() => null);
  if (repair) {
    const repaired = parseJudgeText(repair.text, candidates.length);
    if (repaired) {
      return {
        bestIndex: repaired.best - 1,
        note: `ONE Brain judged ${candidates.length} answers via ${routeLabelFor(repair.model)} in ${(repair.latencyMs / 1000).toFixed(1)}s and picked answer ${repaired.best}${repaired.why ? ` — ${repaired.why}` : ""} (judgement repaired once by the validator).`,
      };
    }
  }

  // Safe fallback: the first candidate — the best-first model's answer.
  return {
    bestIndex: 0,
    note: `The ONE Brain's judgement could not be read, so EKAM used the first answer (${routeLabelFor(candidates[0]!.model)}).`,
  };
}

// How many models the SAME part is sent to when the ONE Brain says
// MULTIPLY. Three gives the judge a real choice without tripling the
// wait; the capability's own list is best-first, so the first three
// are its best three.
const MULTIPLY_COUNT = 3;

async function multiplyPart(
  ctx: Ctx,
  userId: number,
  conn: NvidiaConn,
  cap: Capability,
  goal: string,
  instruction: string,
  attachmentContext: string,
  settings: AdjustSettings,
  exec?: { deadlineAt?: number; log?: ExecLog },
): Promise<{ text: string; model: string; latencyMs: number; note: string; tried: number; succeeded: number }> {
  const budgets = budgetsFor(settings);
  const models = cap.models.slice(0, MULTIPLY_COUNT);
  const userMsg = `${instruction.trim() === goal.trim() ? goal : `Goal: ${goal}\n\nYour part: ${instruction}`}${attachmentContext ? `\n\nMaterial the user attached to this message (read by the system from their files — use what applies to your part):\n${attachmentContext.slice(0, 6000)}` : ""}\n\n${thinkingNote(settings.thinking)}\n${lengthNote(settings.length)}`;

  // Concurrent attempts, each inside the 35s specialist budget,
  // collected with allSettled — one failure never kills the others.
  const settled = await Promise.allSettled(
    models.map(async (model) => {
      const started = Date.now();
      try {
        const text = await callNvidiaChat(conn.apiKey, model, cap.system, userMsg, {
          maxTokens: budgets.partTokens,
          temperature: budgets.temperature,
          timeoutMs: BUDGET_MS.specialist,
          deadlineAt: exec?.deadlineAt,
        });
        const latencyMs = Date.now() - started;
        exec?.log?.add({ stage: "multiply", seat: cap.key, model, ms: latencyMs, ok: true });
        await recordLearning(ctx, userId, cap.key, model, true, latencyMs);
        return { model, output: text, latencyMs };
      } catch (e) {
        exec?.log?.add({ stage: "multiply", seat: cap.key, model, ms: Date.now() - started, ok: false, detail: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
        await recordLearning(ctx, userId, cap.key, model, false, 0);
        return null;
      }
    }),
  );
  const candidates = settled.map((r) => (r.status === "fulfilled" ? r.value : null));
  const done = candidates.filter((c): c is { model: string; output: string; latencyMs: number } => c !== null);
  if (done.length === 0) {
    throw new Error("Every model failed to answer the multiplied part.");
  }
  if (done.length === 1) {
    return {
      text: done[0]!.output,
      model: done[0]!.model,
      latencyMs: done[0]!.latencyMs,
      note: `ONE Brain sent this part to ${models.length} models, but only ${routeLabelFor(done[0]!.model)} answered, so its answer stands.`,
      tried: models.length,
      succeeded: 1,
    };
  }
  const judged = await judgeMultiply(ctx, userId, conn, instruction, done.map((d) => ({ model: d.model, output: d.output })), settings, exec);
  const winner = done[judged.bestIndex]!;
  return {
    text: winner.output,
    model: winner.model,
    latencyMs: winner.latencyMs,
    note: `ONE Brain sent this part to ${done.length} models and judged the best answer. ${judged.note}`,
    tried: models.length,
    succeeded: done.length,
  };
}

const COMBINE_SYSTEM = `You are the Divider of EKAM, finishing a job you divided. Specialists have each completed one part of the task. Weave their parts into ONE final result for the user: complete, well-structured, no part boundaries showing, no mention of parts, specialists, routes or process. If a part failed, work gracefully with what exists and do not invent what is missing. Never include any model's internal reasoning, thinking, draft notes, or meta-commentary in the final result — only the finished work the user asked for.`;

async function combineParts(ctx: Ctx, userId: number, conn: NvidiaConn, task: string, plan: Plan, parts: Array<{ capabilityLabel: string; title: string; output: string | null }>, settings: AdjustSettings, exec?: { deadlineAt?: number; log?: ExecLog }): Promise<{ text: string; note: string }> {
  const done = parts.filter((p) => p.output);
  const failed = parts.filter((p) => !p.output);
  if (done.length === 1) {
    return {
      text: done[0]!.output!,
      note: parts.length === 1
        ? "Single part — the specialist's answer is the reply, no combine needed."
        : "Partial result — only one part finished, so it is the reply as it stands; the missing parts were not invented.",
    };
  }
  const budgets = budgetsFor(settings);
  const user = `Original task:\n${task}\n\nGoal: ${plan.goal}\n\nParts brought back:\n\n${done.map((p, i) => `--- Part ${i + 1} (${p.capabilityLabel}: ${p.title}) ---\n${p.output}`).join("\n\n")}${failed.length ? `\n\nParts that FAILED and are missing: ${failed.map((p) => p.title).join(", ")}. Do not invent them or pretend they exist.` : ""}\n\n${thinkingNote(settings.thinking)}\n${lengthNote(settings.length)}\n\nWrite the one final result.`;
  try {
    const res = await callWithLearning(ctx, userId, conn, DIVIDER_CAP, COMBINE_SYSTEM, user, {
      maxTokens: budgets.combineTokens,
      temperature: 0.5,
      timeoutMs: BUDGET_MS.synthesis,
      deadlineAt: exec?.deadlineAt,
      log: exec?.log,
      stage: "synthesis",
    });
    return { text: res.text, note: `Combined by the Divider AI via ${routeLabelFor(res.model)} in ${(res.latencyMs / 1000).toFixed(1)}s (synthesis budget ${BUDGET_MS.synthesis / 1000}s).` };
  } catch {
    return {
      text: done.map((p) => `## ${p.title}\n\n${p.output}`).join("\n\n"),
      note: `Synthesis did not finish within its ${BUDGET_MS.synthesis / 1000}s budget, so the finished parts are shown as they stand.`,
    };
  }
}

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

const teamSeat = z.object({
  key: z.string(),
  seat: z.string(),
  label: z.string(),
  work: z.string(),
  // Model behind the seat + fallbacks — shown on the intro page and
  // the team/developer section (founder's direction, 2026-12-09).
  model: z.string(),
  models: z.array(z.string()),
  servedBy: z.enum(["connection", "platform", "image"]),
  state: z.enum(["connected", "platform_soon", "not_connected"]),
});

const taskSectionShape = z.object({
  id: z.string(),
  task: z.string(),
  model: z.string(),
  modelUrl: z.string(),
  group: z.enum(["core", "more"]),
  blurb: z.string(),
  connected: z.boolean(),
  last4: z.string().nullable(),
});

const meResponse = z.object({
  signedIn: z.boolean(),
  user: z.object({ name: z.string(), email: z.string() }).nullable(),
  connected: z.boolean(),
  connectedCount: z.number(),
  brainModel: z.string(),
  brainModels: z.array(z.string()),
  pickerModels: z.array(
    z.object({ id: z.string(), label: z.string(), hint: z.string(), kind: z.enum(["text", "image"]), vision: z.boolean() }),
  ),
  tasks: z.array(taskSectionShape),
  team: z.array(teamSeat),
});

const runSettingsShape = z.object({
  seats: z.array(z.string()),
  seatLabels: z.array(z.string()),
  howMany: z.number(),
  thinking: z.string(),
  length: z.string(),
  selectedModel: z.string().nullable(),
});

const runShape = z.object({
  id: z.number(),
  task: z.string(),
  goal: z.string().nullable(),
  status: z.string(),
  dividerNote: z.string().nullable(),
  combinerNote: z.string().nullable(),
  settings: runSettingsShape.nullable(),
  finalResult: z.string().nullable(),
  totalLatencyMs: z.number().nullable(),
  createdAt: z.string(),
  parts: z.array(
    z.object({
      id: z.number(),
      capabilityKey: z.string(),
      capabilityLabel: z.string(),
      title: z.string(),
      instruction: z.string(),
      status: z.string(),
      output: z.string().nullable(),
      routeLabel: z.string().nullable(),
      latencyMs: z.number().nullable(),
      errorNote: z.string().nullable(),
    }),
  ),
});

type MeOut = z.infer<typeof meResponse>;

function taskSections(conn: NvidiaConn | null): z.infer<typeof taskSectionShape>[] {
  return TASK_BOARD.map((t) => ({
    id: t.id,
    task: t.task,
    model: t.model,
    modelUrl: t.modelUrl,
    group: t.group,
    blurb: t.blurb,
    connected: conn != null,
    last4: conn?.last4 ?? null,
  }));
}

// Seat names + the work each seat does, for the capability columns on
// the intro page and the team page (the client renders seat/work/model).
const SEAT_INFO: Record<string, { seat: string; work: string }> = {
  code: { seat: "Code seat", work: "Writes, fixes and explains code — complete, working code, not fragments." },
  reasoning: { seat: "Reasoning & maths seat", work: "Step-by-step thinking for maths, logic and hard problems, with a checked final answer." },
  planning: { seat: "Planning seat", work: "Turns a goal into a clear, ordered plan you can actually follow." },
  data: { seat: "Data & formulas seat", work: "Tables, formulas and structured data, returned clean and in the shape asked for." },
  writing: { seat: "Writing seat", work: "Emails, essays and polished writing in the tone you ask for." },
  research: { seat: "Research seat", work: "Reads big material and brings back a clear, organised summary." },
  documents: { seat: "Documents seat", work: "Pulls the meaning out of long documents, tables and files you attach." },
  translation: { seat: "Translation seat", work: "Faithful, natural translation across many languages, Indian languages included." },
  general: { seat: "Everyday seat", work: "Quick, direct answers to everyday questions." },
  vision: { seat: "Vision seat", work: "Looks at the photos and screenshots you attach and works with what it sees." },
  image_creation: { seat: "Image seat", work: "Creates the picture you ask for in the chat." },
  voice: { seat: "Voice seat", work: "Voice and audio work — coming with the platform launch." },
};

async function buildMe(ctx: Ctx, user: { id: number; name: string; email: string } | null): Promise<MeOut> {
  const conn = user ? await nvidiaConnFor(ctx, user.id) : null;
  return {
    signedIn: !!user,
    user: user ? { name: user.name, email: user.email } : null,
    connected: conn != null,
    connectedCount: conn != null ? 1 : 0,
    brainModel: ONE_BRAIN_CAP.models[0] ?? "",
    brainModels: [...ONE_BRAIN_CAP.models],
    pickerModels: PICKER_MODELS.map((m) => ({ ...m })),
    tasks: taskSections(conn),
    team: CAPABILITIES.map((c) => ({
      key: c.key,
      seat: SEAT_INFO[c.key]?.seat ?? c.label,
      label: c.label,
      work: SEAT_INFO[c.key]?.work ?? "",
      model: c.models[0] ?? "",
      models: [...c.models],
      servedBy: c.servedBy,
      state: c.servedBy === "platform" ? ("platform_soon" as const) : seatServable(c, conn != null) ? ("connected" as const) : ("not_connected" as const),
    })),
  };
}

const adjustResponse = z.object({
  seats: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      model: z.string(),
      models: z.array(z.string()),
      servedBy: z.enum(["connection", "platform", "image"]),
      state: z.enum(["connected", "platform_soon", "not_connected"]),
      on: z.boolean(),
    }),
  ),
  howMany: z.number(),
  thinking: z.enum(["light", "standard", "deep"]),
  length: z.enum(["brief", "balanced", "detailed"]),
});

type AdjustOut = z.infer<typeof adjustResponse>;

async function buildAdjust(ctx: Ctx, user: { id: number }): Promise<AdjustOut> {
  const conn = await nvidiaConnFor(ctx, user.id);
  const settings = await loadAdjust(ctx, user.id);
  const onSet = new Set(settings.seats);
  return {
    seats: CAPABILITIES.map((c) => {
      const servable = seatServable(c, conn != null);
      return {
        key: c.key,
        label: c.label,
        model: c.models[0] ?? "",
        models: [...c.models],
        servedBy: c.servedBy,
        state: c.servedBy === "platform" ? ("platform_soon" as const) : servable ? ("connected" as const) : ("not_connected" as const),
        // A seat cannot be on while the NVIDIA key is not connected. The
        // image seat is not a divider toggle — it is simply available
        // while the key is connected, so its "on" mirrors availability.
        on: c.servedBy === "image" ? servable : servable && onSet.has(c.key),
      };
    }),
    howMany: settings.howMany,
    thinking: settings.thinking,
    length: settings.length,
  };
}

function settingsSummaryLine(s: AdjustSettings): string {
  const labels = s.seats.map((k) => CAP_BY_KEY.get(k)?.label ?? k).join(", ");
  return `Adjust settings for this run — seats on: ${labels || "none"} · up to ${partCapFor(s)} specialist${partCapFor(s) === 1 ? "" : "s"} · thinking: ${s.thinking} · answer length: ${s.length}.`;
}

async function loadRun(ctx: Ctx, runId: number, userId: number): Promise<z.infer<typeof runShape> | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.runs).where(and(eq(schema.runs.id, runId), eq(schema.runs.userId, userId))).limit(1);
  const run = rows[0];
  if (!run) return null;
  const partRows = await db.select().from(schema.runParts).where(eq(schema.runParts.runId, runId)).orderBy(asc(schema.runParts.orderIndex));
  let runSettings: z.infer<typeof runSettingsShape> | null = null;
  if (run.settingsJson) {
    try {
      const parsed = JSON.parse(run.settingsJson) as { seats?: unknown; howMany?: unknown; thinking?: unknown; length?: unknown; selectedModel?: unknown };
      const seatKeys = Array.isArray(parsed.seats) ? parsed.seats.filter((k): k is string => typeof k === "string") : [];
      runSettings = {
        seats: seatKeys,
        seatLabels: seatKeys.map((k) => CAP_BY_KEY.get(k)?.label ?? k),
        howMany: typeof parsed.howMany === "number" ? parsed.howMany : 5,
        thinking: typeof parsed.thinking === "string" ? parsed.thinking : "standard",
        length: typeof parsed.length === "string" ? parsed.length : "balanced",
        selectedModel: typeof parsed.selectedModel === "string" ? parsed.selectedModel : null,
      };
    } catch { runSettings = null; }
  }
  return {
    id: run.id,
    task: run.task,
    goal: run.goal,
    status: run.status,
    dividerNote: run.dividerNote,
    combinerNote: run.combinerNote,
    settings: runSettings,
    finalResult: run.finalResult,
    totalLatencyMs: run.totalLatencyMs,
    createdAt: run.createdAt.toISOString(),
    parts: partRows.map((p) => ({
      id: p.id,
      capabilityKey: p.capabilityKey,
      capabilityLabel: p.capabilityLabel,
      title: p.title,
      instruction: p.instruction,
      status: p.status,
      output: p.output,
      routeLabel: p.routeLabel,
      latencyMs: p.latencyMs,
      errorNote: p.errorNote,
    })),
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const Actions = {
  getMe: defineAction({
    request: z.object({ token: z.string().max(200).optional() }),
    response: meResponse,
    async handler(ctx, args): Promise<MeOut> {
      const user = await userForToken(ctx, args.token);
      return buildMe(ctx, user);
    },
  }),

  // --- Brain API key ------------------------------------------------------
  // The ONE owner-only key section above the Try EKAM button (founder's
  // direction, 9 Dec 2026): the founder pastes the brain's NVIDIA key
  // here and it switches the brain and the whole team on for every
  // visitor. Visitors never see a key field. The key is tested with one
  // real NVIDIA call before it is stored, and an owner code (created
  // once, stored only as its SHA-256 hash) protects changing it later.
  // Response shapes must match the built client (client S1 component):
  // the client sends { ownerCode, apiKey } to saveBrainKey and reads
  // { ok, message }; it reads { ok, connected, source, codeSet, last4 }
  // from getBrainKeyStatus, where source is "pasted" | "server" | "none"
  // ("server" = the env key — the client renders that branch, not "env").
  getBrainKeyStatus: defineAction({
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      connected: z.boolean(),
      source: z.enum(["none", "pasted", "server"]),
      codeSet: z.boolean(),
      last4: z.string().nullable(),
    }),
    async handler(ctx) {
      const pasted = await getFounderConfig(ctx, FOUNDER_KEY_ROW);
      const pastedKey = (pasted?.value ?? "").trim();
      const pastedValid = pastedKey.length >= 10 && !/\s/.test(pastedKey);
      const envKey = (process.env.NVIDIA_API_KEY ?? "").trim();
      const envValid = envKey.length >= 10 && !/\s/.test(envKey);
      const code = await getFounderConfig(ctx, FOUNDER_CODE_ROW);
      if (pastedValid) {
        return { ok: true, connected: true, source: "pasted" as const, codeSet: !!code, last4: pasted?.last4 ?? pastedKey.slice(-4) };
      }
      if (envValid) {
        return { ok: true, connected: true, source: "server" as const, codeSet: !!code, last4: envKey.slice(-4) };
      }
      return { ok: true, connected: false, source: "none" as const, codeSet: !!code, last4: null };
    },
  }),

  saveBrainKey: defineAction({
    request: z.object({
      ownerCode: z.string().min(6).max(100),
      apiKey: z.string().min(10).max(300).optional(),
      brainKey: z.string().min(10).max(300).optional(),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const key = (args.apiKey ?? args.brainKey ?? "").trim();
      if (!key || /\s/.test(key)) {
        return { ok: false, message: "Paste the brain's whole API key — it has no spaces in it." };
      }
      const code = args.ownerCode.trim();
      if (code.length < 6) {
        return { ok: false, message: "Your owner code needs at least 6 characters." };
      }
      const stored = await getFounderConfig(ctx, FOUNDER_CODE_ROW);
      const codeHash = await sha256Hex(code);
      if (stored) {
        if (stored.value !== codeHash) {
          return { ok: false, message: "That owner code doesn't match the one that protects the brain's key." };
        }
      }
      // One real NVIDIA call first — the key is stored only if NVIDIA
      // accepts it. A refusal stores nothing, and a failed test never
      // claims the owner code either (it is created only on success).
      let res: Response;
      try {
        res = await testNvidiaKey(key);
      } catch {
        return { ok: false, message: "Could not reach NVIDIA just now — nothing was saved. Try again." };
      }
      if (!res.ok) {
        return { ok: false, message: "NVIDIA didn't accept this key — check it and try again. Nothing was saved." };
      }
      if (!stored) {
        await setFounderConfig(ctx, FOUNDER_CODE_ROW, codeHash, null);
      }
      await setFounderConfig(ctx, FOUNDER_KEY_ROW, key, key.slice(-4));
      ctx.invalidateQueries();
      return { ok: true, message: "Saved — the brain is connected now." };
    },
  }),

  removeBrainKey: defineAction({
    request: z.object({ ownerCode: z.string().min(6).max(100) }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const code = args.ownerCode.trim();
      const stored = await getFounderConfig(ctx, FOUNDER_CODE_ROW);
      if (!stored || stored.value !== (await sha256Hex(code))) {
        return { ok: false, message: "That owner code doesn't match the one that protects the brain's key." };
      }
      await deleteFounderConfig(ctx, FOUNDER_KEY_ROW);
      ctx.invalidateQueries();
      return { ok: true, message: "Removed — the brain has no pasted key now." };
    },
  }),

  // No sign-in and no per-model API-key paste boxes (founder's
  // direction, 2026-12-09): visitors just open EKAM and use it. A
  // silent per-browser guest session keeps chats per visitor.
  guestSession: defineAction({
    request: z.object({}),
    response: z.object({ ok: z.boolean(), token: z.string().nullable() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const suffix = base64Url(crypto.getRandomValues(new Uint8Array(18))).toLowerCase();
      const inserted = await db
        .insert(schema.users)
        .values({ name: "Guest", email: `guest-${suffix}@guest.ekam.invalid` })
        .returning({ id: schema.users.id });
      const raw = base64Url(crypto.getRandomValues(new Uint8Array(32)));
      const tokenHash = await sha256Hex(raw);
      await db.insert(schema.sessions).values({ userId: inserted[0]!.id, tokenHash });
      ctx.invalidateQueries();
      return { ok: true, token: raw };
    },
  }),

  getAdjust: defineAction({
    request: z.object({ token: z.string().min(1).max(200) }),
    response: adjustResponse,
    async handler(ctx, args): Promise<AdjustOut> {
      const user = await userForToken(ctx, args.token);
      if (!user) {
        return {
          seats: CAPABILITIES.map((c) => ({
            key: c.key,
            label: c.label,
            model: c.models[0] ?? "",
            models: [...c.models],
            servedBy: c.servedBy,
            state: c.servedBy === "platform" ? ("platform_soon" as const) : ("not_connected" as const),
            on: false,
          })),
          howMany: DEFAULT_ADJUST.howMany,
          thinking: DEFAULT_ADJUST.thinking,
          length: DEFAULT_ADJUST.length,
        };
      }
      return buildAdjust(ctx, user);
    },
  }),

  saveAdjust: defineAction({
    request: z.object({
      token: z.string().min(1).max(200),
      seats: z.array(z.string().max(40)).max(24),
      howMany: z.number().int().min(1).max(24).optional(),
      thinking: z.enum(["light", "standard", "deep"]),
      length: z.enum(["brief", "balanced", "detailed"]),
    }),
    response: z.object({ ok: z.boolean(), message: z.string(), adjust: adjustResponse.nullable() }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { ok: false, message: "Your session isn't ready yet — reopen EKAM and try again.", adjust: null };
      const conn = await nvidiaConnFor(ctx, user.id);
      const settings = normalizeAdjust({ seats: args.seats, howMany: args.howMany ?? 5, thinking: args.thinking, length: args.length });
      // A seat cannot be switched on while the NVIDIA key is not
      // connected — enforce it here too, not just in the panel.
      settings.seats = settings.seats.filter((k) => {
        const cap = CAP_BY_KEY.get(k);
        return cap ? seatServable(cap, conn != null) : false;
      });
      if (settings.seats.length === 0 && conn != null) {
        return { ok: false, message: "At least one seat must stay on — a reply needs at least one specialist.", adjust: null };
      }
      await saveAdjustRow(ctx, user.id, settings);
      ctx.invalidateQueries();
      return { ok: true, message: "Saved — these settings govern your next message.", adjust: await buildAdjust(ctx, user) };
    },
  }),

  // --- Simple chat ----------------------------------------------------------
  // The chat is the whole stage. sendMessage appends the user's message
  // first (it is theirs the moment they send it), then the engine runs
  // invisibly — direct answer for a simple message, Divider pipeline for
  // a project-sized ask — and the reply lands as one assistant message.

  listChats: defineAction({
    request: z.object({ token: z.string().min(1).max(200) }),
    response: z.object({
      chats: z.array(z.object({ id: z.number(), title: z.string(), createdAt: z.string(), messageCount: z.number() })),
    }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { chats: [] };
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.chats).where(eq(schema.chats.userId, user.id)).orderBy(desc(schema.chats.id)).limit(60);
      const out: Array<{ id: number; title: string; createdAt: string; messageCount: number }> = [];
      for (const c of rows) {
        const msgs = await db.select({ id: schema.chatMessages.id }).from(schema.chatMessages).where(eq(schema.chatMessages.chatId, c.id));
        out.push({ id: c.id, title: c.title, createdAt: c.createdAt.toISOString(), messageCount: msgs.length });
      }
      return { chats: out };
    },
  }),

  createChat: defineAction({
    request: z.object({ token: z.string().min(1).max(200) }),
    response: z.object({ ok: z.boolean(), chatId: z.number().nullable() }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { ok: false, chatId: null };
      const db = ctx.db<typeof schema>();
      const inserted = await db.insert(schema.chats).values({ userId: user.id, title: "New chat" }).returning({ id: schema.chats.id });
      ctx.invalidateQueries();
      return { ok: true, chatId: inserted[0]!.id };
    },
  }),

  // Delete one of the user's own chats — its messages and attachment
  // rows go with it. Scoped to the signed-in user like everything else.
  deleteChat: defineAction({
    request: z.object({ token: z.string().min(1).max(200), chatId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { ok: false, message: "Your session isn't ready yet — reopen EKAM and try again." };
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.chats).where(and(eq(schema.chats.id, args.chatId), eq(schema.chats.userId, user.id))).limit(1);
      if (!rows[0]) return { ok: false, message: "That chat could not be found in your history." };
      await db.delete(schema.chatAttachments).where(eq(schema.chatAttachments.chatId, args.chatId));
      await db.delete(schema.chatMessages).where(eq(schema.chatMessages.chatId, args.chatId));
      await db.delete(schema.chats).where(eq(schema.chats.id, args.chatId));
      ctx.invalidateQueries();
      return { ok: true, message: "Chat deleted." };
    },
  }),

  getChat: defineAction({
    request: z.object({ token: z.string().min(1).max(200), chatId: z.number().int().positive() }),
    response: z.object({
      chat: z
        .object({
          id: z.number(),
          title: z.string(),
          messages: z.array(
            z.object({
              id: z.number(),
              role: z.string(),
              content: z.string(),
              runId: z.number().nullable(),
              createdAt: z.string(),
              attachments: z.array(
                z.object({
                  id: z.number(),
                  fileName: z.string(),
                  mimeType: z.string(),
                  kind: z.string(),
                  sizeBytes: z.number(),
                  url: z.string(),
                }),
              ),
            }),
          ),
        })
        .nullable(),
    }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { chat: null };
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.chats).where(and(eq(schema.chats.id, args.chatId), eq(schema.chats.userId, user.id))).limit(1);
      const chat = rows[0];
      if (!chat) return { chat: null };
      const msgs = await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, chat.id)).orderBy(asc(schema.chatMessages.id));
      const attRows = await db.select().from(schema.chatAttachments).where(eq(schema.chatAttachments.chatId, chat.id)).orderBy(asc(schema.chatAttachments.id));
      const attsByMsg = new Map<number, Array<{ id: number; fileName: string; mimeType: string; kind: string; sizeBytes: number; url: string }>>();
      for (const a of attRows) {
        const list = attsByMsg.get(a.messageId) ?? [];
        list.push({ id: a.id, fileName: a.fileName, mimeType: a.mimeType, kind: a.kind, sizeBytes: a.sizeBytes, url: await ctx.blobs.getUrl(a.blobKey) });
        attsByMsg.set(a.messageId, list);
      }
      return {
        chat: {
          id: chat.id,
          title: chat.title,
          messages: msgs.map((m) => ({ id: m.id, role: m.role, content: m.content, runId: m.runId, createdAt: m.createdAt.toISOString(), attachments: attsByMsg.get(m.id) ?? [] })),
        },
      };
    },
  }),

  sendMessage: defineAction({
    request: z.object({
      token: z.string().min(1).max(200),
      chatId: z.number().int().positive().nullable(),
      content: z.string().trim().max(4000),
      selectedModel: z.string().trim().max(120).optional(),
      attachments: z
        .array(z.object({ fileName: z.string().min(1).max(200), mimeType: z.string().max(120), dataBase64: z.string().max(6000000) }))
        .max(4)
        .optional(),
    }),
    response: z.object({ ok: z.boolean(), chatId: z.number().nullable(), message: z.string() }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { ok: false, chatId: null, message: "Your session isn't ready yet — reopen EKAM and try again." };
      const incomingAtts = args.attachments ?? [];
      if (!args.content && incomingAtts.length === 0) {
        return { ok: false, chatId: args.chatId, message: "Write a message or attach a file first." };
      }
      // Model picker: "brain" (or nothing) = EKAM normally. A listed
      // model id = that model alone, brain bypassed. Anything else is
      // refused — never silently rerouted to the brain, never called.
      const direct: PickerModel | null =
        args.selectedModel && args.selectedModel !== "brain" ? (PICKER_BY_ID.get(args.selectedModel) ?? null) : null;
      if (args.selectedModel && args.selectedModel !== "brain" && !direct) {
        return { ok: false, chatId: args.chatId, message: "That model isn't in EKAM's picker — choose Brain or one of the listed models." };
      }
      if (direct?.kind === "image" && !args.content) {
        return { ok: false, chatId: args.chatId, message: `${direct.label} makes pictures — write what picture you want, then send.` };
      }
      const conn = await nvidiaConnFor(ctx, user.id);
      if (!conn) {
        return { ok: false, chatId: args.chatId, message: "EKAM's house key isn't connected yet — the founder needs to add it in the site's server settings first. No key is needed from you." };
      }
      const db = ctx.db<typeof schema>();
      const execLog = createExecLog(direct ? `direct:${direct.id}` : routeIntent(args.content));
      const overallDeadline = Date.now() + BUDGET_MS.overall;
      const titleSource = args.content || incomingAtts[0]?.fileName || "New chat";

      // The chat itself — created on the first message if needed.
      let chatId = args.chatId;
      if (chatId != null) {
        const rows = await db.select().from(schema.chats).where(and(eq(schema.chats.id, chatId), eq(schema.chats.userId, user.id))).limit(1);
        if (!rows[0]) chatId = null;
      }
      if (chatId == null) {
        const title = titleSource.length > 60 ? `${titleSource.slice(0, 60)}…` : titleSource;
        const inserted = await db.insert(schema.chats).values({ userId: user.id, title }).returning({ id: schema.chats.id });
        chatId = inserted[0]!.id;
      } else {
        const existingMsgs = await db.select({ id: schema.chatMessages.id }).from(schema.chatMessages).where(eq(schema.chatMessages.chatId, chatId)).limit(1);
        if (existingMsgs.length === 0) {
          const title = titleSource.length > 60 ? `${titleSource.slice(0, 60)}…` : titleSource;
          await db.update(schema.chats).set({ title }).where(eq(schema.chats.id, chatId));
        }
      }

      // The user's message is stored the moment they send it — it is
      // never lost, whatever the engine does next.
      const userMsgIns = await db.insert(schema.chatMessages).values({ chatId, role: "user", content: args.content }).returning({ id: schema.chatMessages.id });
      const userMessageId = userMsgIns[0]!.id;
      ctx.invalidateQueries();

      // Image asks take their own road — straight to NVIDIA's image
      // endpoint for the task board's picture model, never through the
      // text divider. Only when the message carries no attachments (an
      // attached photo means the user is asking ABOUT a picture, not
      // for a new one) and asks for NOTHING but a picture. A mixed
      // task (text work + a picture) goes through the normal pipeline
      // instead, and the picture is attempted after the text is ready
      // — a failed picture must never swallow the text (see below).
      // If NVIDIA's image endpoint does not serve the model, the reply
      // says so in one honest line — no picture faked.
      const mixedTask = !direct && incomingAtts.length === 0 && isImageRequest(args.content) && hasTextWork(args.content);
      if (!direct && incomingAtts.length === 0 && isImageRequest(args.content) && !mixedTask) {
        try {
          const { bytes, contentType } = await generateImageNvidia(conn.apiKey, args.content, undefined, { deadlineAt: overallDeadline, log: execLog });
          execLog.flush("done");
          const ext = contentType.includes("png") ? "png" : "jpg";
          const replyIns = await db
            .insert(schema.chatMessages)
            .values({ chatId, role: "assistant", content: "Here's your picture — made fresh for you just now. Use Download to keep it." })
            .returning({ id: schema.chatMessages.id });
          const assistantMessageId = replyIns[0]!.id;
          const blobKey = `chat-generated/${chatId}/${assistantMessageId}-image.${ext}`;
          await ctx.blobs.put(blobKey, bytes, { contentType });
          await db.insert(schema.chatAttachments).values({
            messageId: assistantMessageId,
            chatId,
            userId: user.id,
            fileName: `ekam-image.${ext}`,
            mimeType: contentType,
            kind: "image",
            sizeBytes: bytes.length,
            blobKey,
            extractedText: null,
          });
          ctx.invalidateQueries();
          return { ok: true, chatId, message: "Done — your picture is in the chat." };
        } catch (e) {
          const detail = e instanceof Error ? e.message.slice(0, 300) : "the image endpoint did not answer";
          await db.insert(schema.chatMessages).values({
            chatId,
            role: "assistant",
            content: `I couldn't make that picture just now — NVIDIA's image endpoint didn't serve it (${detail}), and no image was made. Everything else in EKAM still runs on your NVIDIA key as usual.`,
          });
          ctx.invalidateQueries();
          return { ok: true, chatId, message: "Image generation didn't go through — the reply in the chat says so honestly." };
        }
      }

      // Attachments: store the bytes as blobs with a metadata row on the
      // message, and build the context the pipeline works from — photos
      // looked at by the NVIDIA vision model, documents read, other
      // files acknowledged by name. Anything that could not be read or
      // seen earns one honest sentence appended to the reply itself.
      let attachmentContext = "";
      const honestNotes: string[] = [];
      const directImages: Array<{ mimeType: string; dataBase64: string }> = [];
      if (incomingAtts.length > 0) {
        const contextParts: string[] = [];
        for (const att of incomingAtts) {
          const bytes = base64ToBytes(att.dataBase64);
          const kind = attachmentKindOf(att.mimeType, att.fileName);
          const safeName = att.fileName.replace(/[^\w.\-]+/g, "_").slice(0, 80) || "file";
          const blobKey = `chat-attachments/${chatId}/${userMessageId}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
          await ctx.blobs.put(blobKey, bytes, { contentType: att.mimeType || "application/octet-stream" });
          let extractedText: string | null = null;
          if (kind === "image" && direct) {
            // Direct mode: ONLY the picked model may work. A picked
            // vision model receives the photo itself; any other picked
            // model cannot see it, and no vision seat is called.
            if (direct.kind === "text" && direct.vision && (att.mimeType === "image/jpeg" || att.mimeType === "image/png" || att.mimeType === "image/webp")) {
              directImages.push({ mimeType: att.mimeType, dataBase64: att.dataBase64 });
              contextParts.push(`[Attached photo "${att.fileName}" — it is shown to you directly with this message.]`);
            } else {
              contextParts.push(`[Attached photo "${att.fileName}" — saved with this message, but you cannot view it; be honest about that if asked about its contents.]`);
              honestNotes.push(
                direct.kind === "image"
                  ? `The photo “${att.fileName}” is saved with your message, but ${direct.label} only makes new pictures — it can't use an attached photo.`
                  : `I couldn't show the photo “${att.fileName}” to ${direct.label} — that model can't view photos, and no other model was called. It is saved with your message. Pick Brain, Nemotron 3.5 Super VL or GLM 5.3 Flash to ask about a photo.`,
              );
            }
          } else if (kind === "image") {
            if (att.mimeType === "image/jpeg" || att.mimeType === "image/png" || att.mimeType === "image/webp") {
              const seen = await describeImage(conn.apiKey, att.mimeType, att.dataBase64, args.content);
              if (seen) {
                extractedText = seen;
                contextParts.push(`[Attached photo "${att.fileName}" — this is what it shows: ${seen}]`);
              } else {
                contextParts.push(`[Attached photo "${att.fileName}" — it is saved with this message, but the vision model could not view it just now; be honest about that if asked about its contents.]`);
                honestNotes.push(`I couldn't view the photo “${att.fileName}” just now — the vision model didn't answer. It is saved with your message.`);
              }
            } else {
              contextParts.push(`[Attached photo "${att.fileName}" — saved with this message; this image type can't be viewed in EKAM.]`);
              honestNotes.push(`The photo “${att.fileName}” is saved with your message, but that image type can't be viewed here — a JPG or PNG works.`);
            }
          } else if (kind === "document") {
            const text = extractDocumentText(att.mimeType, bytes);
            if (text) {
              extractedText = text;
              contextParts.push(`[Attached document "${att.fileName}" — its content follows; answer from it:\n${text}]`);
            } else {
              contextParts.push(`[Attached document "${att.fileName}" — it is saved with this message, but no readable text could be extracted from it; be honest about that if asked about its contents.]`);
              honestNotes.push(`I couldn't read any text from “${att.fileName}” — it may be a scanned or image-only document with no text layer. It is saved with your message.`);
            }
          } else {
            contextParts.push(`[Attached file "${att.fileName}" (${att.mimeType || "unknown type"}) — it is saved with this message. Acknowledge it by name; you cannot open this type.]`);
          }
          await db.insert(schema.chatAttachments).values({
            messageId: userMessageId,
            chatId,
            userId: user.id,
            fileName: att.fileName,
            mimeType: att.mimeType,
            kind,
            sizeBytes: bytes.length,
            blobKey,
            extractedText,
          });
        }
        attachmentContext = contextParts.join("\n\n");
      }
      const taskForEngine = attachmentContext
        ? `${args.content || "Please look at what I attached and answer from it."}\n\nMaterial the user attached to this message — treat it as source material for dividing and doing the work:\n${attachmentContext}`
        : args.content;

      // Adjust governs this reply; only seats the NVIDIA key can serve
      // may work (all of them, while the key is connected).
      const loaded = await loadAdjust(ctx, user.id);
      const settings: AdjustSettings = {
        ...loaded,
        seats: loaded.seats.filter((k) => {
          const cap = CAP_BY_KEY.get(k);
          return cap ? seatServable(cap, true) : false;
        }),
      };
      if (settings.seats.length === 0) {
        settings.seats = DIVIDER_KEYS.filter((k) => {
          const cap = CAP_BY_KEY.get(k);
          return cap ? seatServable(cap, true) : false;
        });
      }
      const budgets = budgetsFor(settings);
      const settingsSnapshot = JSON.stringify({ seats: settings.seats, howMany: settings.howMany, thinking: settings.thinking, length: settings.length, selectedModel: direct ? direct.id : "brain" });
      const startedAll = Date.now();

      const insertedRun = await db
        .insert(schema.runs)
        .values({ userId: user.id, task: args.content || incomingAtts.map((a) => a.fileName).join(", "), status: "running", settingsJson: settingsSnapshot })
        .returning({ id: schema.runs.id });
      const runId = insertedRun[0]!.id;

      const failReply = async (note: string, combinerNote: string): Promise<{ ok: boolean; chatId: number; message: string }> => {
        execLog.flush("failed");
        await db.update(schema.runs).set({ status: "failed", combinerNote: `${combinerNote} ${execLog.summary()}`, totalLatencyMs: Date.now() - startedAll }).where(eq(schema.runs.id, runId));
        await db.insert(schema.chatMessages).values({ chatId: chatId!, role: "assistant", content: note, runId });
        ctx.invalidateQueries();
        return { ok: true, chatId, message: "The reply could not be completed — the honest details are in “How this was made”." };
      };


      // MODEL PICKER — direct mode. One model was picked, so only that
      // model answers: the brain does not decide, divide, multiply,
      // combine or judge, and if the picked model fails there is NO
      // fallback to another model. Picking Brain skips this branch and
      // EKAM works normally below.
      if (direct) {
        const directNote = `Model picker: ${direct.label} (${direct.id}) was selected, so only this model answered — the Brain was not used. No single/divide/multiply decision, no combining or judging, and no fallback to another model.`;
        await db
          .update(schema.runs)
          .set({ goal: (args.content || direct.label).slice(0, 300), planJson: JSON.stringify({ mode: "direct", model: direct.id }), dividerNote: directNote })
          .where(eq(schema.runs.id, runId));
        const partIns = await db
          .insert(schema.runParts)
          .values({
            runId,
            orderIndex: 0,
            capabilityKey: direct.kind === "image" ? "image_creation" : "direct",
            capabilityLabel: direct.label,
            title: "Direct answer — Brain bypassed",
            instruction: args.content,
            status: "pending",
          })
          .returning({ id: schema.runParts.id });
        const partId = partIns[0]!.id;
        const directStarted = Date.now();
        try {
          if (direct.kind === "image") {
            const gen = await generateImageNvidia(conn.apiKey, args.content, direct.id, { deadlineAt: overallDeadline, log: execLog });
            const latencyMs = Date.now() - directStarted;
            await recordLearning(ctx, user.id, "image_creation", direct.id, true, latencyMs);
            await db
              .update(schema.runParts)
              .set({ status: "done", output: `The picture was generated by ${direct.label} (${direct.id}) alone and is attached to this reply.`, routeLabel: direct.id, latencyMs })
              .where(eq(schema.runParts.id, partId));
            const replyText = `Here's your picture — made by ${direct.label} only, just now. Use Download to keep it.${honestNotes.length > 0 ? `\n\n${honestNotes.join("\n")}` : ""}`;
            await db
              .update(schema.runs)
              .set({ status: "done", finalResult: replyText, combinerNote: `${directNote} ${execLog.summary()}`, totalLatencyMs: Date.now() - startedAll })
              .where(eq(schema.runs.id, runId));
            const replyIns = await db.insert(schema.chatMessages).values({ chatId, role: "assistant", content: replyText, runId }).returning({ id: schema.chatMessages.id });
            const ext = gen.contentType.includes("png") ? "png" : "jpg";
            const blobKey = `chat-generated/${chatId}/${replyIns[0]!.id}-image.${ext}`;
            await ctx.blobs.put(blobKey, gen.bytes, { contentType: gen.contentType });
            await db.insert(schema.chatAttachments).values({
              messageId: replyIns[0]!.id,
              chatId,
              userId: user.id,
              fileName: `ekam-image.${ext}`,
              mimeType: gen.contentType,
              kind: "image",
              sizeBytes: gen.bytes.length,
              blobKey,
              extractedText: null,
            });
            ctx.invalidateQueries();
            return { ok: true, chatId, message: `Done — your picture from ${direct.label} is in the chat.` };
          }
          const system = `You are ${direct.label}, answering directly inside EKAM because the user picked you in the model picker. Answer the user's message yourself, completely and in your own words. Never repeat the user's words back as your reply: if they greet you, greet them back warmly and ask how you can help. If the user asks for HTML or a web page (for example a calculator), give complete working HTML code in a fenced html block so EKAM can preview it live.`;
          const userMsg = `${taskForEngine}\n\n${thinkingNote(settings.thinking)}\n${lengthNote(settings.length)}`;
          const text = await callNvidiaChat(conn.apiKey, direct.id, system, userMsg, {
            maxTokens: budgets.combineTokens,
            temperature: budgets.temperature,
            timeoutMs: BUDGET_MS.overall,
            deadlineAt: overallDeadline,
            images: directImages,
          });
          const latencyMs = Date.now() - directStarted;
          const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
          if (norm(text) && norm(text) === norm(args.content)) {
            await recordLearning(ctx, user.id, "direct", direct.id, false, 0);
            await db
              .update(schema.runParts)
              .set({ status: "failed", errorNote: `${direct.label} only repeated the message back instead of answering it.`, latencyMs })
              .where(eq(schema.runParts.id, partId));
            return failReply(
              `${direct.label} only repeated your message back instead of answering it, so I haven't counted it as an answer. No other model was tried, because you selected only this model — send it again, or pick Brain to let EKAM work normally.`,
              directNote,
            );
          }
          await recordLearning(ctx, user.id, "direct", direct.id, true, latencyMs);
          await db
            .update(schema.runParts)
            .set({ status: "done", output: text, routeLabel: direct.id, latencyMs })
            .where(eq(schema.runParts.id, partId));
          const replyText = honestNotes.length > 0 ? `${text}\n\n${honestNotes.join("\n")}` : text;
          await db
            .update(schema.runs)
            .set({ status: "done", finalResult: replyText, combinerNote: `${directNote} ${execLog.summary()}`, totalLatencyMs: Date.now() - startedAll })
            .where(eq(schema.runs.id, runId));
          await db.insert(schema.chatMessages).values({ chatId, role: "assistant", content: replyText, runId });
          ctx.invalidateQueries();
          return { ok: true, chatId, message: "Done." };
        } catch (e) {
          const detail = e instanceof Error ? e.message : String(e);
          await recordLearning(ctx, user.id, direct.kind === "image" ? "image_creation" : "direct", direct.id, false, 0);
          await db
            .update(schema.runParts)
            .set({ status: "failed", errorNote: detail.slice(0, 300), latencyMs: Date.now() - directStarted })
            .where(eq(schema.runParts.id, partId));
          if (direct.kind === "image") {
            return failReply(
              `I couldn't make that picture just now — ${direct.label} didn't serve it, and no image was made. No other picture model was tried, because you selected only this model — pick Brain and EKAM will try its picture models in order.`,
              directNote,
            );
          }
          return failReply(
            `${direct.label} couldn't answer just now, so there is no reply this time. No other model was tried, because you selected only this model — try again, pick another model, or pick Brain to let EKAM work normally.`,
            `${directNote} The picked model failed: ${detail.slice(0, 200)}`,
          );
        }
      }

      try {
        // 0. ONE Brain decides MULTIPLY / DIVIDE / SINGLE (flagship).
        //    It falls back to DIVIDE — the current behaviour — if the
        //    decision could not be read. The engine sees the
        //    attachment context as source material.
        // Routing priority: explicit code and simple tasks are decided
        // deterministically (classification budget 8s, runs instantly)
        // and never wait on the ONE Brain; everything else is classified
        // by the brain inside its 8s budget.
        const classStarted = Date.now();
        const intent = routeIntent(args.content);
        const fastPlan = fastPathPlan(args.content, settings.seats);
        execLog.add({ stage: "brain-classification", seat: intent, ms: Date.now() - classStarted, ok: true, detail: `budget ${BUDGET_MS.brainClassification / 1000}s` });
        const modeDecision = fastPlan
          ? { decision: { mode: "DIVIDE" as const, capability: null, reason: "" }, note: intent === "code" ? "Routing: explicit code request — code seat, never image." : "Routing: simple task — single seat, no division." }
          : await decideOneBrainMode(ctx, user.id, conn, taskForEngine, settings, { deadlineAt: overallDeadline, log: execLog });
        const modeNote = modeDecision.note;
        execLog.route = `${intent}/${modeDecision.decision.mode.toLowerCase()}`;

        // 1. Divide (or answer directly, on the fast path) — or build
        //    the one part the ONE Brain named for MULTIPLY / SINGLE.
        let plan: Plan;
        let dividerNote: string;
        let multiplyOutcome: { text: string; model: string; latencyMs: number; note: string } | null = null;
        if (modeDecision.decision.mode === "MULTIPLY" && modeDecision.decision.capability) {
          const cap = CAP_BY_KEY.get(modeDecision.decision.capability)!;
          const goal = taskForEngine.trim().slice(0, 300) || "Complete the task";
          plan = { goal, parts: [{ capability: cap.key, title: "Answer", instruction: taskForEngine }] };
          dividerNote = `${modeNote} ${settingsSummaryLine(settings)}`;
          // Run the SAME part on three models; the ONE Brain judges the
          // best. If multiplying fails outright, fall through to the
          // normal one-part dispatch below instead of failing the run.
          try {
            multiplyOutcome = await multiplyPart(ctx, user.id, conn, cap, goal, taskForEngine, attachmentContext, settings, { deadlineAt: overallDeadline, log: execLog });
          } catch {
            multiplyOutcome = null;
          }
        } else if (modeDecision.decision.mode === "SINGLE" && modeDecision.decision.capability) {
          const goal = taskForEngine.trim().slice(0, 300) || "Complete the task";
          plan = { goal, parts: [{ capability: modeDecision.decision.capability, title: "Answer", instruction: taskForEngine }] };
          dividerNote = `${modeNote} ${settingsSummaryLine(settings)}`;
        } else {
          // DIVIDE (or fallback): Qwen divides as today.
          const divided = await divideTask(ctx, user.id, conn, taskForEngine, settings, { deadlineAt: overallDeadline, log: execLog, routeText: args.content });
          plan = divided.plan;
          dividerNote = `${modeNote} ${divided.note} ${settingsSummaryLine(settings)}`;
        }
        await db
          .update(schema.runs)
          .set({ goal: plan.goal, planJson: JSON.stringify(plan), dividerNote })
          .where(eq(schema.runs.id, runId));

        const partRows: Array<{ id: number; cap: Capability; part: PlanPart }> = [];
        for (let i = 0; i < plan.parts.length; i++) {
          const part = plan.parts[i]!;
          const cap = CAP_BY_KEY.get(part.capability) ?? DIVIDER_CAP;
          const r = await db
            .insert(schema.runParts)
            .values({ runId, orderIndex: i, capabilityKey: cap.key, capabilityLabel: cap.label, title: part.title, instruction: part.instruction, status: "pending" })
            .returning({ id: schema.runParts.id });
          partRows.push({ id: r[0]!.id, cap, part });
        }

        // 2. Dispatch in parallel across the seat models — each
        //    specialist sees only the goal line and its own instruction.
        // Echo guard: a reply that only repeats the user's own words
        // counts as FAILED (it happened with short greetings on the
        // fast seat), is recorded as a failure, and is retried once on
        // the flagship with a never-repeat instruction.
        const normEcho = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
        const isEchoOf = (reply: string, task: string): boolean => {
          const r = normEcho(reply);
          const t = normEcho(task);
          if (!r || !t) return false;
          if (r === t) return true;
          if (t.length <= 60 && r.length <= t.length + 5 && (r.startsWith(t) || t.startsWith(r))) return true;
          return false;
        };
        // Independent parts run CONCURRENTLY, each specialist inside
        // its 35s budget (a single part may use the unused allocation
        // inside the 90s overall cap), collected with allSettled so
        // partial results survive and missing parts are named.
        const settled = await Promise.allSettled(
          partRows.map(async ({ id, cap, part }) => {
            const partDeadline = plan.parts.length === 1 ? overallDeadline - 1000 : Math.min(overallDeadline, Date.now() + BUDGET_MS.specialist);
            if (multiplyOutcome) {
              // MULTIPLY already ran for this single part — the ONE
              // Brain judged the best answer. Record it like a normal
              // dispatch would and use it as this part's output.
              await db
                .update(schema.runParts)
                .set({ status: "done", output: multiplyOutcome.text, routeLabel: routeLabelFor(multiplyOutcome.model), latencyMs: multiplyOutcome.latencyMs })
                .where(eq(schema.runParts.id, id));
              return { capabilityLabel: cap.label, title: part.title, output: multiplyOutcome.text as string | null };
            }
            const taskOnce = part.instruction.trim() === plan.goal.trim() ? plan.goal : `Goal: ${plan.goal}\n\nYour part: ${part.instruction}`;
            const userMsg = `${taskOnce}${attachmentContext ? `\n\nMaterial the user attached to this message (read by the system from their files — use what applies to your part):\n${attachmentContext.slice(0, 6000)}` : ""}\n\n${thinkingNote(settings.thinking)}\n${lengthNote(settings.length)}`;
            try {
              let out = await callWithLearning(ctx, user.id, conn, cap, cap.system, userMsg, {
                maxTokens: budgets.partTokens,
                temperature: budgets.temperature,
                timeoutMs: Math.max(BUDGET_MS.specialist, remainingMs(partDeadline)),
                deadlineAt: partDeadline,
                log: execLog,
                stage: "specialist",
                race: partRows.length === 1 ? 2 : 1,
              });
              if (isEchoOf(out.text, plan.goal) || isEchoOf(out.text, part.instruction)) {
                await recordLearning(ctx, user.id, cap.key, out.model, false, out.latencyMs);
                const retry = await callWithLearning(ctx, user.id, conn, { ...cap, models: [FLAGSHIP] }, `${cap.system}\n\nNever repeat the user's own words back to them. Answer in your own words.`, userMsg, {
                  maxTokens: budgets.partTokens,
                  temperature: budgets.temperature,
                  timeoutMs: Math.max(BUDGET_MS.specialist, remainingMs(partDeadline)),
                  deadlineAt: partDeadline,
                  log: execLog,
                  stage: "specialist-echo-retry",
                }).catch(() => null);
                if (retry && !isEchoOf(retry.text, plan.goal) && !isEchoOf(retry.text, part.instruction)) {
                  out = retry;
                  await recordLearning(ctx, user.id, cap.key, retry.model, true, retry.latencyMs);
                } else {
                  if (retry) await recordLearning(ctx, user.id, cap.key, retry.model, false, retry.latencyMs);
                  await db.update(schema.runParts).set({ status: "failed", errorNote: "The specialist only repeated the task back, so its output was discarded." }).where(eq(schema.runParts.id, id));
                  return { capabilityLabel: cap.label, title: part.title, output: null as string | null };
                }
              } else {
                await recordLearning(ctx, user.id, cap.key, out.model, true, out.latencyMs);
              }
              await db
                .update(schema.runParts)
                .set({ status: "done", output: out.text, routeLabel: routeLabelFor(out.model), latencyMs: out.latencyMs })
                .where(eq(schema.runParts.id, id));
              return { capabilityLabel: cap.label, title: part.title, output: out.text as string | null };
            } catch (e) {
              const msg = e instanceof Error ? e.message.slice(0, 300) : "failed";
              const firstModel = cap.models[0];
              if (firstModel) await recordLearning(ctx, user.id, cap.key, firstModel, false, 0);
              await db.update(schema.runParts).set({ status: "failed", errorNote: msg }).where(eq(schema.runParts.id, id));
              return { capabilityLabel: cap.label, title: part.title, output: null as string | null };
            }
          }),
        );
        const results = settled.map((r, i) => {
          if (r.status === "fulfilled") return r.value;
          const row = partRows[i]!;
          return { capabilityLabel: row.cap.label, title: row.part.title, output: null as string | null };
        });

        const doneCount = results.filter((r) => r.output).length;
        if (doneCount === 0) {
          return failReply(
            "I couldn't get an answer this time — every NVIDIA route failed. Check in Developer setup that your key is still accepted, then try again.",
            "Every specialist call failed through your NVIDIA key.",
          );
        }

        // 3. Auto-combine into one reply. Any honest attachment notes
        //    (an unseen photo, an unreadable document) are appended to
        //    the reply itself — stated, never hidden.
        const combined = await combineParts(ctx, user.id, conn, taskForEngine, plan, results, settings, { deadlineAt: overallDeadline, log: execLog });
        const failedTitles = results.filter((r) => !r.output).map((r) => r.title);
        const partialNote = failedTitles.length > 0 && doneCount > 0 && plan.parts.length > 1
          ? [`One part couldn't be finished this time (${failedTitles.join(", ")}) — the rest is above, and the missing part wasn't invented. Ask again for that part if you still need it.`]
          : [];
        const allNotes = [...honestNotes, ...partialNote];
        const replyText = allNotes.length > 0 ? `${combined.text}\n\n${allNotes.join("\n")}` : combined.text;
        // Final safety net: a bare echo of the user's own message never
        // ships as the reply.
        let finalReply = replyText;
        if (isEchoOf(replyText, args.content || "")) {
          const greet = /^(hi|hii+|hello|hey|namaste|namaskar|good\s(morning|afternoon|evening)|yo)\b/i.test((args.content || "").trim());
          finalReply = greet
            ? "Hello! How can I help you today?"
            : "I didn't quite catch that — could you say a bit more about what you'd like me to do?";
        }
        // Mixed task (text + picture): the picture is a bonus, never
        // the whole job. The text is already ready, so try the picture
        // now. If it works, it is attached to this same reply. If it
        // fails, the text still ships — with one honest line about the
        // picture — instead of the image error eating the whole run.
        // The ONE Brain's mode decision is already recorded in the run
        // detail above, so it survives even when the picture fails.
        let mixedImage: { bytes: Uint8Array; contentType: string } | null = null;
        if (mixedTask) {
          try {
            const img = await generateImageNvidia(conn.apiKey, args.content, undefined, { deadlineAt: overallDeadline, log: execLog });
            mixedImage = img;
          } catch (e) {
            const detail = e instanceof Error ? e.message.slice(0, 200) : "the image endpoint did not answer";
            finalReply = `${finalReply}\n\nI couldn't make the picture for this — ${detail}.`;
          }
        }
        await db
          .update(schema.runs)
          .set({ status: "done", finalResult: finalReply, combinerNote: `${multiplyOutcome ? `${combined.note} ${multiplyOutcome.note}` : combined.note} ${execLog.summary()}`, totalLatencyMs: Date.now() - startedAll })
          .where(eq(schema.runs.id, runId));
        const replyIns = await db
          .insert(schema.chatMessages)
          .values({ chatId, role: "assistant", content: finalReply, runId })
          .returning({ id: schema.chatMessages.id });
        if (mixedImage) {
          const ext = mixedImage.contentType.includes("png") ? "png" : "jpg";
          const blobKey = `chat-generated/${chatId}/${replyIns[0]!.id}-image.${ext}`;
          await ctx.blobs.put(blobKey, mixedImage.bytes, { contentType: mixedImage.contentType });
          await db.insert(schema.chatAttachments).values({
            messageId: replyIns[0]!.id,
            chatId,
            userId: user.id,
            fileName: `ekam-image.${ext}`,
            mimeType: mixedImage.contentType,
            kind: "image",
            sizeBytes: mixedImage.bytes.length,
            blobKey,
            extractedText: null,
          });
        }
        ctx.invalidateQueries();
        execLog.flush("done");
        return { ok: true, chatId, message: "Done." };
      } catch (e) {
        const msg = e instanceof Error ? e.message.slice(0, 300) : "unknown error";
        return failReply(
          "Something went wrong while working on that — your message is saved here, and the details are in “How this was made”.",
          `The run could not complete: ${msg}`,
        );
      }
    },
  }),

  getRun: defineAction({
    request: z.object({ token: z.string().min(1).max(200), runId: z.number().int().positive() }),
    response: z.object({ run: runShape.nullable() }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { run: null };
      return { run: await loadRun(ctx, args.runId, user.id) };
    },
  }),

  getLearning: defineAction({
    request: z.object({ token: z.string().min(1).max(200) }),
    response: z.object({
      stats: z.array(
        z.object({
          capabilityKey: z.string(),
          capabilityLabel: z.string(),
          routeLabel: z.string(),
          sent: z.number(),
          done: z.number(),
          failed: z.number(),
          typicalMs: z.number().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await userForToken(ctx, args.token);
      if (!user) return { stats: [] };
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.learningStats).where(eq(schema.learningStats.userId, user.id)).orderBy(asc(schema.learningStats.capabilityKey));
      return {
        stats: rows
          // Rows earned under the old multi-provider engine name their
          // old providers in routeClass — those are inert history from
          // before the NVIDIA-only rebuild and are not shown.
          .filter((r) => r.routeClass.includes("/"))
          .map((r) => ({
            capabilityKey: r.capabilityKey,
            capabilityLabel: r.capabilityKey === "direct" ? "Direct model picker" : (CAP_BY_KEY.get(r.capabilityKey)?.label ?? r.capabilityKey),
            routeLabel: r.capabilityKey === "direct" ? r.routeClass : routeLabelFor(r.routeClass),
            sent: r.sent,
            done: r.done,
            failed: r.failed,
            typicalMs: r.done > 0 ? Math.round(r.totalLatencyMs / r.done) : null,
          })),
      };
    },
  }),
} satisfies ActionsModule;
