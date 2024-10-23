import { useState } from "react";
import { SkillAssessment } from "@/components/SkillAssessment";
import { CareerRecommendations } from "@/components/CareerRecommendations";
import { ProgressDashboard } from "@/components/ProgressDashboard";
import { CourseRecommendations } from "@/components/CourseRecommendations";
import { careerPaths } from "@/lib/mock-data";
import { UserProfile, CareerPath } from "@/lib/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const Index = () => {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [recommendations, setRecommendations] = useState<CareerPath[]>(careerPaths);

  const handleAssessmentSubmit = (data: UserProfile) => {
    setUserProfile(data);
    
    // Simple matching algorithm
    const updatedRecommendations = careerPaths.map(career => ({
      ...career,
      matchScore: Math.floor(Math.random() * 40) + 60, // Mock score between 60-100
    }));
    
    setRecommendations(updatedRecommendations);
  };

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