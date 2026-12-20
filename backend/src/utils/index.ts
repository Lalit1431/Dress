export function formatINR(
  amount: number,
  currency: { locale: string; code: string } = { locale: "en-IN", code: "INR" }
): string {
  return new Intl.NumberFormat(currency.locale, {
    style: "currency",
    currency: currency.code,
    maximumFractionDigits: 0,
  }).format(amount);
}
