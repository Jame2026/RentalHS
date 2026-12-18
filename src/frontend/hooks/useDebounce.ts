"use client";
import { useEffect, useState } from "react";
export function useDebounce<T>(input: T, delay = 250) {
  const [value, setValue] = useState(input);
  useEffect(() => {
    const timer = setTimeout(() => setValue(input), delay);
    return () => clearTimeout(timer);
  }, [input, delay]);
  return value;
}
