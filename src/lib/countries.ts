/** Countries an account can be opened from: the ISO code, and the currency each donates in. */
export const COUNTRIES: { code: string; name: string; currency: string }[] = [
  { code: "NG", name: "Nigeria", currency: "NGN · Nigerian naira" },
  { code: "GH", name: "Ghana", currency: "GHS · Ghanaian cedi" },
  { code: "KE", name: "Kenya", currency: "KES · Kenyan shilling" },
  { code: "ZA", name: "South Africa", currency: "ZAR · South African rand" },
  { code: "GB", name: "United Kingdom", currency: "GBP · Pound sterling" },
  { code: "IE", name: "Ireland", currency: "EUR · Euro" },
  { code: "US", name: "United States", currency: "USD · US dollar" },
  { code: "CA", name: "Canada", currency: "CAD · Canadian dollar" },
  { code: "DE", name: "Germany", currency: "EUR · Euro" },
  { code: "IN", name: "India", currency: "INR · Indian rupee" },
];

export const COUNTRY_NAMES = COUNTRIES.map((c) => c.name);

/** The currencies of those countries: { NGN: "Nigerian naira", … }. */
export const CURRENCY_NAMES: Record<string, string> = Object.fromEntries(COUNTRIES.map((c) => c.currency.split(" · ")));

export function currencyFor(country: string): string {
  return COUNTRIES.find((c) => c.name === country)?.currency ?? "USD · US dollar";
}

/** The country an ISO code stands for, or null when accounts can't be opened from there. */
export function countryFromCode(code: string | null): string | null {
  return COUNTRIES.find((c) => c.code === code?.toUpperCase())?.name ?? null;
}
