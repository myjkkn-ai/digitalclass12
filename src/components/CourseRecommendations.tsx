import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Course, Skill } from "@/lib/types";
import { courses } from "@/lib/mock-data";

interface CourseRecommendationsProps {
  userSkills: Skill[];
}

export const CourseRecommendations = ({ userSkills }: CourseRecommendationsProps) => {
  // Find courses that target skills with low ratings
  const recommendedCourses = courses.filter(course =>
    course.targetSkills.some(targetSkill =>
      userSkills.some(userSkill =>
        userSkill.name === targetSkill && userSkill.level < 70
      )
    )
  );

  return (
    <Card className="w-full max-w-2xl mx-auto mt-6">
      <CardHeader>
        <CardTitle>Recommended Courses</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {recommendedCourses.map((course) => (
          <div key={course.id} className="p-4 border rounded-lg space-y-2">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-semibold">{course.title}</h3>
                <p className="text-sm text-muted-foreground">{course.description}</p>
              </div>
              <Badge variant="secondary">{course.difficulty}</Badge>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>Duration: {course.duration}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {course.targetSkills.map((skill) => (
                <Badge key={skill} variant="outline">{skill}</Badge>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};