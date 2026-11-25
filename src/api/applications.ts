import { http, httpData } from "./http/client";

// Organisation onboarding (Laravel backend only; the Supabase backend had no review flow).

export type ApplicationStatus = "submitted" | "under_review" | "needs_info" | "approved" | "rejected" | "withdrawn";

export interface Application {
  id: string;
  name: string;
  type: string;
  country: string | null;
  contact_email: string;
  contact_phone: string | null;
  description: string | null;
  sports: string[];
  status: ApplicationStatus;
  decision_note: string | null;
  applicant?: { id: string; name: string; email: string };
  submitted_at: string | null;
}

export type ApplicationInput = Pick<Application, "name" | "type" | "contact_email"> &
  Partial<Pick<Application, "country" | "contact_phone" | "description" | "sports">>;

export const ORGANISATION_TYPES = ["independent", "school", "university", "club", "league", "company", "other"] as const;

export const myApplications = async (): Promise<Application[]> => (await http<{ data: Application[] }>("/organisation-applications/mine")).data;
export const submitApplication = (input: ApplicationInput) => httpData<Application>("/organisation-applications", { method: "POST", body: input });
export const resubmitApplication = (id: string, input: ApplicationInput) => httpData<Application>(`/organisation-applications/${id}`, { method: "PUT", body: input });
export const withdrawApplication = (id: string) => httpData<Application>(`/organisation-applications/${id}/withdraw`, { method: "POST" });

export const reviewQueue = async (status?: ApplicationStatus | "all"): Promise<Application[]> =>
  (await http<{ data: Application[] }>("/admin/applications", { query: { status, per_page: 100 } })).data;
export const decideApplication = (id: string, action: "approve" | "reject" | "request-info", note?: string) =>
  httpData<Application>(`/admin/applications/${id}/${action}`, { method: "POST", body: { note: note || undefined } });
