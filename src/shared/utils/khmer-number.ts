const khmerDigits = "០១២៣៤៥៦៧៨៩";

export function toKhmerNumber(value: string | number | bigint): string {
  return String(value).replace(/[0-9]/g, (digit) => khmerDigits[Number(digit)]);
}

export function fromKhmerNumber(value: string): string {
  return value.replace(/[០-៩]/g, (digit) => String(khmerDigits.indexOf(digit)));
}
