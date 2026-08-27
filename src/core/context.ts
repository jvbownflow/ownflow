// server-only: this module must never be imported by a client component.
import type { Database } from "./db";

/**
 * The authenticated caller + their organization. Every use-case takes an
 * ActorContext — authorization is checked server-side, never in the UI.
 */
export interface ActorContext {
  organizationId: string;
  userId: string;
  role: Role;
  db: Database;
}

export type Role = "owner" | "admin" | "manager" | "member" | "viewer";
export type Action = "read" | "create" | "update" | "delete" | "approve" | "manage";

// Static role capability matrix. Kept in code for now; role_permissions table
// exists for future per-org customization.
const MATRIX: Record<Role, Record<Action, boolean>> = {
  owner: { read: true, create: true, update: true, delete: true, approve: true, manage: true },
  admin: { read: true, create: true, update: true, delete: true, approve: true, manage: true },
  manager: { read: true, create: true, update: true, delete: false, approve: true, manage: false },
  member: { read: true, create: true, update: true, delete: false, approve: false, manage: false },
  viewer: { read: true, create: false, update: false, delete: false, approve: false, manage: false },
};

export function can(role: Role, action: Action): boolean {
  return MATRIX[role][action];
}
