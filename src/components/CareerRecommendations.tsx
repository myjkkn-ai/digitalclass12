import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CareerPath } from "@/lib/types";

interface CareerRecommendationsProps {
  careers: CareerPath[];
}

export const CareerRecommendations = ({ careers }: CareerRecommendationsProps) => {
  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Recommended Careers</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {careers.map((career) => (
          <div key={career.title} className="space-y-4 p-4 border rounded-lg">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-lg">{career.title}</h3>
              <span className="text-sm text-muted-foreground">{career.averageSalary}/year</span>
            </div>
            <p className="text-sm text-muted-foreground">{career.description}</p>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>Match Score</span>
                <span>{career.matchScore}%</span>
              </div>
              <Progress value={career.matchScore} className="h-2" />
            </div>
            <div>
              <span className="text-sm font-medium">Required Skills:</span>
              <div className="flex flex-wrap gap-2 mt-2">
                {career.requiredSkills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2 py-1 bg-secondary text-secondary-foreground rounded-full text-xs"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};