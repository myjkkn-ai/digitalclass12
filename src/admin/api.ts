import { supabase } from "@/integrations/supabase/client";

export interface TrendPoint {
  label: string;
  value: number;
}

export interface SubjectActivityPoint {
  label: string;
  value: number;
}

export interface RecentStudentActivity {
  id: string;
  studentName: string;
  activityType: string;
  subjectName: string | null;
  occurredAt: string;
}

export interface MostViewedLesson {
  id: string;
  title: string;
  courseName: string;
  views: number;
}

export interface AdminStats {
  totalStudents: number;
  totalUsers: number;
  totalSubjects: number;
  totalMaterials: number;
  activeStudents: number;
  activeJobListings: number;
  totalApplications: number;
  totalRecruiters: number;
  pendingRecruiters: number;
  pendingRecruiterJobs: number;
  selectedApplications: number;
  registrationsByMonth: TrendPoint[];
  activeByDay: TrendPoint[];
  activeByMonth: TrendPoint[];
  subjectActivity: SubjectActivityPoint[];
  recentActivities: RecentStudentActivity[];
  mostViewedLessons: MostViewedLesson[];
}

export interface AdminStudent {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  age: number | null;
  phoneNumber: string | null;
  collegeName: string | null;
  degree: string | null;
  department: string | null;
  graduationYear: number | null;
  currentLocation: string | null;
  skills: Array<{ name: string; selfAssessedPercentage: number }>;
  createdAt: string;
  lastSignInAt: string | null;
  isActive: boolean;
  roles: string[];
}

export async function adminAction<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("admin-api", {
    body: { action, ...payload },
  });
  if (error) throw new Error(await messageForFunctionError(error));
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export async function messageForFunctionError(error: unknown): Promise<string> {
  const context = error && typeof error === "object" && "context" in error
    ? (error as { context?: unknown }).context
    : null;
  if (context instanceof Response) {
    try {
      const body: unknown = await context.clone().json();
      if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
        return body.error;
      }
    } catch {
      // Use the SDK message when the response body is empty or not JSON.
    }
  }
  return error instanceof Error && error.message ? error.message : "The admin service is unavailable.";
}

export function messageForError(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}