/**
 * Choices a creator makes when starting a campaign. The create form offers
 * them and `createCampaign` accepts only these, so both read this one list.
 */

/** Alphabetical so the list scans (and type-ahead jumps) easily; "Other" last. */
export const CAMPAIGN_CATEGORIES = [
  "Animals",
  "Arts & culture",
  "Business",
  "Clay & kiln",
  "Community",
  "Craft & material",
  "Education",
  "Emergency relief",
  "Environment",
  "Faith",
  "Growing",
  "Medical",
  "Restoration",
  "Sports",
  "Technology",
  "Type & print",
  "Other",
];

/** What a creator can be paid out in. */
export const CAMPAIGN_CURRENCIES = ["USD", "GBP", "EUR", "NGN"];

/** The biggest goal a campaign can have, in dollars. */
export const MAX_GOAL = 10_000_000;

/** The one stage a campaign gets when its creator defines none: the whole goal. */
export const WHOLE_PROJECT_STAGE = "Whole project";
