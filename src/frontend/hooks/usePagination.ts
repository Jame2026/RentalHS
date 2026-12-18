"use client";
import { useState } from "react";
export function usePagination<T>(rows: T[], size = 10) {
  const [current, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(current, pages);
  return {
    items: rows.slice((page - 1) * size, page * size),
    page,
    pages,
    setPage,
  };
}
