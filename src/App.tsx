import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { clearLegacyChatHistory } from "@/lib/clear-legacy-chat-history";
import Index from "./pages/Index";
import EntryPage from "./pages/EntryPage";
import AdminLogin from "@/admin/AdminLogin";
import AdminAccessPage from "@/admin/AdminAccessPage";
import AdminRegistrationPage from "@/admin/AdminRegistrationPage";
import AdminPortal from "@/admin/AdminPortal";
import { AdminAuthProvider, AdminProtectedRoute } from "@/admin/AdminAuth";
import StudentFeedbackPage from "@/student-feedback/StudentFeedbackPage";
import StudentCoursesPage from "@/student-courses/StudentCoursesPage";
import StudentResourcePreviewPage from "@/student-courses/StudentResourcePreviewPage";
import ResetPassword from "@/pages/ResetPassword";
import AdminSetupComplete from "@/admin/AdminSetupComplete";
import StudentRegistrationPage from "@/student-registration/StudentRegistrationPage";
import StudentCareerProfilePage from "@/student-career/StudentCareerProfilePage";
import StudentDashboardPage from "@/student-career/StudentDashboardPage";
import StudentDocumentsPage from "@/student-career/StudentDocumentsPage";
import StudentSkillsPage from "@/student-career/StudentSkillsPage";
import StudentJobRecommendationsPage from "@/student-career/StudentJobRecommendationsPage";
import StudentCompanyProfilesPage from "@/student-career/StudentCompanyProfilesPage";
import StudentSkillImprovementPage from "@/student-career/StudentSkillImprovementPage";
import StudentJobSearchPage from "@/student-career/StudentJobSearchPage";
import StudentJobApplicationsPage from "@/student-career/StudentJobApplicationsPage";
import StudentSkillAssessmentPage from "@/student-career/StudentSkillAssessmentPage";
import StudentCareerAssistantPage from "@/student-career/StudentCareerAssistantPage";
import StudentDevelopmentPage from "@/student-career/StudentDevelopmentPage";
import StudentNotificationsPage from "@/student-career/StudentNotificationsPage";
import StudentChatPage from "@/student-chat/StudentChatPage";
import DigiLearnChatLauncher from "@/student-chat/DigiLearnChatLauncher";
import StudentLoginPage from "./pages/StudentLoginPage";
import { StudentProtectedRoute } from "./components/StudentProtectedRoute";
import { AppThemeProvider } from "@/hooks/app-theme";
import RecruiterAccessPage from "@/recruiter/RecruiterAccessPage";
import RecruiterRegisterPage from "@/recruiter/RecruiterRegisterPage";
import RecruiterLoginPage from "@/recruiter/RecruiterLoginPage";
import RecruiterPendingPage from "@/recruiter/RecruiterPendingPage";
import RecruiterDashboardPage from "@/recruiter/RecruiterDashboardPage";
import { RecruiterProtectedRoute } from "@/recruiter/RecruiterProtectedRoute";
import PwaInstallPrompt from "@/pwa/PwaInstallPrompt";

const queryClient = new QueryClient();

function RoutedApplication() {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="/" element={<EntryPage />} />
        <Route path="/student/login" element={<StudentLoginPage />} />
        <Route path="/student/register" element={<StudentRegistrationPage />} />
        <Route path="/student/jobs" element={<StudentJobSearchPage />} />
        <Route path="/recruiter/access" element={<RecruiterAccessPage />} />
        <Route path="/recruiter/register" element={<RecruiterRegisterPage />} />
        <Route path="/recruiter/login" element={<RecruiterLoginPage />} />
        <Route path="/recruiter/pending" element={<RecruiterPendingPage />} />
        <Route element={<RecruiterProtectedRoute />}>
          <Route path="/recruiter/dashboard" element={<RecruiterDashboardPage />} />
        </Route>
        <Route element={<StudentProtectedRoute />}>
          <Route path="/student" element={<StudentDashboardPage />} />
          <Route path="/student/guidance" element={<Index />} />
          <Route path="/student/profile" element={<StudentCareerProfilePage />} />
          <Route path="/student/certificates" element={<StudentDocumentsPage />} />
          <Route path="/student/documents" element={<Navigate to="/student/certificates" replace />} />
          <Route path="/student/skills" element={<StudentSkillsPage />} />
          <Route path="/student/recommendations" element={<StudentJobRecommendationsPage />} />
          <Route path="/student/companies" element={<StudentCompanyProfilesPage />} />
          <Route path="/student/applications" element={<StudentJobApplicationsPage />} />
          <Route path="/student/saved-jobs" element={<StudentJobApplicationsPage />} />
          <Route path="/student/assessment" element={<StudentSkillAssessmentPage />} />
          <Route path="/student/career-assistant" element={<StudentCareerAssistantPage />} />
          <Route path="/student/development" element={<StudentDevelopmentPage />} />
          <Route path="/student/skill-improvement" element={<StudentSkillImprovementPage />} />
          <Route path="/student/notifications" element={<StudentNotificationsPage />} />
        </Route>
        <Route path="/student/chat" element={<StudentChatPage />} />
        <Route path="/student/chat/:threadId" element={<StudentChatPage />} />
        <Route path="/index" element={<Navigate to="/" replace />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/admin/complete-setup" element={<AdminSetupComplete />} />
        <Route path="/feedback/*" element={<StudentFeedbackPage />} />
        <Route path="/courses" element={<StudentCoursesPage />} />
        <Route path="/learning-resource-preview" element={<StudentResourcePreviewPage />} />
        <Route path="/admin/access" element={<AdminAccessPage />} />
        <Route path="/admin/register" element={<AdminRegistrationPage />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route element={<AdminProtectedRoute />}>
          <Route path="/admin/*" element={<AdminPortal />} />
        </Route>
      </Routes>
    </AdminAuthProvider>
  );
}

function RemoveLegacyChatHistory() {
  useEffect(() => {
    try {
      clearLegacyChatHistory(window.localStorage);
    } catch {
      // The app remains usable when browser storage is unavailable.
    }
  }, []);
  return null;
}

const App = () => (
  <AppThemeProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <PwaInstallPrompt />
        <BrowserRouter>
          <RemoveLegacyChatHistory />
          <DigiLearnChatLauncher />
          <RoutedApplication />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </AppThemeProvider>
);

export default App;
