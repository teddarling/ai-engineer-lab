import { z } from "zod";
import { TierSchema } from "./profile.ts";

/**
 * The model registry: data, validated with Zod. Each entry lists the download size
 * of every dtype it ships, so the app can show sizes before anything downloads.
 * Sizes are the ONNX files on the Hugging Face Hub (checked 2026-12-09); tokenizer
 * and config files add a few MB more.
 *
 * The registry lists candidates, not picks. Which model a module recommends at each
 * tier is decided by that module's evals.
 */

/** Weight formats. q4f16 needs shader-f16 on the GPU. */
export const DtypeSchema = z.enum(["q4", "q4f16", "q8", "fp16", "fp32"]);
export type Dtype = z.infer<typeof DtypeSchema>;

export const ModelFamilySchema = z.enum(["qwen3", "granite", "llama", "gpt-oss", "whisper"]);
export type ModelFamily = z.infer<typeof ModelFamilySchema>;

export const ModelTaskSchema = z.enum(["text-generation", "automatic-speech-recognition"]);
export type ModelTask = z.infer<typeof ModelTaskSchema>;

export const ModelEntrySchema = z.object({
  /** The Hugging Face model id. */
  id: z.string().min(1),
  label: z.string().min(1),
  family: ModelFamilySchema,
  task: ModelTaskSchema,
  minTier: TierSchema,
  /** Download bytes per dtype. Only the dtypes the export actually ships. */
  dtypes: z
    .partialRecord(DtypeSchema, z.int().positive())
    .refine((d) => Object.keys(d).length > 0, "List at least one dtype."),
  /** The model's context window in tokens (text models). */
  contextLength: z.int().positive().optional(),
  /** Part of the course's model pack: downloaded during the course at this tier. */
  inPack: z.boolean(),
  /** Loaded and checked in a real browser by the course author. */
  verified: z.boolean(),
  /** Too big to download from a default choice: the user must confirm the size first (G3). */
  optIn: z.boolean().optional(),
  /**
   * Thinking models (M04): "switch" if the chat template can turn thinking on and off
   * (Qwen3's enable_thinking), "always" if it can't. Missing means the model doesn't think.
   */
  thinking: z.enum(["switch", "always"]).optional(),
  /** Which modules use it. */
  usedIn: z.string(),
});
/** One model the course can run. */
export interface ModelEntry extends z.infer<typeof ModelEntrySchema> {}

/** Adds up a model's ONNX files. Kept next to the data so the sums are easy to check. */
const bytes = (...files: readonly number[]) => files.reduce((a, b) => a + b, 0);

const ENTRIES = [
  {
    id: "onnx-community/Qwen3-0.6B-ONNX",
    label: "Qwen3 0.6B",
    family: "qwen3",
    task: "text-generation",
    minTier: "G1",
    dtypes: { q4: 919_096_585, q4f16: 569_789_750, q8: 617_687_575 },
    contextLength: 40_960,
    inPack: true,
    verified: true,
    thinking: "switch",
    usedIn: "M01–M05",
  },
  {
    id: "onnx-community/granite-4.0-h-1b-ONNX",
    label: "Granite 4.0 H 1B",
    family: "granite",
    task: "text-generation",
    minTier: "G1",
    dtypes: {
      q4: bytes(2_367_982, 1_018_968_576),
      q4f16: bytes(2_440_176, 924_827_136),
      q8: bytes(2_375_212, 1_849_211_904),
    },
    contextLength: 131_072,
    inPack: true,
    verified: true,
    usedIn: "M01–M05",
  },
  {
    id: "onnx-community/Llama-3.2-1B-Instruct-ONNX",
    label: "Llama 3.2 1B Instruct",
    family: "llama",
    task: "text-generation",
    minTier: "G1",
    dtypes: {
      q4: bytes(149_112, 1_692_672_000),
      q4f16: bytes(149_790, 1_089_605_632),
      q8: 1_236_653_951,
    },
    contextLength: 131_072,
    // Module 02 only loads its tokenizer, to compare token counts. Module 05 downloads it.
    inPack: false,
    verified: true,
    usedIn: "M02 (tokenizer), M04–M05",
  },
  {
    id: "onnx-community/Llama-3.2-3B-Instruct-ONNX",
    label: "Llama 3.2 3B Instruct",
    family: "llama",
    task: "text-generation",
    minTier: "G1",
    // Checked on the Hub 2026-12-14: the model file plus its external data.
    dtypes: { q4: 3_405_686_568, q4f16: 2_407_617_315 },
    contextLength: 131_072,
    inPack: false,
    verified: true,
    usedIn: "M04",
  },
  {
    id: "onnx-community/Qwen3-4B-ONNX",
    label: "Qwen3 4B",
    family: "qwen3",
    task: "text-generation",
    // About 2.8 GB of weights: the top of what a G1 machine should run.
    minTier: "G1",
    // This export ships only q4f16 and fp16. Without shader-f16, the picker marks it too big.
    dtypes: { q4f16: 2_832_918_673, fp16: 8_055_751_912 },
    contextLength: 40_960,
    inPack: false,
    verified: true,
    thinking: "switch",
    usedIn: "M04",
  },
  {
    id: "onnx-community/Qwen3-4B-Thinking-2507-ONNX",
    label: "Qwen3 4B Thinking",
    family: "qwen3",
    task: "text-generation",
    minTier: "G1",
    dtypes: { q4: 2_906_688_506, q4f16: 2_587_797_889 },
    contextLength: 262_144,
    inPack: false,
    verified: true,
    // Its template opens <think> in the prompt, and there's no switch to turn it off.
    thinking: "always",
    usedIn: "M04 (thinking)",
  },
  {
    id: "onnx-community/gpt-oss-20b-ONNX",
    label: "gpt-oss 20B",
    family: "gpt-oss",
    task: "text-generation",
    minTier: "G3",
    // One 12.6 GB q4f16 export. Loaded and run on an M4 Max (48 GB) in the 2026-12-07 spike.
    dtypes: { q4f16: 12_624_046_638 },
    contextLength: 131_072,
    inPack: false,
    verified: true,
    optIn: true,
    // Reasons in an "analysis" channel before its "final" answer, always.
    thinking: "always",
    usedIn: "M04 (G3, opt-in)",
  },
  {
    id: "onnx-community/whisper-base",
    label: "Whisper base",
    family: "whisper",
    task: "automatic-speech-recognition",
    // Small enough for the WASM reference mode too.
    minTier: "W",
    // Encoder + merged decoder.
    dtypes: {
      q4: bytes(18_772_451, 123_602_419),
      q8: bytes(23_201_314, 53_693_315),
      fp16: bytes(41_332_612, 104_727_818),
    },
    inPack: true,
    verified: true,
    usedIn: "M02 (push-to-talk), M10",
  },
] as const satisfies readonly ModelEntry[];

/** Every model in the registry, parsed at startup. A bad entry is a bug, so it throws. */
export const REGISTRY: readonly ModelEntry[] = Object.freeze(
  ENTRIES.map((entry) => Object.freeze(ModelEntrySchema.parse(entry))),
);

/** Model ids the registry knows. */
export type ModelId = (typeof ENTRIES)[number]["id"];

/** The model Module 01 starts with: small and fast on G1. Later modules' evals pick others. */
export const STARTER_MODEL_ID: ModelId = "onnx-community/Qwen3-0.6B-ONNX";

/** Finds a registry entry by id. */
export const findModel = (
  id: string,
  registry: readonly ModelEntry[] = REGISTRY,
): ModelEntry | undefined => registry.find((m) => m.id === id);
