export type UserRole = 'STUDENT' | 'MODERATOR' | 'ADMIN' | 'SUPER_ADMIN';

export interface UserStats {
  posts: number;
  resources: number;
  answers: number;
  helpful: number;
}

export interface User {
  id: number;
    bio?: string;
  phone?: string;
  location?: string;
  website?: string;
  linkedin_url?: string;
  github_url?: string;
  profile_visibility?: 'PUBLIC' | 'PRIVATE';
  show_email?: boolean;
  show_student_id?: boolean;
  name: string;
  email: string;
  studentId: string;
  student_id?: string;
  role: UserRole;
  department: string;
  batch: string;
  avatar_url?: string;
  cover_url?: string | null;
  knowledge_points: number;
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  stats?: UserStats;
  created_at?: string;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  department_name?: string;
  department_code?: string;
  semester?: string;
  instructor_name?: string;
  instructor_title?: string;
  description?: string;
  resources_count?: number;
  department_id?: number | null;
}

export interface Attachment {
  id?: number;
  name: string;
  size: string;
  type: string;
  url?: string;
}

export interface Post {
  id: number;
  status?: 'PUBLISHED' | 'PENDING' | 'UNDER_REVIEW' | 'HIDDEN' | 'REMOVED' | 'REJECTED';
  type: 'Knowledge' | 'Resource' | 'Question' | 'Project' | 'Link' | 'Media';
  title: string;
  content: string;
  moderation?: {
  aiDecision: string | null;
  riskLevel: string | null;
  confidence: number | null;
  reasons: string[];
  reviewStatus: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
};
  tags: string[];
  helpfulCount: number;
  commentsCount: number;
  hasLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  author: {
    id: number;
    name: string;
    meta: string;
    avatar?: string;
  };
  course?: {
    code: string;
    name: string;
  } | null;
   attachment?: Attachment | null;
  attachments?: Attachment[];
}

export interface Comment {
  id: number;
  content: string;
  helpfulCount: number;
  createdAt: string;
  author: {
    id: number;
    name: string;
    meta: string;
    avatar?: string;
    role?: UserRole;
    isAuthor?: boolean;
  };
  replies?: Comment[];
}

export interface AdminKPIs {
  totalStudents: number;
  totalResources: number;
  totalDiscussions: number;
  totalCourses: number;
  reportedContent: number;
}

export interface AdminReport {
  id: number;
  post_id: number;
  post_title: string;
  post_content: string;
  reason: string;
  reporter_name: string;
  reporter_email: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  created_at: string;
}

export interface AuditLog {
  id: number;
  action: string;
  target_type: string;
  target_id: number;
  details: string;
  actor_name: string;
  actor_email: string;
  actor_role: string;
  created_at: string;
}


// ============================================
// AI CONTENT MODERATION
// ============================================

export type ModerationDecision =
  | 'AUTO_PUBLISH'
  | 'NEEDS_REVIEW'
  | 'AI_REJECT';

export type ModerationRisk =
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH'
  | 'CRITICAL';

export type ModerationReviewStatus =
  | 'PENDING'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED';



export interface ModerationAttachment {
  id: number;
  name: string;
  size: number;
  type: string | null;
  previewUrl: string;
  downloadUrl: string;
}  

export interface ModerationQueueItem {
  queue_id: number;
  post_id: number;

  ai_decision: ModerationDecision;
  risk_level: ModerationRisk;
  confidence: number;
  ai_reasons: string[] | string | null;
  ai_model: string | null;
  ai_checked_at: string | null;
  attachments: ModerationAttachment[];

  review_status: ModerationReviewStatus;
  queued_at: string;

  author_id: number;
  author_name: string;
  author_email: string;
  author_student_id: string | null;

  type: string;
  title: string;
  content: string;
  tags: string[] | string | null;

  post_status: string;
  post_created_at: string;
}

export interface ModerationQueueResponse {
  count: number;
  posts: ModerationQueueItem[];
}

export interface ModerationActionResponse {
  success: boolean;
  message: string;
  postId: number;
  status: string;
  reviewStatus: ModerationReviewStatus;
  pointsAwarded: number;
}
