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
  totalQuestions: number;
  totalConversations: number;
  activeStudents: number;
  activeJobListings: number;
  totalApplications: number;
  registrationsByMonth: TrendPoint[];
  activeByDay: TrendPoint[];
  activeByMonth: TrendPoint[];
  subjectActivity: SubjectActivityPoint[];
  chatbotUsageByDay: TrendPoint[];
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
  if (error) throw new Error(error.message || "The admin service is unavailable.");
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export function messageForError(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}