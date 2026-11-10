import { z } from 'zod';
import { ERUPTION_STAGES, type EruptionStage } from '../formulas/eruption';

/** One eruption cycle (ISO times). */
export const eruptionCycleSchema = z.object({
  warningAt: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  materialEndsAt: z.string(),
});
export type EruptionCycle = z.infer<typeof eruptionCycleSchema>;

/**
 * World-wide state of the Ring of Fire's Wrath event. `cycles` = every cycle not finished yet
 * (current and the next scheduled one); clients derive the stage and countdown from them with
 * `worldEruptionStage`.
 */
export const eruptionViewSchema = z.object({
  stage: z.enum(ERUPTION_STAGES),
  /** ISO end of the current stage (null when idle). */
  stageEndsAt: z.string().nullable(),
  /** ISO start of the next warning (null when nothing is scheduled). */
  nextWarningAt: z.string().nullable(),
  cycles: z.array(eruptionCycleSchema),
  center: z.object({ x: z.number().int(), y: z.number().int() }),
  radius: z.number(),
});
export type EruptionView = z.infer<typeof eruptionViewSchema>;

/** Payload of the `eruption:changed` socket event (sent to everyone on every stage change). */
export interface EruptionChangedEvent {
  eruption: EruptionView;
  /** The stage that just began. */
  stage: EruptionStage;
}
