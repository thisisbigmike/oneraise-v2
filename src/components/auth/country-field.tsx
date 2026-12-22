import { FieldError } from "@/components/ui/form-status";
import { Select } from "@/components/ui/select";
import { COUNTRY_NAMES } from "@/lib/countries";

/**
 * Country of residence on both sign-up forms. It starts at the country the
 * visitor's connection is in, which is only a guess, so it says so and stays
 * open to change. Outside the listed countries nothing is picked for them.
 */
export function CountryField({ id, detected, chosen, error }: { id: string; detected: string | null; chosen?: string; error?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 14, fontWeight: 500 }}>
        Country of residence
      </label>
      <Select
        id={id}
        name="country"
        options={COUNTRY_NAMES}
        defaultValue={chosen ?? detected ?? undefined}
        placeholder="Choose your country"
        aria-describedby={`${id}-note`}
        aria-invalid={error ? true : undefined}
        style={{ height: "var(--control-h-lg)" }}
      />
      <span id={`${id}-note`} style={{ fontSize: 12, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>
        {detected && "Filled in from your location. Change it if it's wrong. "}
        Sets the currency you donate in and the campaigns you are eligible to fund. Raising funds later needs this to match your payout account.
      </span>
      <FieldError message={error} />
    </div>
  );
}
