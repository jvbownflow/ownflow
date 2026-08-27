import "server-only";
import { z } from "zod";
import type { ActorContext, Role } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit } from "@/core/events";

export interface Member {
  user_id: string;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  auth_user_id: string | null;
  created_at: string;
}

const ASSIGNABLE_ROLES: Role[] = ["admin", "manager", "member", "viewer"];

export async function listMembers(ctx: ActorContext): Promise<Member[]> {
  return (
    await ctx.db.query<Member>(
      `select u.id as user_id, u.full_name, u.email, m.role, u.is_active, u.auth_user_id, m.created_at
         from memberships m join users u on u.id = m.user_id
        where m.organization_id = $1
        order by case m.role
                   when 'owner' then 0 when 'admin' then 1 when 'manager' then 2
                   when 'member' then 3 else 4 end,
                 u.full_name`,
      [ctx.organizationId],
    )
  ).rows;
}

const inviteSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["admin", "manager", "member", "viewer"]),
});

/**
 * "Invite" a member. Real authentication is not connected yet (Phase F), so this
 * creates the application-side user + membership. When Supabase Auth is wired in,
 * the row is linked by email on first sign-in (auth_user_id).
 */
export async function inviteMember(ctx: ActorContext, input: unknown): Promise<Result<Member>> {
  if (!can(ctx.role, "manage")) {
    return err(new DomainError("forbidden", "Apenas administradores podem gerenciar a equipe."));
  }
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    let user = (
      await tx.query<{ id: string }>("select id from users where email = $1", [d.email])
    ).rows[0];
    if (!user) {
      user = (
        await tx.query<{ id: string }>(
          "insert into users (email, full_name) values ($1,$2) returning id",
          [d.email, d.fullName],
        )
      ).rows[0]!;
    }

    const existing = await tx.query(
      "select 1 from memberships where organization_id = $1 and user_id = $2",
      [ctx.organizationId, user.id],
    );
    if (existing.rows.length > 0) {
      return err(new DomainError("conflict", "Esta pessoa já faz parte da organização."));
    }

    await tx.query(
      "insert into memberships (organization_id, user_id, role) values ($1,$2,$3)",
      [ctx.organizationId, user.id, d.role],
    );
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "membership",
      entityId: user.id,
      action: "member_added",
      summary: `${d.fullName} adicionado à equipe como ${d.role}.`,
    });

    const member = (
      await tx.query<Member>(
        `select u.id as user_id, u.full_name, u.email, m.role, u.is_active, u.auth_user_id, m.created_at
           from memberships m join users u on u.id = m.user_id
          where m.organization_id = $1 and m.user_id = $2`,
        [ctx.organizationId, user.id],
      )
    ).rows[0]!;
    return ok(member);
  });
}

export async function changeMemberRole(
  ctx: ActorContext,
  userId: string,
  role: Role,
): Promise<Result<Member>> {
  if (!can(ctx.role, "manage")) {
    return err(new DomainError("forbidden", "Apenas administradores podem alterar papéis."));
  }
  if (!ASSIGNABLE_ROLES.includes(role)) {
    return err(new DomainError("validation", "Papel inválido. O papel 'owner' não é atribuível aqui."));
  }
  if (userId === ctx.userId) {
    return err(new DomainError("invalid_state", "Você não pode alterar o seu próprio papel."));
  }

  return ctx.db.transaction(async (tx) => {
    const current = (
      await tx.query<{ role: Role }>(
        "select role from memberships where organization_id = $1 and user_id = $2 for update",
        [ctx.organizationId, userId],
      )
    ).rows[0];
    if (!current) return err(new DomainError("not_found", "Membro não encontrado."));
    if (current.role === "owner") {
      return err(new DomainError("invalid_state", "O papel do proprietário não pode ser alterado."));
    }

    await tx.query(
      "update memberships set role = $3 where organization_id = $1 and user_id = $2",
      [ctx.organizationId, userId, role],
    );
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "membership",
      entityId: userId,
      action: "role_changed",
      summary: `Papel alterado: ${current.role} → ${role}.`,
    });

    const member = (
      await tx.query<Member>(
        `select u.id as user_id, u.full_name, u.email, m.role, u.is_active, u.auth_user_id, m.created_at
           from memberships m join users u on u.id = m.user_id
          where m.organization_id = $1 and m.user_id = $2`,
        [ctx.organizationId, userId],
      )
    ).rows[0]!;
    return ok(member);
  });
}

export async function setMemberActive(
  ctx: ActorContext,
  userId: string,
  active: boolean,
): Promise<Result<Member>> {
  if (!can(ctx.role, "manage")) {
    return err(new DomainError("forbidden", "Apenas administradores podem ativar/desativar membros."));
  }
  if (userId === ctx.userId) {
    return err(new DomainError("invalid_state", "Você não pode desativar a si mesmo."));
  }

  return ctx.db.transaction(async (tx) => {
    const membership = (
      await tx.query<{ role: Role }>(
        "select role from memberships where organization_id = $1 and user_id = $2",
        [ctx.organizationId, userId],
      )
    ).rows[0];
    if (!membership) return err(new DomainError("not_found", "Membro não encontrado."));
    if (membership.role === "owner") {
      return err(new DomainError("invalid_state", "O proprietário não pode ser desativado."));
    }

    await tx.query("update users set is_active = $2 where id = $1", [userId, active]);
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "user",
      entityId: userId,
      action: active ? "reactivated" : "deactivated",
      summary: `Membro ${active ? "reativado" : "desativado"}.`,
    });

    const member = (
      await tx.query<Member>(
        `select u.id as user_id, u.full_name, u.email, m.role, u.is_active, u.auth_user_id, m.created_at
           from memberships m join users u on u.id = m.user_id
          where m.organization_id = $1 and m.user_id = $2`,
        [ctx.organizationId, userId],
      )
    ).rows[0]!;
    return ok(member);
  });
}
