import { notFound, redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getRule } from "@/modules/automation/rules.service";
import { PageHeader } from "@/components/ui";
import { RuleForm } from "../../rule-form";

export const dynamic = "force-dynamic";

export default async function EditAutomationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  if (!can(ctx.role, "manage")) redirect("/automations");
  const rule = await getRule(ctx, id);
  if (!rule) notFound();

  return (
    <>
      <PageHeader title={`Editar — ${rule.name}`} description="Gatilho → Condições → Ações." />
      <RuleForm rule={rule} />
    </>
  );
}
