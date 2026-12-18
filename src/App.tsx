import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import DigiLearnChat from "@/components/DigiLearnChat";
import Index from "./pages/Index";
import AdminLogin from "@/admin/AdminLogin";
import AdminPortal from "@/admin/AdminPortal";
import { AdminAuthProvider, AdminProtectedRoute } from "@/admin/AdminAuth";
import StudentFeedbackPage from "@/student-feedback/StudentFeedbackPage";
import StudentCoursesPage from "@/student-courses/StudentCoursesPage";
import ResetPassword from "@/pages/ResetPassword";
import AdminSetupComplete from "@/admin/AdminSetupComplete";
import StudentRegistrationPage from "@/student-registration/StudentRegistrationPage";
import StudentCareerProfilePage from "@/student-career/StudentCareerProfilePage";
import StudentJobSearchPage from "@/student-career/StudentJobSearchPage";
import StudentJobApplicationsPage from "@/student-career/StudentJobApplicationsPage";
import StudentSkillAssessmentPage from "@/student-career/StudentSkillAssessmentPage";
import StudentCareerAssistantPage from "@/student-career/StudentCareerAssistantPage";
import StudentDevelopmentPage from "@/student-career/StudentDevelopmentPage";

const queryClient = new QueryClient();

function RoutedApplication() {
  const location = useLocation();
  const dedicatedChat = /^\/student\/chat\/[^/]+$/.test(location.pathname);

  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/admin/login" replace />} />
        <Route path="/student" element={<Index />} />
        <Route path="/student/register" element={<StudentRegistrationPage />} />
        <Route path="/student/profile" element={<StudentCareerProfilePage />} />
        <Route path="/student/jobs" element={<StudentJobSearchPage />} />
        <Route path="/student/applications" element={<StudentJobApplicationsPage />} />
        <Route path="/student/saved-jobs" element={<StudentJobApplicationsPage />} />
        <Route path="/student/assessment" element={<StudentSkillAssessmentPage />} />
        <Route path="/student/career-assistant" element={<StudentCareerAssistantPage />} />
        <Route path="/student/development" element={<StudentDevelopmentPage />} />
        <Route path="/student/chat/:threadId" element={<DigiLearnChat fullPage />} />
        <Route path="/index" element={<Navigate to="/admin/login" replace />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/admin/complete-setup" element={<AdminSetupComplete />} />
        <Route path="/feedback/*" element={<StudentFeedbackPage />} />
        <Route path="/courses" element={<StudentCoursesPage />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route element={<AdminProtectedRoute />}>
          <Route path="/admin/*" element={<AdminPortal />} />
        </Route>
      </Routes>
      {!dedicatedChat && <DigiLearnChat />}
    </AdminAuthProvider>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <BrowserRouter>
        <RoutedApplication />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
