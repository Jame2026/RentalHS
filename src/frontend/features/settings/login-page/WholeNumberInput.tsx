import { Input } from "@/frontend/components/ui/Input";

/** A typed whole number. An empty box gives NaN, which cannot be saved. */
export function WholeNumberInput({
  value,
  onChange,
  ...control
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Input
      {...control}
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      value={Number.isNaN(value) ? "" : value}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "");
        onChange(digits ? Number(digits) : NaN);
      }}
    />
  );
}
