"use client";
import { signOut } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { dropdownItem } from "@/frontend/components/ui/Dropdown";
import { ArrowRightStartOnRectangleIcon } from "@/frontend/lib/icons";

// "menu" matches the account menu's other rows. The style is chosen here
// because a server layout cannot read dropdownItem from a client module.
export function SignOutButton({ variant }: { variant?: "menu" }) {
  const locale = useLocale();
  const t = useTranslations();
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await signOut({ redirectTo: `/${locale}/login` });
      }}
    >
      <button
        type="submit"
        className={
          variant === "menu"
            ? `${dropdownItem} font-normal text-error-text hover:bg-tint-error! focus-visible:bg-tint-error!`
            : "btn"
        }
      >
        {variant === "menu" && (
          <ArrowRightStartOnRectangleIcon
            aria-hidden="true"
            className="size-4"
          />
        )}
        {t("logout")}
      </button>
    </form>
  );
}
