import type { ReactNode } from "react";

export type Column = { key: string; label: string; align?: "start" | "end" };

// Scrolls horizontally inside its card so the page itself never does.
export function DataTable({
  columns,
  children,
  className = "text-base",
}: {
  columns: (string | Column)[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={`table ${className}`}>
        <thead className="bg-base-200">
          <tr>
            {columns.map((column) => {
              const { key, label, align } =
                typeof column === "string"
                  ? { key: column, label: column, align: "start" }
                  : column;
              return (
                <th
                  key={key}
                  scope="col"
                  className={align === "end" ? "text-right" : undefined}
                >
                  {label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
