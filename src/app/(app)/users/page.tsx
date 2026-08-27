import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listMembers } from "@/modules/identity/service";
import { Card, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { InviteForm } from "./invite-form";
import { ActiveToggle, RoleSelect } from "./member-controls";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<string, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  manager: "Gestor",
  member: "Membro",
  viewer: "Leitor",
};

export default async function UsersPage() {
  const ctx = await getActorContext();
  const members = await listMembers(ctx);
  const canManage = can(ctx.role, "manage");

  return (
    <>
      <PageHeader
        title="Usuários e permissões"
        description="Autenticação real é conectada na Fase F; papéis e autorização já valem no servidor."
      />

      {canManage ? (
        <Card className="px-4 py-4 mb-6">
          <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-wide mb-3">Adicionar membro</h2>
          <InviteForm />
        </Card>
      ) : null}

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-muted border-b border-border">
              <th className="px-4 py-2 font-medium">Nome</th>
              <th className="px-4 py-2 font-medium">E-mail</th>
              <th className="px-4 py-2 font-medium">Papel</th>
              <th className="px-4 py-2 font-medium">Situação</th>
              <th className="px-4 py-2 font-medium">Desde</th>
              {canManage ? <th className="px-4 py-2 font-medium" /> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isSelf = m.user_id === ctx.userId;
              const editable = canManage && !isSelf && m.role !== "owner";
              return (
                <tr key={m.user_id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 text-ink">
                    {m.full_name}
                    {isSelf ? <span className="text-ink-subtle text-xs"> (você)</span> : null}
                  </td>
                  <td className="px-4 py-2 text-ink-muted">{m.email}</td>
                  <td className="px-4 py-2">
                    {editable ? (
                      <RoleSelect userId={m.user_id} role={m.role} />
                    ) : (
                      <span className="text-ink">{ROLE_LABEL[m.role] ?? m.role}</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={m.is_active ? "sent" : "cancelled"} />
                    <span className="ml-1 text-xs text-ink-subtle">
                      {m.is_active ? "ativo" : "inativo"}
                      {!m.auth_user_id ? " · pendente login" : ""}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-ink-muted">{formatDate(m.created_at)}</td>
                  {canManage ? (
                    <td className="px-4 py-2 text-right">
                      {editable ? <ActiveToggle userId={m.user_id} active={m.is_active} /> : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}
