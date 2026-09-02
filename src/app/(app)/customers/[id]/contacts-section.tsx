"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createContactAction, deleteContactAction, updateContactAction } from "../actions";
import { emptyFormState } from "@/components/form";

export interface ContactValue {
  id: string;
  name: string;
  role_title: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
}

export function ContactsSection({
  customerId,
  contacts,
  canWrite,
  canDelete,
}: {
  customerId: string;
  contacts: ContactValue[];
  canWrite: boolean;
  canDelete: boolean;
}) {
  const [adding, setAdding] = useState(false);

  return (
    <div>
      {contacts.length === 0 ? (
        <div className="px-3 py-3 text-sm text-ink-muted">Sem contatos.</div>
      ) : (
        contacts.map((c) => (
          <ContactRow key={c.id} customerId={customerId} contact={c} canWrite={canWrite} canDelete={canDelete} />
        ))
      )}
      {canWrite ? (
        adding ? (
          <ContactForm customerId={customerId} onDone={() => setAdding(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="w-full text-left px-3 py-2 text-xs text-brand hover:underline"
          >
            + Adicionar contato
          </button>
        )
      ) : null}
    </div>
  );
}

function ContactRow({
  customerId,
  contact,
  canWrite,
  canDelete,
}: {
  customerId: string;
  contact: ContactValue;
  canWrite: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [deleteState, deleteAction] = useActionState(deleteContactAction, emptyFormState);

  if (editing) {
    return (
      <ContactForm customerId={customerId} contact={contact} onDone={() => setEditing(false)} />
    );
  }

  return (
    <div className="px-3 py-2 flex items-center justify-between gap-3 text-sm border-b border-border last:border-0">
      <div>
        <span className="text-ink">{contact.name}</span>
        {contact.is_primary ? <span className="ml-1.5 text-xs text-brand">principal</span> : null}
        <div className="text-ink-muted text-xs">{contact.role_title ?? contact.email ?? contact.phone}</div>
      </div>
      {canWrite || canDelete ? (
        <div className="flex items-center gap-2 shrink-0">
          {canWrite ? (
            <button type="button" onClick={() => setEditing(true)} className="text-xs text-brand hover:underline">
              Editar
            </button>
          ) : null}
          {canDelete ? (
            <form action={deleteAction}>
              <input type="hidden" name="contactId" value={contact.id} />
              <input type="hidden" name="customerId" value={customerId} />
              <button type="submit" className="text-xs text-ink-subtle hover:text-critical">
                Remover
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
      {deleteState.error ? <span className="text-xs text-critical">{deleteState.error}</span> : null}
    </div>
  );
}

function ContactForm({
  customerId,
  contact,
  onDone,
}: {
  customerId: string;
  contact?: ContactValue;
  onDone: () => void;
}) {
  const editing = !!contact;
  const [state, action] = useActionState(editing ? updateContactAction : createContactAction, emptyFormState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form ref={ref} action={action} className="px-3 py-3 border-b border-border last:border-0 space-y-2">
      <input type="hidden" name="customerId" value={customerId} />
      {editing ? <input type="hidden" name="contactId" value={contact.id} /> : null}
      {state.error ? <div className="text-xs text-critical">{state.error}</div> : null}
      <div className="grid grid-cols-2 gap-2">
        <input
          name="name"
          required
          placeholder="Nome"
          defaultValue={contact?.name}
          className="rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
        />
        <input
          name="roleTitle"
          placeholder="Cargo"
          defaultValue={contact?.role_title ?? ""}
          className="rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
        />
        <input
          name="email"
          type="email"
          placeholder="E-mail"
          defaultValue={contact?.email ?? ""}
          className="rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
        />
        <input
          name="phone"
          placeholder="Telefone"
          defaultValue={contact?.phone ?? ""}
          className="rounded-sm border border-border-strong bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
        />
      </div>
      <label className="flex items-center gap-1.5 text-xs text-ink-muted">
        <input type="checkbox" name="isPrimary" defaultChecked={contact?.is_primary} /> Contato principal
      </label>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          className="rounded-sm border border-border-strong px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          {editing ? "Salvar" : "Adicionar"}
        </button>
        <button type="button" onClick={onDone} className="text-sm text-ink-muted hover:text-ink">
          Cancelar
        </button>
      </div>
    </form>
  );
}
