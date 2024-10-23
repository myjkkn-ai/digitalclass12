import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Skill, AcademicRecord, ExtracurricularActivity } from "@/lib/types";
import { toast } from "sonner";

interface SkillAssessmentProps {
  onSubmit: (data: {
    skills: Skill[];
    academicRecord: AcademicRecord;
    extracurriculars: ExtracurricularActivity[];
  }) => void;
}

export const SkillAssessment = ({ onSubmit }: SkillAssessmentProps) => {
  const [skills, setSkills] = useState<Skill[]>([
    { name: "Programming", level: 50 },
    { name: "Problem Solving", level: 50 },
    { name: "Communication", level: 50 },
  ]);

  const [gpa, setGpa] = useState<string>("");
  const [subjects, setSubjects] = useState<string>("");
  const [activity, setActivity] = useState<string>("");
  const [role, setRole] = useState<string>("");
  const [duration, setDuration] = useState<string>("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!gpa || !subjects || !activity || !role || !duration) {
      toast.error("Please fill in all fields");
      return;
    }

    const data = {
      skills,
      academicRecord: {
        gpa: parseFloat(gpa),
        subjects: subjects.split(",").map(s => s.trim()),
      },
      extracurriculars: [{
        name: activity,
        role,
        duration,
      }],
    };

    onSubmit(data);
    toast.success("Assessment submitted successfully!");
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Skill Assessment</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <h3 className="font-semibold">Rate Your Skills</h3>
            {skills.map((skill, index) => (
              <div key={skill.name} className="space-y-2">
                <label className="text-sm font-medium">{skill.name}</label>
                <Slider
                  value={[skill.level]}
                  onValueChange={(value) => {
                    const newSkills = [...skills];
                    newSkills[index].level = value[0];
                    setSkills(newSkills);
                  }}
                  max={100}
                  step={1}
                />
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold">Academic Record</h3>
            <div className="space-y-2">
              <label className="text-sm font-medium">GPA</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                max="4"
                value={gpa}
                onChange={(e) => setGpa(e.target.value)}
                placeholder="Enter your GPA (0-4)"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Strong Subjects</label>
              <Input
                value={subjects}
                onChange={(e) => setSubjects(e.target.value)}
                placeholder="Enter subjects (comma-separated)"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold">Extracurricular Activity</h3>
            <div className="space-y-2">
              <Input
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                placeholder="Activity name"
                className="mb-2"
              />
              <Input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Your role"
                className="mb-2"
              />
              <Input
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Duration (e.g., 2 years)"
              />
            </div>
          </div>

          <Button type="submit" className="w-full">
            Submit Assessment
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};