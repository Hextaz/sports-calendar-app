import { DISCIPLINES } from '@sc/shared';
import { sql } from 'drizzle-orm';
import type { Db } from '../client.ts';
import { disciplines, organizations } from '../schema.ts';
import { ORGANIZATIONS, type OrganizationSeed } from './organizations.ts';

/** Idempotent: safe to run at every worker start. */
export async function seedCatalog(db: Db, orgs: OrganizationSeed[] = ORGANIZATIONS): Promise<void> {
  await db
    .insert(disciplines)
    .values(DISCIPLINES.map((d) => ({ slug: d.slug, name: d.name, category: d.category })))
    .onConflictDoUpdate({
      target: disciplines.slug,
      set: { name: sql`excluded.name`, category: sql`excluded.category` },
    });

  if (orgs.length) {
    await db
      .insert(organizations)
      .values(orgs.map((o) => ({ slug: o.slug, name: o.name, countryCode: o.countryCode ?? null })))
      .onConflictDoUpdate({
        target: organizations.slug,
        set: { name: sql`excluded.name`, countryCode: sql`excluded.country_code` },
      });
  }
  await applyOrganizationMap(db, orgs);
}

/** Link participants to organizations according to the curated map. */
export async function applyOrganizationMap(db: Db, orgs: OrganizationSeed[] = ORGANIZATIONS): Promise<void> {
  const pairs = orgs.flatMap((o) => o.members.map((ref) => ({ slug: o.slug, ref })));
  if (!pairs.length) return;
  const values = sql.join(
    pairs.map((p) => sql`(${p.slug}, ${p.ref})`),
    sql`, `,
  );
  await db.execute(sql`
    update participants p
    set organization_id = o.id
    from (values ${values}) as m(org_slug, ref)
    join organizations o on o.slug = m.org_slug
    where p.source || ':' || p.external_id = m.ref
      and p.organization_id is distinct from o.id
  `);
}
