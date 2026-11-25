export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  created_at: string;
  eventCount: number;
}

export interface OrganizationProfile { name: string; description: string | null; slug: string }

export interface MemberRecord { id: string; user_id: string; role: string; username: string | null }
