import { createClient, type User } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { canDeactivateAdministrator, canManuallyAssignRole, canRemoveAdministrator, hasActivePortalRole } from "./authorization.ts";
import { recruiterSelectionCountQuery } from "./selected-applications.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const RequestSchema = z.object({
  action: z.enum(["stats", "list-users", "update-user", "roles-list", "set-role", "student-feedback-metrics"]),
  search: z.string().trim().max(200).optional(),
  status: z.enum(["all", "active", "inactive"]).optional(),
  sort: z.enum(["newest", "oldest", "name", "recent"]).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
  userId: z.string().uuid().optional(),
  displayName: z.string().trim().max(100).optional(),
  avatarUrl: z.string().trim().url().max(2048).nullable().optional(),
  email: z.string().trim().email().max(320).optional(),
  phoneNumber: z.string().trim().max(40).regex(/^\+?[0-9][0-9 ()-]*$/).refine((value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15).nullable().optional(),
  isActive: z.boolean().optional(),
  role: z.enum(["admin", "moderator"]).nullable().optional(),
}).strict();

type PortalRole = "admin" | "moderator";
type AuthUser = User & { banned_until?: string | null; last_sign_in_at?: string | null };

function jsonResponse(body: Record<string, unknown>, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  });
}

async function allAuthUsers(client: any): Promise<AuthUser[]> {
  const users: AuthUser[] = [];
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...(data.users as AuthUser[]));
    if (data.users.length < 1000) break;
  }
  return users;
}

function userIsActive(user: AuthUser) {
  if (!user.banned_until) return true;
  const until = new Date(user.banned_until).getTime();
  return Number.isNaN(until) || until <= Date.now();
}

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function lastMonths(count: number) {
  const current = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - (count - index - 1), 1));
    return { key: monthKey(date), label: date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }) };
  });
}

async function readAllRows<T>(
  queryPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  maxPages = 100,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error } = await queryPage(page * 1000, page * 1000 + 999);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  return rows;
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website is not allowed to use the admin portal." }, 403, origin);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ error: "Some request details were invalid." }, 400, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!cloudUrl || !anonKey || !serviceKey || !authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Please sign in with an authorized administrator account." }, 401, origin);
  }

  const token = authorization.slice("Bearer ".length);
  const caller = createClient(cloudUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: identity, error: identityError } = await caller.auth.getUser(token);
  if (identityError || !identity.user) return jsonResponse({ error: "Your session has expired. Please sign in again." }, 401, origin);

  const { data: accountIsActive, error: activeCheckError } = await caller.rpc("is_current_user_active");
  if (activeCheckError) return jsonResponse({ error: "Your account access could not be verified." }, 503, origin);

  const { data: isAdmin, error: adminCheckError } = await caller.rpc("has_role", { _user_id: identity.user.id, _role: "admin" });
  let callerRole: PortalRole | null = !adminCheckError && isAdmin === true ? "admin" : null;
  if (!callerRole) {
    const { data: isModerator, error: moderatorCheckError } = await caller.rpc("has_role", { _user_id: identity.user.id, _role: "moderator" });
    if (!moderatorCheckError && isModerator === true) callerRole = "moderator";
  }
  if (!hasActivePortalRole(accountIsActive, callerRole)) {
    if (accountIsActive !== true) return jsonResponse({ error: "An active administrator or moderator account is required." }, 403, origin);
    return jsonResponse({ error: "Administrator or moderator access is required." }, 403, origin);
  }

  const { action } = parsed.data;
  const adminOnlyActions = new Set(["stats", "list-users", "update-user", "roles-list", "set-role", "student-feedback-metrics"]);
  if (callerRole !== "admin" && adminOnlyActions.has(action)) return jsonResponse({ error: "Administrator access is required for this action." }, 403, origin);

  const service = createClient(cloudUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    if (action === "student-feedback-metrics") {
      const { data, error } = await service.rpc("student_feedback_admin_metrics");
      if (error || !data) throw new Error("Student feedback evidence could not be loaded.");
      return jsonResponse(data as Record<string, unknown>, 200, origin);
    }

    if (action === "stats") {
      const allUsers = await allAuthUsers(service);
      const [roleResult, recruiterAccountRows] = await Promise.all([
        service.from("user_roles").select("user_id,role"),
        readAllRows<{ id: string }>((from, to) => service.from("recruiter_accounts").select("id").order("id").range(from, to)),
      ]);
      if (roleResult.error) throw roleResult.error;
      const assignedRoles = roleResult.data;
      const privilegedIds = new Set((assignedRoles ?? []).map((row) => row.user_id));
      const recruiterIds = new Set(recruiterAccountRows.map((row) => row.id));
      const students = allUsers.filter((user) => Boolean(user.email_confirmed_at) && !privilegedIds.has(user.id) && !recruiterIds.has(user.id));
      const studentIds = new Set(students.map((student) => student.id));
      const registrations = lastMonths(12);
      const registrationCounts = new Map(registrations.map((item) => [item.key, 0]));
      for (const user of students) {
        const key = monthKey(new Date(user.created_at));
        if (registrationCounts.has(key)) registrationCounts.set(key, (registrationCounts.get(key) ?? 0) + 1);
      }

      const start = new Date();
      start.setUTCMonth(start.getUTCMonth() - 12);
      const activities = await readAllRows<{ profile_id: string; occurred_at: string; activity_type: string; subject_id: string | null }>((from, to) =>
        service.from("student_activity_events").select("profile_id,occurred_at,activity_type,subject_id").gte("occurred_at", start.toISOString()).order("occurred_at", { ascending: true }).range(from, to));
      const dayStarts = Array.from({ length: 30 }, (_, index) => {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        date.setUTCDate(date.getUTCDate() - (29 - index));
        return { key: dayKey(date), label: date.toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) };
      });
      const dayActive = new Map(dayStarts.map((item) => [item.key, new Set<string>()]));
      const monthActive = new Map(registrations.map((item) => [item.key, new Set<string>()]));
      const activeCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const activeRecently = new Set<string>();
      for (const event of activities) {
        if (!studentIds.has(event.profile_id)) continue;
        const at = new Date(event.occurred_at);
        const day = dayActive.get(dayKey(at));
        day?.add(event.profile_id);
        const month = monthActive.get(monthKey(at));
        month?.add(event.profile_id);
        if (at.getTime() >= activeCutoff) activeRecently.add(event.profile_id);
      }
      const [subjectCount, materialCount, jobListingCount, applicationCount, recruiterCount, pendingRecruiterCount, pendingRecruiterJobCount, selectedApplicationCount] = await Promise.all([
        service.from("subjects").select("id", { count: "exact", head: true }),
        service.from("study_materials").select("id", { count: "exact", head: true }),
        service.from("job_listings").select("id", { count: "exact", head: true }).eq("is_active", true),
        service.from("job_applications").select("id", { count: "exact", head: true }),
        service.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "recruiter"),
        service.from("recruiter_accounts").select("id", { count: "exact", head: true }).eq("status", "pending"),
        service.from("job_listings").select("id", { count: "exact", head: true }).eq("source", "recruiter").eq("approval_status", "pending"),
        recruiterSelectionCountQuery(service),
      ]);
      for (const [name, result] of [["subject count", subjectCount], ["material count", materialCount], ["active job count", jobListingCount], ["application count", applicationCount], ["recruiter count", recruiterCount], ["pending recruiter count", pendingRecruiterCount], ["pending recruiter job count", pendingRecruiterJobCount], ["selected application count", selectedApplicationCount]] as const) {
        if (result.error) throw new Error(`Unable to read ${name}.`);
      }
      const { data: recentActivityRows, error: recentActivityError } = await service
        .from("student_activity_events")
        .select("id,profile_id,activity_type,subject_id,occurred_at")
        .order("occurred_at", { ascending: false })
        .limit(10);
      if (recentActivityError) throw new Error("Unable to read recent student activity.");
      const recentRows = (recentActivityRows ?? []).filter((row) => studentIds.has(row.profile_id)).slice(0, 10);
      const lessonViewPrefix = "lesson_view:";
      const lessonViewsById = new Map<string, number>();
      const lessonIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      for (const event of activities) {
        if (!studentIds.has(event.profile_id) || !event.activity_type.startsWith(lessonViewPrefix)) continue;
        const lessonId = event.activity_type.slice(lessonViewPrefix.length);
        if (lessonIdPattern.test(lessonId)) lessonViewsById.set(lessonId, (lessonViewsById.get(lessonId) ?? 0) + 1);
      }
      const recentLessonIds = recentRows.flatMap((row) => row.activity_type.startsWith(lessonViewPrefix) ? [row.activity_type.slice(lessonViewPrefix.length)] : []);
      const materialIdsToRead = [...new Set([...lessonViewsById.keys(), ...recentLessonIds])].filter((id) => lessonIdPattern.test(id));
      let viewedMaterialRows: Array<{ id: string; title: string; subject_id: string }> = [];
      if (materialIdsToRead.length) {
        const { data: materialRows, error: materialRowsError } = await service.from("study_materials").select("id,title,subject_id").in("id", materialIdsToRead);
        if (materialRowsError) throw new Error("Unable to read lesson activity details.");
        viewedMaterialRows = materialRows ?? [];
      }
      const courseActivityCounts = new Map<string, number>();
      for (const event of activities) {
        if (studentIds.has(event.profile_id) && event.subject_id) courseActivityCounts.set(event.subject_id, (courseActivityCounts.get(event.subject_id) ?? 0) + 1);
      }
      const courseIdsToRead = [...new Set([
        ...courseActivityCounts.keys(),
        ...recentRows.map((row) => row.subject_id).filter((id): id is string => Boolean(id)),
        ...viewedMaterialRows.map((row) => row.subject_id),
      ])];
      const [recentProfiles, recentSubjects] = await Promise.all([
        recentRows.length ? service.from("profiles").select("id,display_name").in("id", [...new Set(recentRows.map((row) => row.profile_id))]) : Promise.resolve({ data: [], error: null }),
        courseIdsToRead.length ? service.from("subjects").select("id,name").in("id", courseIdsToRead) : Promise.resolve({ data: [], error: null }),
      ]);
      if (recentProfiles.error || recentSubjects.error) throw new Error("Unable to read recent student activity details.");
      const namesByProfile = new Map((recentProfiles.data ?? []).map((profile) => [profile.id, profile.display_name]));
      const namesBySubject = new Map((recentSubjects.data ?? []).map((subject) => [subject.id, subject.name]));
      const materialsById = new Map(viewedMaterialRows.map((row) => [row.id, row]));
      const mostViewedLessons = [...lessonViewsById.entries()]
        .map(([id, views]) => {
          const lesson = materialsById.get(id);
          return lesson ? { id, title: lesson.title, courseName: namesBySubject.get(lesson.subject_id) ?? "Course", views } : null;
        })
        .filter((lesson): lesson is { id: string; title: string; courseName: string; views: number } => lesson !== null)
        .sort((a, b) => b.views - a.views || a.title.localeCompare(b.title))
        .slice(0, 5);
      const recentActivities = recentRows.map((row) => ({
        id: row.id,
        studentName: namesByProfile.get(row.profile_id) || "Student",
        activityType: row.activity_type.startsWith(lessonViewPrefix)
          ? `Opened lesson: ${materialsById.get(row.activity_type.slice(lessonViewPrefix.length))?.title ?? "Learning material"}`
          : row.activity_type,
        subjectName: row.subject_id ? namesBySubject.get(row.subject_id) ?? null : null,
        occurredAt: row.occurred_at,
      }));
      const subjectActivity = Array.from(courseActivityCounts.entries()).map(([id, value]) => ({ label: namesBySubject.get(id) ?? "Course", value }));
      const activeUsers = students.filter((user) => {
        const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : 0;
        return lastSignIn >= activeCutoff || activeRecently.has(user.id);
      }).length;
      return jsonResponse({
        totalStudents: students.length,
        totalUsers: allUsers.length,
        totalSubjects: subjectCount.count ?? 0,
        totalMaterials: materialCount.count ?? 0,
        activeStudents: activeUsers,
        activeJobListings: jobListingCount.count ?? 0,
        totalApplications: applicationCount.count ?? 0,
        totalRecruiters: recruiterCount.count ?? 0,
        pendingRecruiters: pendingRecruiterCount.count ?? 0,
        pendingRecruiterJobs: pendingRecruiterJobCount.count ?? 0,
        selectedApplications: selectedApplicationCount.count ?? 0,
        registrationsByMonth: registrations.map((item) => ({ label: item.label, value: registrationCounts.get(item.key) ?? 0 })),
        activeByDay: dayStarts.map((item) => ({ label: item.label, value: dayActive.get(item.key)?.size ?? 0 })),
        activeByMonth: registrations.map((item) => ({ label: item.label, value: monthActive.get(item.key)?.size ?? 0 })),
        subjectActivity,
        recentActivities,
        mostViewedLessons,
      }, 200, origin);
    }

    if (action === "list-users") {
      const allUsers = await allAuthUsers(service);
      const userIds = allUsers.map((user) => user.id);
      const recruiterAccountRows = await readAllRows<{ id: string }>((from, to) => service.from("recruiter_accounts").select("id").order("id").range(from, to));
      const recruiterIds = new Set(recruiterAccountRows.map((row) => row.id));
      const roleRows: Array<{ user_id: string; role: string }> = [];
      const profileRows: Array<{ id: string; display_name: string; avatar_url: string | null; age: number | null; phone_number: string | null; college_name: string | null; degree: string | null; department: string | null; graduation_year: number | null; current_location: string | null }> = [];
      const skillRows: Array<{ profile_id: string; skill_name: string; self_assessed_percentage: number }> = [];
      for (let offset = 0; offset < userIds.length; offset += 400) {
        const batch = userIds.slice(offset, offset + 400);
        const [roleResult, profileResult, skillResult] = await Promise.all([
          service.from("user_roles").select("user_id,role").in("user_id", batch),
          service.from("profiles").select("id,display_name,avatar_url,age,phone_number,college_name,degree,department,graduation_year,current_location").in("id", batch),
          service.from("student_skills").select("profile_id,skill_name,self_assessed_percentage").in("profile_id", batch),
        ]);
        if (roleResult.error || profileResult.error || skillResult.error) throw new Error("Student details could not be loaded.");
        roleRows.push(...(roleResult.data ?? []));
        profileRows.push(...(profileResult.data ?? []));
        skillRows.push(...(skillResult.data ?? []));
      }
      const rolesByUser = new Map<string, string[]>();
      for (const row of roleRows) rolesByUser.set(row.user_id, [...(rolesByUser.get(row.user_id) ?? []), row.role]);
      const profilesByUser = new Map(profileRows.map((profile) => [profile.id, profile]));
      const skillsByUser = new Map<string, Array<{ name: string; selfAssessedPercentage: number }>>();
      for (const skill of skillRows) skillsByUser.set(skill.profile_id, [...(skillsByUser.get(skill.profile_id) ?? []), { name: skill.skill_name, selfAssessedPercentage: skill.self_assessed_percentage }]);
      let students = allUsers.map((user) => {
        const profile = profilesByUser.get(user.id);
        return {
          id: user.id,
          email: user.email ?? "",
          displayName: profile?.display_name ?? "",
          avatarUrl: profile?.avatar_url ?? null,
          age: profile?.age ?? null,
          phoneNumber: profile?.phone_number ?? null,
          collegeName: profile?.college_name ?? null,
          degree: profile?.degree ?? null,
          department: profile?.department ?? null,
          graduationYear: profile?.graduation_year ?? null,
          currentLocation: profile?.current_location ?? null,
          skills: skillsByUser.get(user.id) ?? [],
          createdAt: user.created_at,
          lastSignInAt: user.last_sign_in_at ?? null,
          isActive: userIsActive(user),
          roles: rolesByUser.get(user.id) ?? [],
        };
      }).filter((student) => !student.roles.includes("admin") && !student.roles.includes("moderator") && !student.roles.includes("recruiter") && !recruiterIds.has(student.id));
      const needle = parsed.data.search?.toLocaleLowerCase();
      if (needle) students = students.filter((student) => [student.email, student.displayName, student.collegeName ?? "", student.degree ?? "", student.department ?? ""].some((value) => value.toLocaleLowerCase().includes(needle)));
      if (parsed.data.status === "active") students = students.filter((student) => student.isActive);
      if (parsed.data.status === "inactive") students = students.filter((student) => !student.isActive);
      const sort = parsed.data.sort ?? "newest";
      students.sort((a, b) => sort === "name" ? a.displayName.localeCompare(b.displayName) || a.email.localeCompare(b.email)
        : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt)
        : sort === "recent" ? (b.lastSignInAt ?? "").localeCompare(a.lastSignInAt ?? "")
        : b.createdAt.localeCompare(a.createdAt));
      const pageSize = parsed.data.pageSize ?? 25;
      const page = parsed.data.page ?? 1;
      const total = students.length;
      return jsonResponse({ students: students.slice((page - 1) * pageSize, page * pageSize), total, pages: Math.max(1, Math.ceil(total / pageSize)) }, 200, origin);
    }

    if (action === "update-user") {
      const { userId, displayName, avatarUrl, email, phoneNumber, isActive } = parsed.data;
      if (!userId) return jsonResponse({ error: "Choose an account first." }, 400, origin);
      const target = await service.auth.admin.getUserById(userId);
      if (target.error || !target.data.user) return jsonResponse({ error: "That account could not be found." }, 404, origin);
      if (displayName !== undefined || avatarUrl !== undefined || phoneNumber !== undefined) {
        const { error } = await service.from("profiles").upsert({
          id: userId,
          ...(displayName !== undefined ? { display_name: displayName } : {}),
          ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
          ...(phoneNumber !== undefined ? { phone_number: phoneNumber } : {}),
          updated_at: new Date().toISOString(),
        });
        if (error) throw new Error("The account profile could not be saved.");
      }
      if (email !== undefined && email.toLowerCase() !== target.data.user.email?.toLowerCase()) {
        const { error } = await service.auth.admin.updateUserById(userId, { email });
        if (error) throw new Error("The email could not be updated. Verify the new address and try again.");
      }
      if (isActive !== undefined) {
        if (!isActive) {
          const { data: targetRoles, error: targetRoleError } = await service.from("user_roles").select("role").eq("user_id", userId);
          if (targetRoleError) throw new Error("Account permissions could not be checked.");
          const targetIsAdmin = (targetRoles ?? []).some((item) => item.role === "admin");
          if (targetIsAdmin) {
            const { data: adminRows, error: adminsError } = await service.from("user_roles").select("user_id").eq("role", "admin");
            if (adminsError) throw new Error("Administrator accounts could not be checked.");
            const allUsers = await allAuthUsers(service);
            const activeAdminIds = new Set((adminRows ?? []).filter((admin) => {
              const adminUser = allUsers.find((item) => item.id === admin.user_id);
              return adminUser && userIsActive(adminUser);
            }).map((admin) => admin.user_id));
            if (!canDeactivateAdministrator({ targetUserId: userId, actorUserId: identity.user.id, isActiveTarget: activeAdminIds.has(userId), activeAdministratorCount: activeAdminIds.size })) {
              return jsonResponse({ error: userId === identity.user.id ? "You cannot deactivate your own administrator account while signed in." : "The last active administrator cannot be deactivated." }, 400, origin);
            }
          }
        }
        const { error } = await service.auth.admin.updateUserById(userId, { ban_duration: isActive ? "none" : "876000h" });
        if (error) throw new Error("The account status could not be updated.");
      }
      return jsonResponse({ success: true }, 200, origin);
    }

    if (action === "roles-list") {
      const { data: assignments, error } = await service.from("user_roles").select("user_id,role").in("role", ["admin", "moderator"]);
      if (error) throw error;
      const allUsers = await allAuthUsers(service);
      const authById = new Map(allUsers.map((user) => [user.id, user]));
      const ids = (assignments ?? []).map((item) => item.user_id);
      const { data: profiles, error: profileError } = ids.length ? await service.from("profiles").select("id,display_name,phone_number").in("id", ids) : { data: [], error: null };
      if (profileError) throw profileError;
      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
      const users = (assignments ?? []).map((item) => ({
        id: item.user_id,
        email: authById.get(item.user_id)?.email ?? "",
        displayName: profileById.get(item.user_id)?.display_name ?? "",
        phoneNumber: profileById.get(item.user_id)?.phone_number ?? "",
        isActive: authById.has(item.user_id) ? userIsActive(authById.get(item.user_id)!) : false,
        role: item.role as PortalRole,
      })).filter((item) => item.email);
      return jsonResponse({ users }, 200, origin);
    }

    if (action === "set-role") {
      const email = parsed.data.email?.toLowerCase();
      if (!email || parsed.data.role === undefined) return jsonResponse({ error: "Provide an account email and role." }, 400, origin);
      const allUsers = await allAuthUsers(service);
      const target = allUsers.find((user) => user.email?.toLowerCase() === email);
      if (!target) return jsonResponse({ error: "No registered account uses that email." }, 404, origin);
      if (!parsed.data.role) {
        if (target.id === identity.user.id) return jsonResponse({ error: "You cannot remove your own portal access while signed in." }, 400, origin);
        const { data: recruiterAccount, error: recruiterAccountError } = await service.from("recruiter_accounts").select("id").eq("id", target.id).maybeSingle();
        if (recruiterAccountError) throw new Error("The account type could not be verified.");
        if (recruiterAccount) return jsonResponse({ error: "Recruiter access must be suspended through Recruiters & jobs so its listings are hidden safely." }, 403, origin);
        const { data: admins, error } = await service.from("user_roles").select("user_id").eq("role", "admin");
        if (error) throw error;
        const isAdminTarget = (admins ?? []).some((item) => item.user_id === target.id);
        const authUsers = await allAuthUsers(service);
        const authById = new Map(authUsers.map((item) => [item.id, item]));
        const activeAdministratorIds = new Set((admins ?? []).filter((item) => {
          const adminUser = authById.get(item.user_id);
          return adminUser && userIsActive(adminUser);
        }).map((item) => item.user_id));
        if (!canRemoveAdministrator({ isAdministrator: isAdminTarget, isActiveTarget: activeAdministratorIds.has(target.id), administratorCount: (admins ?? []).length, activeAdministratorCount: activeAdministratorIds.size })) {
          return jsonResponse({ error: activeAdministratorIds.size <= 1 && activeAdministratorIds.has(target.id) ? "The last active administrator cannot be removed." : "The last administrator cannot be removed." }, 400, origin);
        }
        const { error: deleteError } = await service.from("user_roles").delete().eq("user_id", target.id);
        if (deleteError) throw new Error("Portal access could not be removed.");
      } else {
        if (!canManuallyAssignRole(parsed.data.role)) {
          return jsonResponse({ error: "New administrator access must be completed through the secure invitation flow." }, 403, origin);
        }
        const { data: recruiterAccount, error: recruiterAccountError } = await service.from("recruiter_accounts").select("id").eq("id", target.id).maybeSingle();
        if (recruiterAccountError) throw new Error("The account type could not be verified.");
        if (recruiterAccount) return jsonResponse({ error: "Recruiter accounts cannot be converted into administrator accounts. Use separate accounts for each role." }, 409, origin);
        const { error } = await service.from("user_roles").upsert({ user_id: target.id, role: parsed.data.role }, { onConflict: "user_id,role" });
        if (error) throw new Error("That role could not be assigned.");
      }
      return jsonResponse({ success: true }, 200, origin);
    }

    return jsonResponse({ error: "This admin action is not available." }, 400, origin);
  } catch (error) {
    console.error("Admin API request failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "The admin request could not be completed. Please try again." }, 500, origin);
  }
});