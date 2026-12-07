import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  smallserial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  bigserial,
} from 'drizzle-orm/pg-core';
import type { Stream } from '@sc/shared';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ------------------------------------------------------------------ */
/* Catalogue                                                          */
/* ------------------------------------------------------------------ */

export const disciplines = pgTable(
  'disciplines',
  {
    id: smallserial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    category: text('category', { enum: ['sport', 'esport'] }).notNull(),
  },
  (t) => [check('disciplines_category_chk', sql`${t.category} in ('sport','esport')`)],
);

/** Season-independent series users subscribe to (RLCS, Champions League, F1 WC). */
export const series = pgTable('series', {
  id: uuid('id').primaryKey().defaultRandom(),
  disciplineId: smallint('discipline_id')
    .notNull()
    .references(() => disciplines.id),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

/** One season/edition of a series, as identified by a source. */
export const competitions = pgTable(
  'competitions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    seriesId: uuid('series_id')
      .notNull()
      .references(() => series.id),
    disciplineId: smallint('discipline_id')
      .notNull()
      .references(() => disciplines.id),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    name: text('name').notNull(),
    season: text('season'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('competitions_source_ext_uq').on(t.source, t.externalId)],
);

/**
 * A club/brand spanning several disciplines (Gentle Mates, Karmine Corp...).
 * Sources expose one team per game (and sometimes several over time), so
 * "follow M8" needs this grouping. Populated from the curated seed file.
 */
export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  countryCode: text('country_code'),
  createdAt: createdAt(),
});

export const participants = pgTable(
  'participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    disciplineId: smallint('discipline_id')
      .notNull()
      .references(() => disciplines.id),
    organizationId: uuid('organization_id').references(() => organizations.id, { onDelete: 'set null' }),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    type: text('type', { enum: ['team', 'player', 'country'] }).notNull(),
    name: text('name').notNull(),
    shortName: text('short_name'),
    countryCode: text('country_code'),
    logoUrl: text('logo_url'),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('participants_source_ext_uq').on(t.source, t.externalId),
    index('participants_org_idx').on(t.organizationId),
    index('participants_discipline_idx').on(t.disciplineId),
  ],
);

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

export const EVENT_STATUSES = ['scheduled', 'tentative', 'live', 'finished', 'postponed', 'cancelled'] as const;
export const EVENT_KINDS = ['match', 'race', 'session', 'container'] as const;

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    disciplineId: smallint('discipline_id')
      .notNull()
      .references(() => disciplines.id),
    seriesId: uuid('series_id')
      .notNull()
      .references(() => series.id),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id),
    parentEventId: uuid('parent_event_id').references((): AnyPgColumn => events.id, { onDelete: 'set null' }),
    source: text('source').notNull(),
    externalId: text('external_id').notNull(),
    kind: text('kind', { enum: EVENT_KINDS }).notNull(),
    title: text('title').notNull(),
    status: text('status', { enum: EVENT_STATUSES }).notNull(),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }),
    timeTbd: boolean('time_tbd').notNull().default(false),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    streams: jsonb('streams').$type<Stream[]>().notNull().default(sql`'[]'::jsonb`),
    url: text('url'),
    venue: text('venue'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    /** Hash of the calendar-relevant fields; a change bumps ics_sequence. */
    contentHash: text('content_hash').notNull(),
    icsSequence: integer('ics_sequence').notNull().default(0),
    /** Last sync run that returned this event (used to detect removals). */
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('events_source_ext_uq').on(t.source, t.externalId),
    index('events_start_idx').on(t.startAt),
    index('events_discipline_start_idx').on(t.disciplineId, t.startAt),
    index('events_series_start_idx').on(t.seriesId, t.startAt),
    index('events_tags_gin').using('gin', t.tags),
    check('events_status_chk', sql`${t.status} in ('scheduled','tentative','live','finished','postponed','cancelled')`),
    check('events_kind_chk', sql`${t.kind} in ('match','race','session','container')`),
  ],
);

export const eventParticipants = pgTable(
  'event_participants',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    slot: smallint('slot').notNull(),
    participantId: uuid('participant_id').references(() => participants.id, { onDelete: 'set null' }),
    label: text('label'),
    score: text('score'),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.slot] }), index('event_participants_participant_idx').on(t.participantId)],
);

/* ------------------------------------------------------------------ */
/* Users & views                                                      */
/* ------------------------------------------------------------------ */

/** Optional accounts: only used to sync views across devices. */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: createdAt(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userIdentities = pgTable(
  'user_identities',
  {
    provider: text('provider', { enum: ['discord', 'google'] }).notNull(),
    providerUserId: text('provider_user_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text('email'),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerUserId] }), index('user_identities_user_idx').on(t.userId)],
);

/**
 * A saved calendar. `slug` is the unguessable public id used in /v/:slug and
 * /ics/:slug.ics. Anonymous owners prove ownership with an edit token (only
 * its SHA-256 is stored); account owners via user_id.
 * `legacy`: an old calendar merged into the programme (#10). Its feeds are still
 * served; the app only lists it under « Anciens flux ».
 */
export const savedViews = pgTable(
  'saved_views',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    color: text('color'),
    config: jsonb('config').notNull(),
    editTokenHash: text('edit_token_hash').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    legacy: boolean('legacy').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    lastAccessedAt: timestamp('last_accessed_at', { withTimezone: true }),
  },
  (t) => [index('saved_views_user_idx').on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Observability                                                      */
/* ------------------------------------------------------------------ */

export const syncLogs = pgTable(
  'sync_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    source: text('source').notNull(),
    window: text('window', { enum: ['hot', 'cold'] }).notNull(),
    ok: boolean('ok').notNull(),
    fetched: integer('fetched').notNull().default(0),
    inserted: integer('inserted').notNull().default(0),
    updated: integer('updated').notNull().default(0),
    unchanged: integer('unchanged').notNull().default(0),
    cancelled: integer('cancelled').notNull().default(0),
    warnings: jsonb('warnings').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    error: text('error'),
    durationMs: integer('duration_ms').notNull(),
    ranAt: timestamp('ran_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sync_logs_source_ran_idx').on(t.source, t.ranAt)],
);
