import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skill } from "@/lib/types";

interface ProgressDashboardProps {
  skills: Skill[];
}

export const ProgressDashboard = ({ skills }: ProgressDashboardProps) => {
  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Progress Dashboard</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">These are your current self-assessed levels, not verified test scores. Historical progress appears after you save skill ratings in your Career Profile.</p>

        <div className="space-y-4">
          <h3 className="font-semibold">Current Skill Levels</h3>
          {skills.map((skill) => (
            <div key={skill.name} className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>{skill.name}</span>
                <span>{skill.level}%</span>
              </div>
              <Progress value={skill.level} className="h-2" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};