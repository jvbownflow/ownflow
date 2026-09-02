import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { PageHeader } from "@/components/ui";
import { RuleForm } from "../rule-form";

export const dynamic = "force-dynamic";

export default async function NewAutomationPage() {
  const ctx = await getActorContext();
  if (!can(ctx.role, "manage")) redirect("/automations");

  return (
    <>
      <PageHeader
        title="Nova automação"
        description="Gatilho → Condições → Ações. Sem condições, a regra dispara sempre que o gatilho ocorre."
      />
      <RuleForm />
    </>
  );
}
