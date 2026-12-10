import { z } from 'zod';

/**
 * WHAT THE SURFACE LAB SAVES (owner 2026-12-10: "farklı dokular, farklı parlaklıklar… kendim beğendiğim gibi ayarlasam").
 * One setting per library material, named as the pipeline names it (`alu`, `paint.alloy`: group materials carry their
 * group), and the studio around it. Written to assets/pipeline/look-tune.json by the dev server; the pipeline's look
 * table is then updated from it by hand.
 */
export const LabSetting = z.object({
  pattern: z.string().min(1).max(80),
  metres: z.number().min(0.05).max(20),
  contrast: z.number().min(0).max(4),
  bump: z.number().min(0).max(4),
  colour: z.string().regex(/^#[0-9a-f]{6}$/i),
  metallic: z.number().min(0).max(1),
  roughness: z.number().min(0).max(1),
  emission: z.number().min(0).max(10),
  wear: z.number().min(0).max(1),
}).strict();
export type LabSetting = z.infer<typeof LabSetting>;

export const LabTune = z.object({
  model: z.string().min(1).max(60),
  sky: z.string().min(1).max(30),
  reflection: z.number().min(0).max(4),
  exposure: z.number().min(0.1).max(4),
  materials: z.record(z.string().min(1).max(40), LabSetting),
}).strict();
export type LabTune = z.infer<typeof LabTune>;
