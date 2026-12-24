"use client";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  adminTypes,
  lastLoginFilters,
  roleFilters,
  userPageSizes,
  userStatuses,
  type UserDelivery,
  type UserList,
  type UserListQuery,
  type UserRow,
  type UserSort,
} from "@/shared/schemas/user-admin.schema";
import { formatDateTime } from "@/shared/utils/date";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import { FormField } from "@/frontend/components/ui/FormField";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import {
  AdjustmentsHorizontalIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpDownIcon,
  ChevronUpIcon,
  EllipsisVerticalIcon,
  EnvelopeIcon,
  EyeIcon,
  InboxIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  NoSymbolIcon,
  PencilSquareIcon,
  PlusIcon,
  CheckCircleIcon,
} from "@/frontend/lib/icons";
import { LinkDialog } from "./LinkDialog";
import { UserAvatar } from "./UserAvatar";
import { UserDetailsDrawer } from "./UserDetailsDrawer";
import { UserFormDialog } from "./UserFormDialog";
import { callUsers, errorMessage, postJson } from "./userApi";

type Notice = { tone: "success" | "error" | "info"; text: string };
type Dialog =
  | { kind: "add" }
  | { kind: "edit"; user: UserRow }
  | { kind: "details"; id: string }
  | { kind: "status"; user: UserRow; active: boolean }
  | { kind: "link"; link: string; email: string };

// Defaults stay out of the URL, so a plain /users is the first page A–Z.
const defaults: Partial<Record<keyof UserListQuery, string>> = {
  sort: "name",
  dir: "asc",
  page: "1",
  size: "10",
};
function search(query: UserListQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (
      value !== undefined &&
      value !== "" &&
      String(value) !== defaults[key as keyof UserListQuery]
    )
      params.set(key, String(value));
  const text = params.toString();
  return text ? "?" + text : "";
}

export function UsersPage({
  list,
  query,
}: {
  list: UserList;
  query: UserListQuery;
}) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(query.q ?? "");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (patch: Partial<UserListQuery>) =>
    startTransition(() =>
      router.replace(pathname + search({ ...query, ...patch }), {
        scroll: false,
      }),
    );
  const refresh = () => startTransition(() => router.refresh());

  // Search as the user types, after a short pause.
  useEffect(() => {
    const q = text.trim();
    if (q === (query.q ?? "")) return;
    const timer = setTimeout(() => go({ q: q || undefined, page: 1 }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // Super Admins see every business; owners only their own, so no column.
  const businesses = list.businesses;
  const ipColumn = businesses ? "hidden xl:table-cell" : "hidden lg:table-cell";
  const noFilters = {
    role: undefined,
    business: undefined,
    status: undefined,
    login: undefined,
    page: 1,
  };
  const filterCount = [
    query.role,
    businesses && query.business,
    query.status,
    query.login,
  ].filter(Boolean).length;
  const resetFilters = () => go(noFilters);

  function delivered(delivery: UserDelivery | null, email: string) {
    if (!delivery) return setNotice({ tone: "success", text: t("usrSaved") });
    if (delivery.sent === "link")
      return setDialog({ kind: "link", link: delivery.link, email });
    if (delivery.sent === "failed")
      return setNotice({ tone: "error", text: t("usrMailFailed") });
    setNotice({ tone: "success", text: t("usrEmailSent", { email }) });
  }

  async function mail(user: UserRow, path: "invitation" | "password-reset") {
    setNotice(null);
    try {
      const { delivery } = await callUsers<{ delivery: UserDelivery }>(
        `/${user.id}/${path}`,
        postJson({}),
      );
      delivered(delivery, user.email);
      refresh();
    } catch (failure) {
      setNotice({
        tone: "error",
        text: t(errorMessage(failure, "usrErrState")),
      });
    }
  }

  async function changeStatus(user: UserRow, active: boolean) {
    setBusy(true);
    try {
      await callUsers(
        `/${user.id}/${active ? "activate" : "deactivate"}`,
        postJson({}),
      );
      setDialog(null);
      setNotice({
        tone: "success",
        text: t(active ? "usrActivated" : "usrDeactivated", {
          name: user.name || user.email,
        }),
      });
      refresh();
    } catch (failure) {
      setDialog(null);
      setNotice({
        tone: "error",
        text: t(errorMessage(failure, "usrErrLastSuper")),
      });
    } finally {
      setBusy(false);
    }
  }

  const sortHeader = (column: UserSort, label: string, className = "") => {
    const active = query.sort === column;
    const Icon = !active
      ? ChevronUpDownIcon
      : query.dir === "asc"
        ? ChevronUpIcon
        : ChevronDownIcon;
    return (
      <th
        className={className}
        aria-sort={
          active ? (query.dir === "asc" ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          className="inline-flex items-center gap-1 uppercase hover:text-base-content"
          aria-label={t("usrSortBy", { column: label })}
          onClick={() =>
            go({
              sort: column,
              dir: active && query.dir === "asc" ? "desc" : "asc",
              page: 1,
            })
          }
        >
          {label}
          <Icon
            aria-hidden="true"
            className={`size-3.5 ${active ? "" : "opacity-50"}`}
          />
        </button>
      </th>
    );
  };

  const status = (user: UserRow) => (
    <span className="flex flex-col items-start gap-1">
      <Badge tone={user.status === "active" ? "success" : "error"}>
        {t(user.status === "active" ? "usrActive" : "usrInactive")}
      </Badge>
      {user.invitationPending && (
        <span className="text-xs text-secondary-text khmer-safe">
          {t("usrInvited")}
        </span>
      )}
    </span>
  );
  const lastLogin = (user: UserRow) =>
    user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t("usrNever");

  const actions = (user: UserRow) => {
    const label = user.name || user.email;
    return (
      <div className="flex items-center justify-end gap-1">
        {user.can.edit && (
          <Button
            className="btn-ghost btn-sm btn-square"
            aria-label={t("usrEditName", { name: label })}
            onClick={() => setDialog({ kind: "edit", user })}
          >
            <PencilSquareIcon aria-hidden="true" className="size-5" />
          </Button>
        )}
        <Dropdown
          label={t("usrMore", { name: label })}
          trigger={
            <EllipsisVerticalIcon aria-hidden="true" className="size-5" />
          }
          triggerClassName="btn btn-ghost btn-sm btn-square"
          strategy="fixed"
        >
          {(close) => {
            const item = (
              icon: ReactNode,
              text: string,
              run: () => void,
              danger = false,
            ) => (
              <button
                type="button"
                className={`${dropdownItem} ${danger ? "text-error-text" : ""}`}
                onClick={() => {
                  close();
                  run();
                }}
              >
                {icon}
                {text}
              </button>
            );
            const icon = "size-4 shrink-0";
            const canMail = user.can.edit && user.status === "active";
            return (
              <>
                {item(
                  <EyeIcon aria-hidden="true" className={icon} />,
                  t("usrView"),
                  () => setDialog({ kind: "details", id: user.id }),
                )}
                {canMail &&
                  user.invitationPending &&
                  item(
                    <EnvelopeIcon aria-hidden="true" className={icon} />,
                    t("usrResend"),
                    () => mail(user, "invitation"),
                  )}
                {canMail &&
                  !user.invitationPending &&
                  item(
                    <KeyIcon aria-hidden="true" className={icon} />,
                    t("usrSendReset"),
                    () => mail(user, "password-reset"),
                  )}
                {user.can.deactivate &&
                  item(
                    <NoSymbolIcon aria-hidden="true" className={icon} />,
                    t("usrDeactivate"),
                    () => setDialog({ kind: "status", user, active: false }),
                    true,
                  )}
                {user.can.activate &&
                  item(
                    <CheckCircleIcon aria-hidden="true" className={icon} />,
                    t("usrActivate"),
                    () => setDialog({ kind: "status", user, active: true }),
                  )}
              </>
            );
          }}
        </Dropdown>
      </div>
    );
  };

  const from = list.total ? (list.page - 1) * list.size + 1 : 0;
  const to = Math.min(list.page * list.size, list.total);
  const pages = Math.max(1, Math.ceil(list.total / list.size));
  const skeletonRows = Array.from(
    { length: Math.min(list.size, Math.max(list.rows.length, 5)) },
    (_, index) => index,
  );

  const emptyState = list.rows.length === 0 && (
    <div
      role="status"
      className="grid place-items-center gap-3 px-6 py-14 text-center"
    >
      <InboxIcon aria-hidden="true" className="size-8 text-secondary-text" />
      <p className="font-semibold khmer-safe">
        {t(list.empty ? "usrEmpty" : "usrNoMatch")}
      </p>
      {list.empty ? (
        <p className="text-sm text-secondary-text khmer-safe">
          {t("usrEmptyHint")}
        </p>
      ) : (
        <Button
          className="btn-sm"
          onClick={() => {
            setText("");
            go({ q: undefined, ...noFilters });
          }}
        >
          {t("usrReset")}
        </Button>
      )}
    </div>
  );

  return (
    <div className="grid gap-5">
      <PageHeader
        title={t("usrTitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="input input-sm w-full sm:w-64">
              <MagnifyingGlassIcon
                aria-hidden="true"
                className="size-4 text-secondary-text"
              />
              <input
                type="search"
                value={text}
                maxLength={100}
                placeholder={t("usrSearch")}
                aria-label={t("usrSearch")}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <Dropdown
              label={
                filterCount
                  ? t("usrFilterActive", { count: filterCount })
                  : t("usrFilter")
              }
              trigger={
                <>
                  <AdjustmentsHorizontalIcon
                    aria-hidden="true"
                    className="size-4"
                  />
                  <span>{t("usrFilter")}</span>
                  {filterCount > 0 && (
                    <span className="badge badge-primary badge-xs">
                      {filterCount}
                    </span>
                  )}
                </>
              }
              triggerClassName="btn btn-sm"
              panelClassName="grid w-72 gap-3 p-3"
            >
              <FormField label={t("usrFilterRole")}>
                {(control) => (
                  <Select
                    {...control}
                    className="select-sm w-full"
                    value={query.role ?? ""}
                    onChange={(e) =>
                      go({
                        role: (e.target.value ||
                          undefined) as UserListQuery["role"],
                        page: 1,
                      })
                    }
                  >
                    <option value="">{t("usrAny")}</option>
                    {(businesses ? roleFilters : adminTypes).map((role) => (
                      <option key={role} value={role}>
                        {t("usrRole_" + role)}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
              {businesses && (
                <FormField label={t("usrColBusiness")}>
                  {(control) => (
                    <Select
                      {...control}
                      className="select-sm w-full"
                      value={query.business ?? ""}
                      onChange={(e) =>
                        go({ business: e.target.value || undefined, page: 1 })
                      }
                    >
                      <option value="">{t("usrAny")}</option>
                      {businesses.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                      <option value="none">{t("usrNoBusiness")}</option>
                    </Select>
                  )}
                </FormField>
              )}
              <FormField label={t("usrFilterStatus")}>
                {(control) => (
                  <Select
                    {...control}
                    className="select-sm w-full"
                    value={query.status ?? ""}
                    onChange={(e) =>
                      go({
                        status: (e.target.value ||
                          undefined) as UserListQuery["status"],
                        page: 1,
                      })
                    }
                  >
                    <option value="">{t("usrAny")}</option>
                    {userStatuses.map((value) => (
                      <option key={value} value={value}>
                        {t(value === "active" ? "usrActive" : "usrInactive")}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
              <FormField label={t("usrFilterLogin")}>
                {(control) => (
                  <Select
                    {...control}
                    className="select-sm w-full"
                    value={query.login ?? ""}
                    onChange={(e) =>
                      go({
                        login: (e.target.value ||
                          undefined) as UserListQuery["login"],
                        page: 1,
                      })
                    }
                  >
                    <option value="">{t("usrAny")}</option>
                    {lastLoginFilters.map((value) => (
                      <option key={value} value={value}>
                        {t("usrLogin_" + value)}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
              <Button
                className="btn-ghost btn-sm justify-self-end"
                disabled={!filterCount}
                onClick={resetFilters}
              >
                {t("usrReset")}
              </Button>
            </Dropdown>
            {list.roles.length > 0 && (
              <Button
                className="btn-primary btn-sm"
                onClick={() => setDialog({ kind: "add" })}
              >
                <PlusIcon aria-hidden="true" className="size-4" />
                {t("usrAdd")}
              </Button>
            )}
          </div>
        }
      />

      {notice && (
        <Alert tone={notice.tone} className="justify-between">
          <span className="khmer-safe">{notice.text}</span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setNotice(null)}
          >
            {t("close")}
          </button>
        </Alert>
      )}

      <section
        className="overflow-hidden rounded-2xl border border-base-300 bg-base-100"
        aria-busy={pending}
      >
        {/* Tablet and desktop: a table. Login IP shows on wider screens. */}
        <table className="table hidden md:table">
          <thead className="bg-base-200/70 text-xs tracking-wide text-secondary-text">
            <tr>
              {sortHeader("name", t("usrColName"), "pl-6")}
              {sortHeader("role", t("usrColRole"))}
              {businesses && (
                <th className="uppercase">{t("usrColBusiness")}</th>
              )}
              {sortHeader("status", t("usrColStatus"))}
              {sortHeader("lastLogin", t("usrColLastLogin"))}
              <th className={"uppercase " + ipColumn}>{t("usrColIp")}</th>
              <th className="pr-6 text-right uppercase">{t("usrColAction")}</th>
            </tr>
          </thead>
          <tbody className="[&>tr]:border-base-300">
            {pending
              ? skeletonRows.map((index) => (
                  <tr key={index}>
                    <td className="py-4 pl-6">
                      <div className="flex items-center gap-3">
                        <Skeleton className="size-10 rounded-full" />
                        <div className="grid gap-1.5">
                          <Skeleton className="h-4 w-36" />
                          <Skeleton className="h-3 w-48" />
                        </div>
                      </div>
                    </td>
                    {[
                      "w-20",
                      ...(businesses ? ["w-24"] : []),
                      "w-16",
                      "w-28",
                    ].map((width) => (
                      <td key={width}>
                        <Skeleton className={"h-4 " + width} />
                      </td>
                    ))}
                    <td className={ipColumn}>
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="pr-6">
                      <Skeleton className="ml-auto h-6 w-16" />
                    </td>
                  </tr>
                ))
              : list.rows.map((user) => (
                  <tr key={user.id} className="hover:bg-base-200/40">
                    <td className="py-4 pl-6">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar user={user} />
                        <div className="min-w-0">
                          <p className="truncate font-medium khmer-safe">
                            {user.name || user.email}
                          </p>
                          <p className="truncate text-sm text-secondary-text">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="khmer-safe">
                      {t("usrRole_" + (user.role ?? "none"))}
                    </td>
                    {businesses && (
                      <td className="max-w-48 break-words khmer-safe">
                        {user.businesses.join(", ") || "—"}
                      </td>
                    )}
                    <td>{status(user)}</td>
                    <td className="whitespace-nowrap tabular-nums">
                      {lastLogin(user)}
                    </td>
                    <td
                      className={"whitespace-nowrap tabular-nums " + ipColumn}
                    >
                      {user.lastLoginIp ?? "—"}
                    </td>
                    <td className="pr-6">{actions(user)}</td>
                  </tr>
                ))}
          </tbody>
        </table>

        {/* Phones: one card per user. */}
        <ul className="divide-y divide-base-300 md:hidden">
          {pending
            ? skeletonRows.map((index) => (
                <li key={index} className="flex items-center gap-3 p-4">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="grid flex-1 gap-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-44" />
                  </div>
                </li>
              ))
            : list.rows.map((user) => (
                <li key={user.id} className="flex gap-3 p-4">
                  <UserAvatar user={user} />
                  <div className="grid min-w-0 flex-1 gap-1">
                    <p className="truncate font-medium khmer-safe">
                      {user.name || user.email}
                    </p>
                    <p className="truncate text-sm text-secondary-text">
                      {user.email}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="khmer-safe">
                        {t("usrRole_" + (user.role ?? "none"))}
                      </span>
                      {status(user)}
                    </div>
                    {user.businesses.length > 0 && (
                      <p className="break-words text-sm text-secondary-text khmer-safe">
                        {user.businesses.join(", ")}
                      </p>
                    )}
                    <p className="text-xs tabular-nums text-secondary-text">
                      {t("usrColLastLogin")}: {lastLogin(user)}
                    </p>
                  </div>
                  {actions(user)}
                </li>
              ))}
        </ul>

        {!pending && emptyState}

        {list.total > 0 && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 px-6 py-3 text-sm">
            <p className="tabular-nums text-secondary-text">
              {t("usrShowing", { from, to, total: list.total })}
            </p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">
                <span className="text-secondary-text">{t("usrPerPage")}</span>
                <Select
                  className="select-sm w-20"
                  value={list.size}
                  onChange={(e) =>
                    go({ size: Number(e.target.value), page: 1 })
                  }
                >
                  {userPageSizes.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </Select>
              </label>
              <nav className="join" aria-label={t("usrTitle")}>
                <Button
                  className="join-item btn-sm btn-square"
                  aria-label={t("prev")}
                  disabled={list.page <= 1 || pending}
                  onClick={() => go({ page: list.page - 1 })}
                >
                  <ChevronLeftIcon aria-hidden="true" className="size-4" />
                </Button>
                <span className="join-item btn btn-sm pointer-events-none tabular-nums">
                  {list.page} / {pages}
                </span>
                <Button
                  className="join-item btn-sm btn-square"
                  aria-label={t("next")}
                  disabled={list.page >= pages || pending}
                  onClick={() => go({ page: list.page + 1 })}
                >
                  <ChevronRightIcon aria-hidden="true" className="size-4" />
                </Button>
              </nav>
            </div>
          </footer>
        )}
      </section>

      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <UserFormDialog
          user={dialog.kind === "edit" ? dialog.user : null}
          roles={list.roles}
          self={dialog.kind === "edit" && dialog.user.id === list.me}
          onClose={() => setDialog(null)}
          onSaved={(result, email) => {
            setDialog(null);
            const added = dialog.kind === "add";
            const emailChanged =
              dialog.kind === "edit" &&
              email.toLowerCase() !== dialog.user.email.toLowerCase();
            if (result.delivery?.sent === "email")
              setNotice({
                tone: "success",
                text: added
                  ? t("usrCreated", { email })
                  : emailChanged
                    ? t("usrSavedEmail", { email })
                    : t("usrSaved"),
              });
            else delivered(result.delivery, email);
            refresh();
          }}
        />
      )}
      {dialog?.kind === "details" && (
        <UserDetailsDrawer id={dialog.id} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "link" && (
        <LinkDialog
          link={dialog.link}
          email={dialog.email}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "status" && (
        <Modal
          title={t(dialog.active ? "usrActivateTitle" : "usrDeactivateTitle", {
            name: dialog.user.name || dialog.user.email,
          })}
          onClose={() => !busy && setDialog(null)}
        >
          <p className="khmer-safe">
            {t(dialog.active ? "usrActivateBody" : "usrDeactivateBody")}
          </p>
          <div className="flex justify-end gap-2">
            <Button disabled={busy} onClick={() => setDialog(null)}>
              {t("cancel")}
            </Button>
            <Button
              disabled={busy}
              className={dialog.active ? "btn-primary" : "btn-error"}
              onClick={() => changeStatus(dialog.user, dialog.active)}
            >
              {busy && <span className="loading loading-spinner loading-sm" />}
              {t(dialog.active ? "usrActivate" : "usrDeactivate")}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
