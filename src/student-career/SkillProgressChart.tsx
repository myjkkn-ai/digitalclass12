import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Tables } from "@/integrations/supabase/types";

type ProgressRow = Tables<"student_skill_progress">;
type StudentSkill = Tables<"student_skills">;

const lineColors = ["hsl(var(--primary))", "hsl(var(--accent-foreground))", "hsl(var(--destructive))", "hsl(var(--ring))", "hsl(var(--muted-foreground))"];

export function SkillProgressChart({ history, skills }: { history: ProgressRow[]; skills: StudentSkill[] }) {
  const skillsWithHistory = skills.filter((skill) => history.some((row) => row.skill_id === skill.id)).slice(0, 5);
  const rows = [...history]
    .filter((row) => skillsWithHistory.some((skill) => skill.id === row.skill_id))
    .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
    .map((row) => ({
      moment: new Date(row.recorded_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      [row.skill_id]: row.current_percentage,
    }));

  return (
    <section aria-labelledby="skill-progress-title" className="rounded-xl border bg-card p-4 sm:p-6">
      <div className="mb-4"><h2 id="skill-progress-title" className="text-lg font-semibold">Skill progress over time</h2><p className="mt-1 text-sm text-muted-foreground">Recorded changes to your self-assessed ratings; these are not verified test results.</p></div>
      {!rows.length ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Your first saved skill rating will start the progress history.</p> : (
        <div className="h-72 w-full" aria-label="Chart of recorded self-assessed skill scores">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="moment" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <YAxis domain={[0, 100]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <Tooltip />
              <Legend />
              {skillsWithHistory.map((skill, index) => <Line key={skill.id} type="monotone" dataKey={skill.id} name={skill.skill_name} stroke={lineColors[index % lineColors.length]} strokeWidth={2} connectNulls dot={{ r: 3 }} />)}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}