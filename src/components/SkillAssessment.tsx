import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Skill, AcademicRecord, ExtracurricularActivity } from "@/lib/types";

const formSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  gpa: z.string()
    .refine(val => !isNaN(parseFloat(val)) && parseFloat(val) >= 0 && parseFloat(val) <= 4, 
      "GPA must be between 0 and 4"),
  subjects: z.string().min(1, "Please enter at least one subject"),
  activity: z.string().min(1, "Activity name is required"),
  role: z.string().min(1, "Role is required"),
  duration: z.string().min(1, "Duration is required"),
});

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

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      gpa: "",
      subjects: "",
      activity: "",
      role: "",
      duration: "",
    },
  });

  const handleSubmit = (formData: z.infer<typeof formSchema>) => {
    try {
      const data = {
        skills,
        academicRecord: {
          gpa: parseFloat(formData.gpa),
          subjects: formData.subjects.split(",").map(s => s.trim()),
        },
        extracurriculars: [{
          name: formData.activity,
          role: formData.role,
          duration: formData.duration,
        }],
      };

      onSubmit(data);
      toast.success("Assessment submitted successfully!");
    } catch (error) {
      toast.error("Failed to submit assessment. Please try again.");
    }
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Skill Assessment</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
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

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter your email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-4">
              <h3 className="font-semibold">Academic Record</h3>
              <FormField
                control={form.control}
                name="gpa"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>GPA</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max="4"
                        placeholder="Enter your GPA (0-4)"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="subjects"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Strong Subjects</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter subjects (comma-separated)"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold">Extracurricular Activity</h3>
              <FormField
                control={form.control}
                name="activity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Activity Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Activity name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Your Role</FormLabel>
                    <FormControl>
                      <Input placeholder="Your role" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Duration</FormLabel>
                    <FormControl>
                      <Input placeholder="Duration (e.g., 2 years)" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <Button type="submit" className="w-full">
              Submit Assessment
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};