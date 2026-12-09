import { z } from "zod";
import type { ColumnSettings } from "./settings";

/** Stretch: named column settings, kept in this browser, and usable from /workbench. */
const KEY = "workbench:presets";

const PresetSchema = z.object({
  name: z.string().min(1),
  settings: z.object({
    system: z.string(),
    modelId: z.string(),
    sampling: z.object({
      temperature: z.number(),
      topP: z.number(),
      maxNewTokens: z.number(),
      repetitionPenalty: z.number(),
    }),
    thinking: z.boolean(),
  }),
});
export interface Preset extends z.infer<typeof PresetSchema> {}

/** Saved presets. A broken entry (hand-edited storage) is skipped, not thrown. */
export const loadPresets = (): readonly Preset[] => {
  const parsed = z.array(z.unknown()).safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
  return parsed.success
    ? parsed.data.flatMap((p) => {
        const r = PresetSchema.safeParse(p);
        return r.success ? [r.data] : [];
      })
    : [];
};

/** Saves (or replaces) a preset by name. */
export const savePreset = (name: string, settings: ColumnSettings): void => {
  const others = loadPresets().filter((p) => p.name !== name);
  localStorage.setItem(KEY, JSON.stringify([...others, { name, settings }]));
};
