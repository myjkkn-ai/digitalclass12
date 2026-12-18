import { useState } from "react";
import { SkillAssessment } from "@/components/SkillAssessment";
import { CareerRecommendations } from "@/components/CareerRecommendations";
import { ProgressDashboard } from "@/components/ProgressDashboard";
import { CourseRecommendations } from "@/components/CourseRecommendations";
import { UserProfile, CareerPath } from "@/lib/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCareerData } from "@/hooks/useCareerData";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PublicAnnouncements } from "@/components/PublicAnnouncements";
import { Link } from "react-router-dom";
import { matchCareerSkills } from "@/student-career/matching";

const Index = () => {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [recommendations, setRecommendations] = useState<CareerPath[]>([]);
  const { data, isLoading, error } = useCareerData();

  const handleAssessmentSubmit = (profileData: UserProfile) => {
    try {
      setUserProfile(profileData);
      
      if (!data) {
        toast.error("Unable to process assessment: Career data not available");
        return;
      }

      const matchedCareers = data.careerPaths.map(career => ({
        ...career,
        ...matchCareerSkills(profileData.skills, career.requiredSkills),
      })).sort((a, b) => b.matchScore - a.matchScore);

      if (matchedCareers.length === 0) {
        toast.error("No career matches found. Please try adjusting your skills.");
        return;
      }

      setRecommendations(matchedCareers);
      toast.success("Assessment processed successfully!");
    } catch (error) {
      toast.error("Failed to process assessment. Please try again later.");
      console.error("Assessment processing error:", error);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-background p-6">
        <Alert variant="destructive" className="max-w-2xl mx-auto">
          <AlertDescription>
            Failed to load career guidance data. Please refresh the page or try again later.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="text-muted-foreground">Loading career guidance data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/student" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Student Dashboard</Link>
          <Link to="/courses" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Courses &amp; Lessons</Link>
          <Link to="/student/profile" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Career Profile</Link>
          <Link to="/student/assessment" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Skill Assessment</Link>
          <Link to="/student/career-assistant" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">AI Career Assistant</Link>
          <Link to="/student/jobs" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Find Jobs</Link>
          <Link to="/student/applications" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Applications</Link>
          <Link to="/student/development" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Career Toolkit</Link>
          <Link to="/admin/login" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Administrator sign in</Link>
          <Link to="/feedback" className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">Student Feedback</Link>
        </div>
        <h1 className="text-4xl font-bold text-center mb-8">Career Guidance Platform</h1>
        <PublicAnnouncements />
        
        <Tabs defaultValue="assessment" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="assessment">Assessment</TabsTrigger>
            <TabsTrigger value="recommendations">Recommendations</TabsTrigger>
            <TabsTrigger value="progress">Progress</TabsTrigger>
          </TabsList>
          
          <TabsContent value="assessment" className="mt-6">
            <SkillAssessment onSubmit={handleAssessmentSubmit} />
          </TabsContent>
          
          <TabsContent value="recommendations" className="mt-6">
            {recommendations.length > 0 ? (
              <>
                <CareerRecommendations careers={recommendations} />
                {userProfile && <CourseRecommendations userSkills={userProfile.skills} />}
              </>
            ) : (
              <Alert>
                <AlertDescription>
                  Complete the assessment to view your personalized career recommendations.
                </AlertDescription>
              </Alert>
            )}
          </TabsContent>
          
          <TabsContent value="progress" className="mt-6">
            {userProfile ? (
              <ProgressDashboard skills={userProfile.skills} />
            ) : (
              <Alert>
                <AlertDescription>
                  Complete the assessment to view your progress dashboard.
                </AlertDescription>
              </Alert>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Index;