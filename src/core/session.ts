// server-only: this module must never be imported by a client component.
import { cookies } from "next/headers";
import { getDatabase } from "./db";
import type { ActorContext, Role } from "./context";

/**
 * DEV session resolution. Real authentication (Supabase Auth) is Phase F.
 * Until then the active user is chosen via the `ownflow_dev_user` cookie,
 * defaulting to the demo organization owner. Authorization checks downstream
 * are already real and server-side — only the *authentication* step is stubbed.
 */
const DEMO_ORG_SLUG = "acme-demo";

export async function getActorContext(): Promise<ActorContext> {
  const db = getDatabase();
  const cookieStore = await cookies();
  const wantedEmail = cookieStore.get("ownflow_dev_user")?.value;

  const org = (
    await db.query<{ id: string }>("select id from organizations where slug = $1", [DEMO_ORG_SLUG])
  ).rows[0];
  if (!org) {
    throw new Error("Demo organization not found. Run `npm run db:seed`.");
  }

  const membership = (
    await db.query<{ user_id: string; role: Role; email: string }>(
      `select m.user_id, m.role, u.email
         from memberships m
         join users u on u.id = m.user_id
        where m.organization_id = $1
          and ($2::text is null or u.email = $2)
        order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end
        limit 1`,
      [org.id, wantedEmail ?? null],
    )
  ).rows[0];

  if (!membership) throw new Error("No membership found for demo organization.");

  return {
    organizationId: org.id,
    userId: membership.user_id,
    role: membership.role,
    db,
  };
}
