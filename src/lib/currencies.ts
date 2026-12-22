/**
 * Money in the visitor's own currency.
 *
 * Every amount OneRaise stores is whole US dollars. What people see is that
 * amount at today's rate (src/server/rates.ts), so it's an estimate, and the
 * dollar amount is the one that counts.
 */
import { usd } from "./format";

export interface Money {
  /** ISO code, such as NGN. */
  currency: string;
  /** How many of it one US dollar is. */
  perUsd: number;
}

export const US_DOLLARS: Money = { currency: "USD", perUsd: 1 };

/** The money one visitor sees, and why (src/server/money.ts). */
export interface VisitorMoney extends Money {
  /** Whose rate it is. Null for dollars. */
  source: string | null;
  /** The currency of the country they're in. */
  local: string;
  /** The currency they picked instead, if they did. */
  picked: string | null;
}

/** Signs people know a currency by. The others go by their code: "MAD 250". */
const SIGNS: Record<string, string> = {
  AUD: "A$", BDT: "৳", BRL: "R$", CAD: "CA$", CNY: "CN¥", EGP: "E£", EUR: "€", GBP: "£", GHS: "GH₵", HKD: "HK$", IDR: "Rp",
  ILS: "₪", INR: "₹", JPY: "¥", KES: "KSh", KRW: "₩", MXN: "MX$", NGN: "₦", NZD: "NZ$", PHP: "₱", PKR: "Rs", SGD: "S$",
  THB: "฿", TRY: "₺", TWD: "NT$", TZS: "TSh", UAH: "₴", UGX: "USh", USD: "$", VND: "₫", XAF: "CFA", XOF: "CFA", ZAR: "R",
};

/** Signs that are letters need a space before the number, or it reads as one word. The space doesn't break. */
export const signOf = (currency: string) => {
  const sign = SIGNS[currency] ?? currency;
  return /[A-Za-z]$/.test(sign) && sign.length > 1 ? `${sign}\u00a0` : sign;
};

const LARGE = [
  { from: 1e12, letter: "T" },
  { from: 1e9, letter: "B" },
  { from: 1e6, letter: "M" },
];

/** Three figures that count: 36,512 is 36,500 and 46,512,000 is 46.5M. More would pretend an estimate is exact. */
function figures(amount: number): string {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, amount))) - 2);
  const rounded = Math.round(amount / step) * step;
  const large = LARGE.find(({ from }) => rounded >= from);
  return large ? `${Number((rounded / large.from).toPrecision(3))}${large.letter}` : Math.round(rounded).toLocaleString("en-US");
}

/** An amount in dollars, the way this visitor reads money: "$25", "₦36,500", "KSh 3,250". */
export function show(dollars: number, money: Money): string {
  if (money.currency === "USD") return usd(dollars);
  const amount = Math.round(dollars) * money.perUsd;
  const text = `${signOf(money.currency)}${figures(Math.abs(amount))}`;
  return Math.round(dollars) < 0 ? `−${text}` : text;
}

/** What one dollar is, with enough figures to check the amounts by: "₦1,460", "£0.79", "₫26,300". */
export function showRate({ currency, perUsd }: Money): string {
  const digits = perUsd >= 1000 ? 0 : perUsd >= 100 ? 1 : 2;
  return `${signOf(currency)}${perUsd.toLocaleString("en-US", { minimumFractionDigits: digits === 2 ? 2 : 0, maximumFractionDigits: digits })}`;
}

/** An amount someone typed in their own currency, in whole dollars. */
export const toDollars = (amount: number, money: Money) => Math.round(amount / money.perUsd);

/**
 * Parts typed in another currency, in whole dollars that add up to exactly
 * `total`. Each is rounded down, then the dollars left over go to the parts
 * that lost the most.
 */
export function partsInDollars(parts: number[], total: number): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  if (sum <= 0) return parts.map(() => 0);
  const exact = parts.map((part) => (part * total) / sum);
  const whole = exact.map(Math.floor);
  const left = total - whole.reduce((a, b) => a + b, 0);
  const byLoss = exact.map((value, i) => ({ i, lost: value - whole[i] })).sort((a, b) => b.lost - a.lost);
  for (const { i } of byLoss.slice(0, left)) whole[i] += 1;
  return whole;
}

/**
 * Each country's currency, by ISO code. Left out, and so shown dollars: places
 * that use the dollar, and Cuba, Iran and North Korea, whose published rates
 * mean nothing.
 */
const BY_CURRENCY =
  "AED:AE AFN:AF ALL:AL AMD:AM AOA:AO ARS:AR AUD:AU,CC,CX,KI,NF,NR,TV AWG:AW AZN:AZ BAM:BA BBD:BB BDT:BD BHD:BH BIF:BI BMD:BM BND:BN " +
  "BOB:BO BRL:BR BSD:BS BTN:BT BWP:BW BYN:BY BZD:BZ CAD:CA CDF:CD CHF:CH,LI CLP:CL CNY:CN COP:CO CRC:CR CVE:CV CZK:CZ DJF:DJ DKK:DK,FO,GL " +
  "DOP:DO DZD:DZ EGP:EG ERN:ER ETB:ET EUR:AD,AT,AX,BE,BG,BL,CY,DE,EE,ES,FI,FR,GF,GP,GR,HR,IE,IT,LT,LU,LV,MC,ME,MF,MQ,MT,NL,PM,PT,RE,SI,SK,SM,TF,VA,XK,YT " +
  "FJD:FJ GBP:GB,GG,IM,JE GEL:GE GHS:GH GIP:GI GMD:GM GNF:GN GTQ:GT GYD:GY HKD:HK HNL:HN HTG:HT HUF:HU IDR:ID ILS:IL,PS INR:IN IQD:IQ " +
  "ISK:IS JMD:JM JOD:JO JPY:JP KES:KE KGS:KG KHR:KH KMF:KM KRW:KR KWD:KW KYD:KY KZT:KZ LAK:LA LBP:LB LKR:LK LRD:LR LSL:LS LYD:LY MAD:MA,EH " +
  "MDL:MD MGA:MG MKD:MK MMK:MM MNT:MN MOP:MO MRU:MR MUR:MU MVR:MV MWK:MW MXN:MX MYR:MY MZN:MZ NAD:NA NGN:NG NIO:NI NOK:NO,SJ NPR:NP " +
  "NZD:NZ,CK,NU,PN,TK OMR:OM PEN:PE PGK:PG PHP:PH PKR:PK PLN:PL PYG:PY QAR:QA RON:RO RSD:RS RUB:RU RWF:RW SAR:SA SBD:SB SCR:SC SDG:SD " +
  "SEK:SE SGD:SG SHP:SH SLE:SL SOS:SO SRD:SR SSP:SS STN:ST SYP:SY SZL:SZ THB:TH TJS:TJ TMT:TM TND:TN TOP:TO TRY:TR TTD:TT TWD:TW TZS:TZ " +
  "UAH:UA UGX:UG UYU:UY UZS:UZ VES:VE VND:VN VUV:VU WST:WS XAF:CF,CG,CM,GA,GQ,TD XCD:AG,AI,DM,GD,KN,LC,MS,VC XOF:BF,BJ,CI,GW,ML,NE,SN,TG " +
  "XPF:NC,PF,WF YER:YE ZAR:ZA ZMW:ZM ZWG:ZW";

const CURRENCY_OF = new Map(
  BY_CURRENCY.split(" ").flatMap((entry) => {
    const [currency, countries] = entry.split(":");
    return countries.split(",").map((country) => [country, currency] as const);
  }),
);
const KNOWN = new Set([...CURRENCY_OF.values(), "USD"]);

export const isCurrency = (value: unknown): value is string => typeof value === "string" && KNOWN.has(value);

/** The currency of a country, or dollars for one we don't list or don't know. */
export const currencyOfCountry = (code: string | null | undefined) => CURRENCY_OF.get(code?.toUpperCase() ?? "") ?? "USD";
