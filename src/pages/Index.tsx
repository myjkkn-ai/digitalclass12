import { useState } from "react";
import { SkillAssessment } from "@/components/SkillAssessment";
import { CareerRecommendations } from "@/components/CareerRecommendations";
import { ProgressDashboard } from "@/components/ProgressDashboard";
import { CourseRecommendations } from "@/components/CourseRecommendations";
import { UserProfile, CareerPath } from "@/lib/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCareerData } from "@/hooks/useCareerData";
import { toast } from "sonner";

const Index = () => {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [recommendations, setRecommendations] = useState<CareerPath[]>([]);
  const { data, isLoading } = useCareerData();

  const handleAssessmentSubmit = (profileData: UserProfile) => {
    setUserProfile(profileData);
    
    if (!data) {
      toast.error("Unable to process assessment");
      return;
    }

    // Match user skills with career paths from the loaded data
    const matchedCareers = data.careerPaths.map(career => {
      const matchScore = calculateMatchScore(profileData.skills, career.requiredSkills);
      return {
        ...career,
        matchScore,
      };
    }).sort((a, b) => b.matchScore - a.matchScore);

    setRecommendations(matchedCareers);
    toast.success("Assessment processed successfully!");
  };

  const calculateMatchScore = (userSkills: UserProfile['skills'], requiredSkills: string[]) => {
    let score = 0;
    requiredSkills.forEach(required => {
      const userSkill = userSkills.find(skill => skill.name === required);
      if (userSkill) {
        score += userSkill.level;
      }
    });
    return Math.round(score / requiredSkills.length);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-8">
        <h1 className="text-4xl font-bold text-center mb-8">Career Guidance Platform</h1>
        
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
            <CareerRecommendations careers={recommendations} />
            {userProfile && <CourseRecommendations userSkills={userProfile.skills} />}
          </TabsContent>
          
          <TabsContent value="progress" className="mt-6">
            {userProfile ? (
              <ProgressDashboard skills={userProfile.skills} />
            ) : (
              <div className="text-center text-muted-foreground">
                Complete the assessment to view your progress
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Index;