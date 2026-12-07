import { z } from 'zod';
import { DISCIPLINE_SLUGS } from './disciplines.ts';

/**
 * Canonical contract between connectors and the database.
 *
 * A connector returns self-contained events: each event carries the
 * descriptors of its series, competition and participants so the
 * EventUpserter can create/update them without any connector-side DB access.
 */

const isoUtc = z
  .string()
  .refine((s) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(s), {
    message: 'must be an ISO-8601 UTC timestamp ending with Z',
  });

export const EventStatusSchema = z.enum(['scheduled', 'tentative', 'live', 'finished', 'postponed', 'cancelled']);
export type EventStatus = z.infer<typeof EventStatusSchema>;

export const EventKindSchema = z.enum(['match', 'race', 'session', 'container']);
export type EventKind = z.infer<typeof EventKindSchema>;

/**
 * A series is the stable, season-independent thing users subscribe to
 * ("Champions League", "RLCS", "F1 World Championship").
 * Its slug must be globally unique and never change between seasons.
 */
export const SeriesInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  name: z.string().min(1),
});
export type SeriesInput = z.infer<typeof SeriesInputSchema>;

/** A competition is one season/edition of a series, as identified by the source. */
export const CompetitionInputSchema = z.object({
  externalId: z.string().min(1),
  name: z.string().min(1),
  season: z.string().optional(),
});
export type CompetitionInput = z.infer<typeof CompetitionInputSchema>;

export const ParticipantInputSchema = z.object({
  externalId: z.string().min(1),
  type: z.enum(['team', 'player', 'country']),
  name: z.string().min(1),
  shortName: z.string().optional(),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  logoUrl: z.url().optional(),
});
export type ParticipantInput = z.infer<typeof ParticipantInputSchema>;

export const EventSlotInputSchema = z.object({
  slot: z.number().int().min(1),
  /** Absent when the slot is not yet known (TBD). */
  participant: ParticipantInputSchema.optional(),
  /** Shown when the participant is unknown, e.g. "Winner UB Final". */
  label: z.string().optional(),
  score: z.string().optional(),
});
export type EventSlotInput = z.infer<typeof EventSlotInputSchema>;

export const StreamSchema = z.object({
  url: z.url(),
  language: z.string().optional(),
  official: z.boolean().optional(),
  main: z.boolean().optional(),
});
export type Stream = z.infer<typeof StreamSchema>;

export const NormalizedEventInputSchema = z.object({
  /** Connector id, e.g. "pandascore". Unique with externalId. */
  source: z.string().min(1),
  externalId: z.string().min(1),
  discipline: z.enum(DISCIPLINE_SLUGS),
  series: SeriesInputSchema,
  competition: CompetitionInputSchema,
  /** External id (same source) of a container event, e.g. an F1 Grand Prix. */
  parentExternalId: z.string().optional(),
  kind: EventKindSchema,
  title: z.string().min(1),
  status: EventStatusSchema,
  startAt: isoUtc,
  endAt: isoUtc.optional(),
  /**
   * True when only the date is known (e.g. football-data "SCHEDULED" matches,
   * which carry a 00:00Z placeholder). Rendered as an all-day event.
   */
  timeTbd: z.boolean().default(false),
  tags: z.array(z.string().regex(/^[a-z0-9_]+$/)).default([]),
  slots: z.array(EventSlotInputSchema).default([]),
  streams: z.array(StreamSchema).default([]),
  /** Source page for humans (match page, race page...). */
  url: z.url().optional(),
  venue: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type NormalizedEventInput = z.input<typeof NormalizedEventInputSchema>;
export type NormalizedEvent = z.output<typeof NormalizedEventInputSchema>;
