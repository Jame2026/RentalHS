import { Button } from "./Button";
import { useTranslations } from "next-intl";
export function Pagination({
  page,
  pages,
  setPage,
}: {
  page: number;
  pages: number;
  setPage: (page: number) => void;
}) {
  const t = useTranslations();
  return pages > 1 ? (
    <nav className="flex items-center justify-center gap-3 p-3 text-sm">
      <Button
        className="btn-sm"
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        {t("prev")}
      </Button>
      {page} / {pages}
      <Button
        className="btn-sm"
        disabled={page >= pages}
        onClick={() => setPage(page + 1)}
      >
        {t("next")}
      </Button>
    </nav>
  ) : null;
}
