import "server-only";
import type { ActorContext } from "@/core/context";

export interface MemberOption {
  id: string;
  full_name: string;
  role: string;
}

export async function listMembers(ctx: ActorContext): Promise<MemberOption[]> {
  return (
    await ctx.db.query<MemberOption>(
      `select u.id, u.full_name, m.role
         from memberships m join users u on u.id = m.user_id
        where m.organization_id = $1 and u.is_active
        order by u.full_name`,
      [ctx.organizationId],
    )
  ).rows;
}

export interface CustomerOption {
  id: string;
  name: string;
}

export async function listCustomerOptions(ctx: ActorContext): Promise<CustomerOption[]> {
  return (
    await ctx.db.query<CustomerOption>(
      "select id, name from customers where organization_id = $1 and status <> 'archived' order by name",
      [ctx.organizationId],
    )
  ).rows;
}
