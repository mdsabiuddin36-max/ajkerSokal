export type RoleName =
  | 'Super Admin'
  | 'Admin'
  | 'Editor'
  | 'Reporter'
  | 'Photojournalist'
  | 'Moderator'
  | 'SEO Manager'
  | 'Advertisement Manager'
  | 'User';

export type PermissionCode =
  | 'create_article'
  | 'edit_article'
  | 'publish_article'
  | 'delete_article'
  | 'manage_users'
  | 'manage_comments'
  | 'manage_categories'
  | 'manage_media'
  | 'manage_ads'
  | 'manage_seo'
  | 'view_analytics'
  | 'manage_settings';

export type ArticleStatus =
  | 'draft'
  | 'pending_review'
  | 'changes_requested'
  | 'scheduled'
  | 'published'
  | 'trash';

export type EditorBlockType =
  | 'paragraph'
  | 'heading'
  | 'quote'
  | 'list'
  | 'image'
  | 'divider'
  | 'table'
  | 'embed'
  | 'related';

export interface EditorBlock {
  id: string;
  type: EditorBlockType;
  content?: string;
  level?: 2 | 3;
  items?: string[];
  url?: string;
  caption?: string;
  credit?: string;
  alt?: string;
  rows?: string[][];
  relatedSlug?: string;
  relatedTitle?: string;
}

export interface UserSessionInfo {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  show_phone?: number;
  whatsapp_number?: string | null;
  show_whatsapp?: number;
  facebook_url?: string | null;
  show_facebook?: number;
  address?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  roles: RoleName[];
  permissions: PermissionCode[];
  is_banned: number;
  two_factor_enabled: number;
  created_at: string;
}

export interface AccountRequestItem {
  id: string;
  applicant_name: string;
  father_name: string;
  mother_name: string;
  date_of_birth: string;
  nid_number: string;
  permanent_address: string;
  present_address: string | null;
  requested_role: 'Reporter' | 'Editor';
  email: string;
  phone: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_user_id: string | null;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface PublicAuthorProfile {
  id: string;
  user_id: string | null;
  name: string;
  designation: string;
  bio: string | null;
  avatar_url: string | null;
  location: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  facebook_url: string | null;
  roles: string[];
  follower_count: number;
  is_following: boolean;
  article_count: number;
  articles: ArticleSummary[];
}

export interface PublisherInfo {
  name: string;
  address: string;
}

export interface Category {
  id: string;
  name_bn: string;
  name_en: string;
  slug: string;
  parent_id: string | null;
  description: string | null;
  sort_order: number;
  is_in_nav: number;
  is_active: number;
}

export interface Author {
  id: string;
  user_id: string | null;
  name: string;
  designation: string;
  bio: string | null;
  avatar_url: string | null;
  location: string | null;
  email: string | null;
  article_count?: number;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
}

export interface CorrectionItem {
  id: string;
  article_id: string;
  note: string;
  corrected_by: string;
  created_at: string;
}

export interface ArticleSummary {
  id: string;
  headline: string;
  subheadline: string | null;
  slug: string;
  summary: string | null;
  featured_image: string | null;
  image_alt: string | null;
  image_caption: string | null;
  image_credit: string | null;
  category_id: string;
  category_name_bn?: string;
  category_slug?: string;
  subcategory: string | null;
  location_tag: string | null;
  author_id: string;
  author_name?: string;
  author_designation?: string;
  author_avatar?: string | null;
  status: ArticleStatus;
  is_featured: number;
  is_editors_choice: number;
  is_breaking: number;
  views: number;
  unique_views: number;
  shares: number;
  reading_time_sec: number;
  published_at: string | null;
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
  tags?: Tag[];
  comment_count?: number;
  bookmark_count?: number;
}

export interface ArticleDetail extends ArticleSummary {
  blocks: EditorBlock[];
  body_text: string;
  seo_title: string | null;
  meta_description: string | null;
  focus_keyword: string | null;
  canonical_url: string | null;
  corrections: CorrectionItem[];
  reactions: Record<string, number>;
  user_reaction: string | null;
  is_bookmarked: boolean;
  is_following_author?: boolean;
}

export interface BreakingNewsItem {
  id: string;
  title: string;
  link_slug: string | null;
  priority: number;
  is_active: number;
  scheduled_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface CommentItem {
  id: string;
  article_id: string;
  article_headline?: string;
  article_slug?: string;
  category_slug?: string;
  user_id: string;
  user_name: string;
  user_avatar: string | null;
  parent_id: string | null;
  content: string;
  status: 'approved' | 'hidden' | 'spam';
  likes_count: number;
  user_liked?: boolean | number;
  user_reaction?: string | null;
  reactions?: Record<string, number>;
  reports_count: number;
  created_at: string;
  replies?: CommentItem[];
}

export interface ArticleReportItem {
  id: string;
  article_id: string;
  article_headline: string;
  article_slug: string;
  article_status: ArticleStatus;
  category_slug: string;
  category_name_bn: string;
  user_id: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
  reason: string;
  details: string | null;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface CommentReportItem {
  id: string;
  comment_id: string;
  article_id: string;
  article_headline: string;
  article_slug: string;
  category_slug: string;
  comment_content: string;
  comment_status: 'approved' | 'hidden' | 'spam';
  commenter_name: string;
  commenter_email: string;
  user_id: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
  reason: string;
  details: string | null;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface PhotoAlbum {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  cover_image: string | null;
  photographer: string | null;
  created_at: string;
  images: {
    id: string;
    image_url: string;
    caption: string | null;
    credit: string | null;
    sort_order: number;
  }[];
}

export interface PollItem {
  id: string;
  question: string;
  starts_at: string;
  ends_at: string;
  is_active: number;
  total_votes: number;
  user_voted_option_id: string | null;
  options: {
    id: string;
    label: string;
    votes_count: number;
  }[];
}

export interface JobItem {
  id: string;
  company: string;
  position: string;
  location: string;
  salary: string | null;
  deadline: string;
  requirements: string;
  application_url: string | null;
  description: string;
  is_active: number;
  created_at: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  notice_type: 'public' | 'education' | 'job' | 'emergency' | 'announcement';
  body: string;
  attachment_url: string | null;
  published_at: string;
  is_active: number;
}

export interface Advertisement {
  id: string;
  advertiser: string;
  title: string;
  image_url: string;
  target_url: string;
  placement: 'header' | 'homepage' | 'sidebar' | 'article' | 'in_content' | 'mobile' | 'sticky' | 'native';
  priority: number;
  device: 'all' | 'desktop' | 'mobile';
  status: 'active' | 'paused';
  starts_at: string | null;
  ends_at: string | null;
  impressions: number;
  clicks: number;
}

export interface HomepageSection {
  id: string;
  section_key: string;
  title_bn: string;
  section_type:
    | 'hero'
    | 'latest'
    | 'category_grid'
    | 'local_hub'
    | 'most_read'
    | 'editors_choice'
    | 'opinion_features'
    | 'photo_gallery'
    | 'poll_jobs_notice'
    | 'newsletter'
    | 'ad_banner';
  category_slug: string | null;
  sort_order: number;
  is_visible: number;
  item_limit: number;
}

export interface SiteSettings {
  site_title: string;
  site_tagline: string;
  site_description: string;
  site_logo: string;
  header_logo_text: string;
  show_header_logo: boolean;
  show_header_title: boolean;
  show_header_tagline: boolean;
  header_location_text: string;
  breaking_badge_text: string;
  home_nav_label: string;
  latest_nav_label: string;
  show_footer_logo: boolean;
  show_footer_title: boolean;
  footer_categories_heading: string;
  footer_links_heading: string;
  footer_copyright_text: string;
  footer_publisher_prefix: string;
  footer_publisher_name: string;
  footer_publisher_address: string;
  staff_guideline_title: string;
  staff_guideline: string;
  contact_email: string;
  contact_phone: string;
  office_address: string;
  use_bengali_numerals: boolean;
  maintenance_mode: boolean;
  default_dark_mode: boolean;
  enable_comments: boolean;
  enable_reactions: boolean;
  enable_newsletter: boolean;
  enable_push: boolean;
  enable_ads: boolean;
  enable_ai: boolean;
  enable_registration: boolean;
  facebook_url: string;
  youtube_url: string;
  x_url: string;
}

export interface MediaAsset {
  id: string;
  filename: string;
  url: string;
  folder: string;
  mime_type: string;
  size_bytes: number;
  alt_text: string | null;
  caption: string | null;
  credit: string | null;
  uploaded_by: string | null;
  created_at: string;
  usage_count?: number;
}

export interface NotificationItem {
  id: string;
  user_id: string | null;
  title: string;
  message: string;
  link_url: string | null;
  notif_type: 'breaking' | 'comment_reply' | 'category' | 'system';
  is_read: number;
  read_at?: string | null;
  created_at: string;
}

export interface StaticPage {
  id: string;
  slug: string;
  title: string;
  content: string;
  updated_at: string;
}
