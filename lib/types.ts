export type OpportunityStatus =
  | "new"
  | "classified"
  | "qualified"
  | "ignored"
  | "drafted"
  | "awaiting_review"
  | "approved"
  | "rejected"
  | "posted"
  | "failed"
  | "competitor";

export type ResponseMode =
  | "answer_and_recommend"
  | "recommend_only"
  | "answer_only"
  | "do_not_reply";

export type Classification = {
  relevance_score: number;
  intent: string;
  dialect: "western" | "eastern" | "unknown";
  commercial_intent: number;
  recommended_product_key: string | null;
  recommended_product_keys: string[];
  response_mode: ResponseMode;
  answer_confidence: number;
  should_reply: boolean;
  confidence: number;
  reason: string;
};

export type ProductMetadata = {
  offer?: string;
  claims?: string[];
  recommendation_notes?: string[];
  awaiting_url?: boolean;
  approved_copy?: string[];
};

export type Product = {
  id?: string;
  key: string;
  name: string;
  description: string;
  url: string | null;
  intent_keys: string[];
  active?: boolean;
  priority?: number;
  metadata?: ProductMetadata | Record<string, unknown>;
};

export type Draft = {
  id?: string;
  body: string;
  version?: number;
  status?: string;
};

export type ActivityItem = {
  id: string;
  type: string;
  label: string;
  detail?: string | null;
  created_at: string;
};

export type ThreadItem = {
  id: string;
  author: string | null;
  author_avatar_url?: string | null;
  content: string;
  original_url: string | null;
  detected_at: string;
  relativeTime: string;
  is_thread_root: boolean;
  status: OpportunityStatus;
  suppression_reason: string | null;
};

export type AutomationStatus = {
  syftenConnected: boolean;
  openAIConnected: boolean;
  youtubeConnected: boolean;
  apifyConnected: boolean;
  lastSyftenCheck: string | null;
  lastYouTubeCheck: string | null;
  lastApifyCheck: string | null;
  lastPipelineRun: string | null;
  lastSyftenCursor: string | null;
  newToday: number;
};

export type OrganizationPlan = "starter" | "growth" | "pro";
export type OrganizationStatus = "trial" | "active" | "inactive";

export type OAuthPlatform = "youtube" | "reddit";

export type ConnectedOAuthAccount = {
  id: string;
  organization_id: string;
  platform: OAuthPlatform;
  account_id: string | null;
  account_name: string | null;
  account_handle: string | null;
  token_expires_at: string | null;
  scopes: string[];
  status: "connected" | "expired" | "revoked";
  connected_at: string;
};

export type PlatformKeywordsMap = {
  reddit?: string[];
  x?: string[];
  linkedin?: string[];
  facebook?: string[];
  instagram?: string[];
  youtube?: string[];
  [platform: string]: string[] | undefined;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  website: string | null;
  plan: OrganizationPlan;
  status: OrganizationStatus;
  description?: string;
  offer?: string;
  keywords?: string[];
  platform_keywords?: PlatformKeywordsMap;
  competitors?: string[];
  auto_posting_enabled?: boolean;
  billing_email?: string | null;
  woocommerce_order_id?: string | null;
  woocommerce_subscription_id?: string | null;
  created_at: string;
};

export type OpportunityView = {
  id: string;
  organization_id?: string;
  platform: string;
  community: string | null;
  author: string | null;
  author_avatar_url?: string | null;
  title: string | null;
  content: string;
  original_url: string | null;
  published_at: string | null;
  detected_at: string;
  relativeTime: string;
  status: OpportunityStatus;
  matched_filter?: string | null;
  thread_key?: string | null;
  is_thread_root?: boolean;
  suppression_reason?: string | null;
  engagement?: { likes: number | null; comments: number | null };
  classification?: Classification | null;
  product?: Product | null;
  products?: Product[];
  draft?: Draft | null;
  activity?: ActivityItem[];
  thread_items?: ThreadItem[];
};
