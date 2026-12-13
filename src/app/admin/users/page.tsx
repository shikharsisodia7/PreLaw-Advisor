import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/session";
import { getDb } from "@/lib/db/client";
import { searchUsers, USER_PAGE_SIZE } from "@/server/admin-users";
import { grantUserRole, revokeUserRole } from "@/server/actions/users";
import { backWith, str } from "@/server/forms";
import {
  AdminHeader,
  FilterBar,
  FilterField,
  Pager,
  ResultCount,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { Input } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";

export const metadata: Metadata = { title: "Users · Admin" };
export const dynamic = "force-dynamic";

const PATH = "/admin/users";
const ROLES = [
  { role: "admin", label: "Administrator" },
  { role: "data_reviewer", label: "Data reviewer" },
] as const;
type Role = (typeof ROLES)[number]["role"];

function href(q: string, page: number): string {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `${PATH}?${s}` : PATH;
}

/** Only a search term goes back into the redirect, never a caller-supplied path. */
function backTo(fd: FormData): string {
  return href(str(fd, "q").slice(0, 120), 1);
}

function roleOf(fd: FormData): Role {
  return str(fd, "role") === "admin" ? "admin" : "data_reviewer";
}

async function onGrant(fd: FormData) {
  "use server";
  const role = roleOf(fd);
  const res = await grantUserRole({ userId: str(fd, "userId"), role });
  backWith(backTo(fd), res, "Role granted.");
}

async function onRevoke(fd: FormData) {
  "use server";
  const role = roleOf(fd);
  const res = await revokeUserRole({ userId: str(fd, "userId"), role });
  backWith(backTo(fd), res, "Role revoked.");
}

/**
 * Accounts and their console roles. Administrators grant and revoke the admin and data-reviewer
 * roles here; every change is written to the audit log. Advisor roles are managed on the
 * Advisors page.
 */
export default async function UsersPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const me = await requireAdminPage(PATH);
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 120).trim();
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const { rows, total } = await searchUsers(getDb(), q, page);
  const pages = Math.max(1, Math.ceil(total / USER_PAGE_SIZE));
  return (
    <div className="space-y-5">
      <AdminHeader
        section="Users"
        title="Users and roles"
        description="Search accounts by email or name and grant or revoke the administrator and data-reviewer roles. Every change is recorded in the audit log. You cannot revoke your own administrator role."
      />
      <FlashMessage sp={sp} />
      <FilterBar reset={PATH} submitLabel="Search">
        <FilterField label="Email or name">
          <Input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Contains…"
            className="h-9 w-72 max-w-full"
          />
        </FilterField>
      </FilterBar>
      <ResultCount>
        <strong className="text-fg num">{total.toLocaleString()}</strong> account
        {total === 1 ? "" : "s"}
        {pages > 1 ? ` · page ${page} of ${pages}` : ""}
      </ResultCount>
      {rows.length === 0 ? (
        <EmptyState title="No accounts found">No account matches that email or name.</EmptyState>
      ) : (
        <DataTable caption="Accounts and roles" captionHidden>
          <thead>
            <tr>
              <Th>Account</Th>
              <Th>Joined</Th>
              <Th>Roles</Th>
              <Th>Change roles</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const self = u.id === me.id;
              return (
                <tr key={u.id} className="hover:bg-surface-muted text-sm">
                  <Td>
                    <span className="font-semibold">{u.name}</span>
                    {self ? <span className="text-fg-muted"> (you)</span> : null}
                    <span className="text-fg-muted block break-all">{u.email}</span>
                  </Td>
                  <Td className="text-fg-muted whitespace-nowrap">
                    {new Date(u.createdAt).toLocaleDateString("en-US")}
                  </Td>
                  <Td>
                    {u.roles.length ? (
                      <ul className="flex flex-wrap gap-1.5">
                        {u.roles.map((r) => (
                          <li key={r}>
                            <Badge tone={r === "admin" ? "info" : "neutral"}>
                              {ROLES.find((x) => x.role === r)?.label ?? r}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-fg-muted">No console role</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-2">
                      {ROLES.map(({ role, label }) => {
                        const has = u.roles.includes(role);
                        if (has && self && role === "admin")
                          return (
                            <span key={role} className="text-fg-muted text-xs">
                              Your own administrator role cannot be revoked here.
                            </span>
                          );
                        return (
                          <form key={role} action={has ? onRevoke : onGrant}>
                            <input type="hidden" name="userId" value={u.id} />
                            <input type="hidden" name="role" value={role} />
                            <input type="hidden" name="q" value={q} />
                            {has ? (
                              <ConfirmSubmit
                                message={`Revoke the ${label.toLowerCase()} role from ${u.email}?`}
                              >
                                Revoke {label.toLowerCase()}
                              </ConfirmSubmit>
                            ) : (
                              <SubmitButton size="sm" variant="secondary" pendingText="Working…">
                                Grant {label.toLowerCase()}
                              </SubmitButton>
                            )}
                          </form>
                        );
                      })}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
      <Pager
        prev={page > 1 ? href(q, page - 1) : null}
        next={page < pages ? href(q, page + 1) : null}
        prevLabel="Previous"
        nextLabel="Next"
      />
    </div>
  );
}
