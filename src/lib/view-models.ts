import type { AdminPermission } from "./admin-permissions";
/**
 * The shapes the UI renders. The server data layer (src/server/queries)
 * computes these from the database; components only ever see these, never raw
 * rows, so nothing sensitive (hashes, emails of other users) reaches the client.
 */
import type { CampaignStatus, Milestone } from "@/lib/types";

export type { CampaignStatus, Milestone };

export type Role = "donor" | "creator" | "admin";

export interface Viewer {
  id: number;
  name: string;
  initials: string;
  email: string;
  role: Role;
  roleLabel: string;
  creatorId: number | null;
  /** The name shown on the account chip, the studio name for creators. */
  displayName: string;
  /** A donor's own picture. Creators have a studio picture instead. */
  photoUrl: string | null;
  emailVerified: boolean;
  /** An admin who can make other accounts admins, and remove them. */
  managesAdmins: boolean;
  /** Signs in with an authenticator code as well as a password. */
  twoFactor: boolean;
  /** Admin areas this account may use (src/lib/admin-permissions.ts); empty for non-admins. */
  permissions: AdminPermission[];
}

export type BadgeVariant = "neutral" | "outline" | "primary" | "funded" | "warning" | "destructive";

/** The generic result every form action returns to useActionState. */
export interface ActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Extra data a form may need back, e.g. a dev-only preview link. */
  link?: string;
  /** What the visitor typed, so a rejected form can be re-filled (React resets forms after an action). */
  values?: Record<string, string>;
  /** Fresh two-factor recovery codes, shown once. */
  recoveryCodes?: string[];
}

export interface CampaignWizardDraft {
  step: 1 | 2 | 3 | 4;
  title: string;
  category: string;
  location: string;
  summary: string;
  imageData: string;
  imageFileName: string;
  goal: string;
  currency: string;
  duration: string;
  escrow: boolean;
  milestones: { label: string; amount: string; note: string }[];
}

/* ------------------------------------------------------------------ */
/* Public campaign surfaces                                            */
/* ------------------------------------------------------------------ */

export interface CampaignCard {
  slug: string;
  title: string;
  category: string;
  location: string;
  creatorName: string;
  /** "Bryn & Co. · Powys" */
  creatorLine: string;
  status: CampaignStatus;
  stageLabel: string;
  raised: string;
  goalLabel: string;
  fillPct: number;
  backerCount: number;
  daysLeft: number;
  timeLeftLabel: string;
  heroCaption: string;
  imageUrl: string | null;
}

export interface LandingStats {
  escrow: string;
  liveCampaigns: string;
  donors: string;
  liveCount: number;
}

export interface EscrowFigure {
  value: string;
  label: string;
  mobileLabel: string;
}

/** A photo of a stage's work. */
export interface EvidencePhoto {
  id: string;
  caption: string;
  /** Null for demo records, which have only a caption. */
  url: string | null;
  /** Added after the stage was submitted, because a moderator asked for more. */
  addedLater: boolean;
}

/** A stage's receipt or other document. */
export interface EvidenceReceipt {
  name: string;
  /** Null for demo records, and for anyone who may not open it. */
  url: string | null;
  /** There is a file, but not for this viewer. */
  locked: boolean;
}

/** What a creator can do with a stage's evidence: add and remove, only add, or neither. */
export type EvidenceAccess = "edit" | "add" | "none";

export interface DetailMilestone {
  stageNumber: string;
  label: string;
  amount: string;
  description: string;
  state: "released" | "submitted" | "current" | "pending";
  badgeLabel: string;
  badgeVariant: BadgeVariant;
  meta: string;
  /** The evidence stays empty until the stage is submitted. */
  evidenceNote: string;
  evidence: EvidencePhoto[];
  receipt: EvidenceReceipt | null;
  terms: string;
}

export interface CampaignUpdateItem {
  id: number;
  date: string;
  title: string;
  body: string;
}

export interface Backer {
  id: number;
  initials: string;
  name: string;
  /** The donor hid their name or closed their account, so `name` isn't theirs. */
  anonymous: boolean;
  photoUrl: string | null;
  amount: string;
}

export interface Tier {
  id: number;
  amount: string;
  amountValue: number;
  label: string;
  meta: string;
  soldOut: boolean;
}

export interface CampaignDetail {
  id: number;
  slug: string;
  category: string;
  location: string;
  title: string;
  subtitleDesktop: string;
  subtitleMobile: string;
  status: CampaignStatus;
  /** False when donations go straight to the creator: no stages, nothing held or refunded. */
  escrow: boolean;
  canPledge: boolean;
  creator: {
    id: number;
    initials: string;
    name: string;
    location: string;
    meta: string;
    verified: boolean;
  };
  figures: { label: string; value: string; meta: string }[];
  raised: string;
  goalLabel: string;
  fillPct: number;
  backerCount: number;
  daysLeft: number;
  timeLeftLabel: string;
  milestoneSummary: string;
  milestones: DetailMilestone[];
  releasedCount: number;
  releasedValue: string;
  heldValue: string;
  story: string[];
  updates: CampaignUpdateItem[];
  backers: Backer[];
  tiers: Tier[];
  defaultTierIndex: number;
  heroPlaceholder: string;
  imageUrl: string | null;
}

/** What the signed-in visitor has to do with this campaign. */
export interface CampaignViewerState {
  signedIn: boolean;
  initials: string | null;
  photoUrl: string | null;
  homeHref: string;
  following: boolean;
  pledgedTotal: string | null;
  /** They have donated here, and the page shows every one of those as Anonymous. */
  nameHidden: boolean;
}

/** The campaign card the auth screens carry through sign in and sign up. */
export interface ContextCampaign {
  slug: string;
  title: string;
  creatorLine: string;
  raised: string;
  goalLabel: string;
  fillPct: number;
  donorsLabel: string;
  timeLeftLabel: string;
  escrow: boolean;
  imageUrl: string | null;
  milestones: Milestone[];
}

/* ------------------------------------------------------------------ */
/* Donor                                                               */
/* ------------------------------------------------------------------ */

export interface ReviewQueueItem {
  id: string;
  milestoneId: number;
  campaign: string;
  campaignSlug: string;
  imageUrl: string | null;
  /** "Milestone 2 · Pit relining" */
  milestone: string;
  milestoneLabel: string;
  amount: string;
  yourShare: string;
  windowLabel: string;
  /** "14 hours" */
  windowRemaining: string;
  windowPct: number;
  urgent: boolean;
  evidenceNote: string;
  evidence: EvidencePhoto[];
  receipt: EvidenceReceipt | null;
  releasesFrom: string;
  disputedOf: string;
  termsNote: string;
  creatorName: string;
  submittedDate: string;
  track: Milestone[];
}

export interface DonorPledge {
  id: number;
  campaign: string;
  campaignSlug: string;
  imageUrl: string | null;
  creator: string;
  location: string;
  pledgedLabel: string;
  status: CampaignStatus;
  /** False when the donation went straight to the creator. */
  escrow: boolean;
  milestones: Milestone[];
  pledgedAmount: string;
  inEscrow: string;
  released: string;
  /** Null when nothing has come back. */
  refunded: string | null;
  stageNote: string;
  /** The campaign's page shows everything they gave to it as Anonymous. */
  nameHidden: boolean;
}

export interface DonorFigures {
  inEscrow: { value: string; meta: string };
  released: { value: string; meta: string };
  refunded: { value: string; meta: string };
}

export interface DonorRefund {
  id: number;
  campaign: string;
  creator: string;
  location: string;
  amount: string;
  statusLabel: string;
  note: string;
  milestones: Milestone[];
}

export interface FollowedCreator {
  id: number;
  initials: string;
  name: string;
  location: string;
  campaignsCount: number;
  latestTitle: string;
  latestSlug: string | null;
  latestStatus: CampaignStatus;
}

export interface NotificationPref {
  key: string;
  label: string;
  meta?: string;
  checked: boolean;
  locked?: boolean;
}

export interface DonorSettingsData {
  name: string;
  initials: string;
  photoUrl: string | null;
  email: string;
  emailVerified: boolean;
  country: string;
  currencyLabel: string;
  card: { label: string; meta: string } | null;
  passwordChanged: string;
  twoFactor: boolean;
  sessionsCount: number;
  sessionsMeta: string;
  escrowHeld: string;
  canClose: boolean;
  notifications: NotificationPref[];
}

/* ------------------------------------------------------------------ */
/* Creator                                                             */
/* ------------------------------------------------------------------ */

export interface CreatorCampaignSummary {
  id: number;
  slug: string;
  title: string;
  shortTitle: string;
  status: CampaignStatus;
  statusLabel: string;
}

export interface CreatorShellData {
  /** Also an admin: the sidebar links back to the admin dashboard. */
  isAdmin: boolean;
  creatorName: string;
  creatorInitials: string;
  campaigns: CreatorCampaignSummary[];
  active: CreatorCampaignSummary | null;
  pendingStageCount: number;
}

export interface CreatorFigure {
  label: string;
  value: string;
  meta: string;
}

export interface LadderStage {
  number: string;
  label: string;
  amount: string;
  meta: string;
  badge: string;
  badgeVariant: BadgeVariant;
  highlighted?: boolean;
}

export interface CurrentStage {
  milestoneId: number;
  stageNumber: string;
  totalStages: string;
  label: string;
  amount: string;
  /** draft: evidence not yet submitted · review: window open · awaiting: window closed, moderator to release · disputed: an open case */
  phase: "draft" | "review" | "awaiting" | "disputed";
  dueLabel: string;
  note: string;
  evidence: EvidencePhoto[];
  receipt: EvidenceReceipt | null;
  evidenceAccess: EvidenceAccess;
  requirements: { label: string; met: boolean }[];
  termsNote: string;
  submittedNote: string;
  windowEndsAt: number | null;
  elapsedPct: number;
  disputesNote: string;
  donorCount: number;
  releasesTo: string;
  platformFee: string;
  landsIn: string;
  payoutNote: string;
  dispute: {
    id: number;
    code: string;
    statusLabel: string;
    response: string | null;
    complaint: string | null;
  } | null;
}

export interface CreatorOverviewData {
  campaign: CreatorCampaignSummary;
  launched: boolean;
  /** False when donations go straight to them, so there are no stages. */
  escrow: boolean;
  kycStatus: "none" | "pending" | "verified" | "stale" | "rejected";
  payoutReady: boolean;
  figures: CreatorFigure[];
  stage: CurrentStage | null;
  ladder: LadderStage[];
  recentDonors: DonorEntry[];
  moreDonors: number;
  identityNote: string | null;
}

export interface DonorEntry {
  id: number;
  initials: string;
  name: string;
  photoUrl: string | null;
  /** Only the creator sees `name` and the picture; the campaign's page says Anonymous. */
  nameHidden: boolean;
  amount: string;
  meta: string;
  tier: string;
}

export interface PayoutEntry {
  id: number;
  /** "02 · Pit relining", or "3 donations" for a day without escrow. */
  stage: string;
  /** "Released 22 Jul 2026" */
  when: string;
  gross: string;
  fee: string;
  net: string;
  account: string;
  status: "Paid" | "Pending";
}

export interface NextPayout {
  stage: string;
  gross: string;
  fee: string;
  net: string;
  note: string;
}

export interface CreatorSettingsData {
  creatorId: number;
  studioName: string;
  initials: string;
  location: string;
  bio: string;
  profileImageUrl: string | null;
  coverImageUrl: string | null;
  kycStatus: "none" | "pending" | "verified" | "stale" | "rejected";
  kycLabel: string;
  documentsMeta: string;
  payoutAccount: string;
  payoutAccountAdded: boolean;
  payoutCurrency: string;
  nextPayoutNote: string;
  passwordChanged: string;
  twoFactor: boolean;
  sessionsCount: number;
  sessionsMeta: string;
  campaignLive: boolean;
  notifications: NotificationPref[];
}

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export type DisputeStatus = "Breaching" | "In review" | "Awaiting creator" | "New" | "Resolved";

export interface DisputeRow {
  id: string;
  slug: string;
  campaign: string;
  milestone: string;
  held: string;
  donors: number;
  opened: string;
  deadline: string;
  deadlineUrgent: boolean;
  assignee: string;
  status: DisputeStatus;
  filterTags: ("breaching" | "assigned-to-me" | "awaiting-creator")[];
}

export interface DecisionOption {
  value: string;
  label: string;
  description: string;
}

export interface DisputeCaseDetail {
  disputeId: number;
  id: string;
  slug: string;
  status: DisputeStatus;
  title: string;
  campaign: string;
  campaignSlug: string;
  creator: string;
  creatorInitials: string;
  openedDate: string;
  decideWithin: string;
  disputingTotal: number;
  totalCampaignDonors: number;
  submission: {
    date: string;
    evidence: EvidencePhoto[];
    note: string;
    termsNote: string;
    receipt: EvidenceReceipt | null;
  };
  donorComplaints: {
    initials: string;
    name: string;
    pledged: string;
    date: string;
    note: string;
  }[];
  moreDisputesNote?: string;
  creatorResponse?: { date: string; note: string };
  money: { label: string; value: string }[];
  resolution?: {
    decision: string;
    decidedBy: string;
    decidedDate: string;
    reason: string;
  };
  options: DecisionOption[];
}

export interface ReleaseRow {
  id: string;
  milestoneId: number;
  milestone: string;
  campaign: string;
  creator: string;
  amount: string;
  amountValue: number;
  windowClosed: string;
  disputes: number;
  state: "clear" | "blocked" | "stale-kyc" | "held";
  note?: string;
  disputeSlug?: string;
}

export interface IdentityPanel {
  creator: string;
  documentsCount: string;
  /** `url` opens the uploaded file (admins only); demo records have none. */
  items: { label: string; meta: string; submitted: boolean; url: string | null; kind: "image" | "pdf" | null; name: string | null }[];
  checks: { label: string; variant: BadgeVariant }[];
  /** The payout account the bank statement should match, or null when none is on file. */
  payout: string | null;
}

export interface IdentityRow {
  id: string;
  checkId: number;
  creator: string;
  structure: string;
  country: string;
  documents: string;
  submitted: string;
  blocking: string;
  status: "Incomplete" | "Ready" | "Resubmitted";
  panel: IdentityPanel;
  options: DecisionOption[];
}

export interface RefundBatchRow {
  id: string;
  batchId: number;
  campaign: string;
  reason: string;
  amount: string;
  donors: number;
  status: "Queued" | "Settled" | "Failed";
  failedCount: number;
  settledDate?: string;
}

export interface FailedRefundRow {
  id: string;
  refundId: number;
  donor: string;
  card: string;
  amount: string;
  reason: string;
  action: string;
}

export interface RefundsData {
  totalAmount: string;
  totalDonors: number;
  queued: { count: number; amount: string; donors: number };
  batches: RefundBatchRow[];
  failed: FailedRefundRow[];
  failedSummary: string;
}

export interface ModerationCampaign {
  id: string;
  campaignId: number;
  campaignSlug: string;
  campaign: string;
  imageUrl: string | null;
  campaignMeta: string;
  topReason: string;
  reports: number;
  raised: string;
  oldest: string;
  status: "Under review" | "Triage";
  donors: number;
  description: string;
  reasonBreakdown: { reason: string; count: number; pct: number }[];
  options: DecisionOption[];
}

export type AuditActionType =
  | "Release"
  | "Refund"
  | "Identity"
  | "Takedown"
  | "Hold"
  | "Account"
  | "Dispute"
  | "Moderation";

export interface AuditEntry {
  id: number;
  timestamp: string;
  actor: string;
  action: AuditActionType;
  target: string;
  reason: string;
  amount: string;
  source: string;
  filterTag: "releases" | "refunds" | "takedowns" | "identity" | "account-changes" | "disputes";
}

export interface AdminCounts {
  disputes: number;
  releases: number;
  identity: number;
  refunds: number;
  moderation: number;
  /** Open support messages. */
  inbox: number;
}

export interface AdminOverviewData {
  generatedAt: string;
  creators: {
    creatorId: number;
    userId: number | null;
    name: string;
    initials: string;
    location: string;
    bio: string;
    verified: boolean;
    profileImageUrl: string | null;
    coverImageUrl: string | null;
  }[];
  stats: { label: string; value: string; meta: string; destructive: boolean }[];
  queues: {
    key: string;
    icon: string;
    label: string;
    href: string;
    count: string;
    meta: string;
    badge: string;
    badgeVariant: BadgeVariant;
  }[];
  /** Null for an admin without the audit log. */
  lastActions: { id: number; time: string; moderator: string; action: string; amount: string }[] | null;
  triage: {
    banner: { title: string; meta: string } | null;
    counts: { label: string; value: string }[];
    needsYouFirst: { id: string; slug: string; badge: string; title: string; meta: string }[];
  };
}

export interface EscrowLedgerData {
  totalHeld: string;
  /** Secondary figures shown beside the total, what is owed out of it next. */
  summary: { label: string; value: string }[];
  reconciledAt: string;
  byState: { label: string; value: string; pct: number; color: "accent" | "primary" | "destructive" | "warning" }[];
  byCurrency: { currency: string; held: string; usd: string; campaigns: number }[];
  currencyTotal: { currencies: number; usd: string; campaigns: number };
  largest: { slug: string; campaign: string; creator: string; held: string; stagesLeft: string; disputed: boolean }[];
}

export interface UserProfileData {
  id: number;
  initials: string;
  /** Their picture as a donor. */
  photoUrl: string | null;
  name: string;
  email: string;
  joined: string;
  role: string;
  verified: boolean;
  suspended: boolean;
  managesAdmins: boolean;
  /** What an admin may do; null for everyone else. */
  adminPermissions: AdminPermission[] | null;
  figures: { label: string; value: string }[];
  pledges: { id: number; campaign: string; pledged: string; inEscrow: string; date: string; status: CampaignStatus }[];
  account: { label: string; value: string }[];
  escrowHeld: string;
  creatorProfile: {
    creatorId: number;
    location: string;
    bio: string;
    profileImageUrl: string | null;
    coverImageUrl: string | null;
    /** The masked payout account on file, or null. */
    payoutAccount: string | null;
  } | null;
  /** When sign-in is locked after failed passwords, until when. */
  lockedUntil: string | null;
}

export interface InboxMessage {
  id: number;
  name: string;
  email: string;
  topic: string;
  message: string;
  received: string;
  status: "open" | "handled";
  handled: string | null;
  /** Admin → Users link when the sender was signed in. */
  accountUrl: string | null;
}

export interface AdminCampaignRow {
  id: number;
  slug: string;
  title: string;
  creator: string;
  status: string;
  dbStatus: "draft" | "live" | "paused" | "refunded" | "failed" | "taken_down";
  raised: string;
  goal: string;
  held: string;
  backers: number;
  started: string;
  openReports: number;
  options: DecisionOption[];
}

export interface NewsletterRow {
  id: number;
  email: string;
  accountUrl: string | null;
  subscribed: string;
  unsubscribed: string | null;
}

export interface EmailLogRow {
  id: number;
  at: string;
  to: string;
  subject: string;
  status: "sent" | "failed";
  error: string | null;
}

export interface UserSearchResult {
  id: number;
  name: string;
  initials: string;
  photoUrl: string | null;
  email: string;
  role: string;
  managesAdmins: boolean;
  joined: string;
  lastSignIn: string;
  suspended: boolean;
}

export type UserRoleFilter = "all" | "admin" | "creator" | "donor";

export interface UserSearchData {
  results: UserSearchResult[];
  /** Accounts matching the search in each role, before the role filter. */
  counts: Record<UserRoleFilter, number>;
  /** More accounts match than are listed. */
  truncated: boolean;
}
