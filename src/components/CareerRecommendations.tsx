import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CareerPath } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

interface CareerRecommendationsProps {
  careers: CareerPath[];
}

export const CareerRecommendations = ({ careers }: CareerRecommendationsProps) => {
  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Recommended Careers</CardTitle>
        <CardDescription>Match percentage is the average of your self-assessed ratings for required skills; skills you haven’t added count as 0%.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {careers.map((career) => (
          <div key={career.title} className="space-y-4 p-4 border rounded-lg">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-lg">{career.title}</h3>
            </div>
            {career.matchCategory && <Badge variant="secondary">{career.matchCategory}</Badge>}
            <p className="text-sm text-muted-foreground">{career.description}</p>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>Match Score</span>
                <span>{career.matchScore}%</span>
              </div>
              <Progress value={career.matchScore} className="h-2" />
            </div>
            {career.missingSkills?.length ? <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">Improvement areas:</span> {career.missingSkills.join(", ")}</p> : null}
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