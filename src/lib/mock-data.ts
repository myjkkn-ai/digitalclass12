import { CareerPath, Course } from './types';

export const careerPaths: CareerPath[] = [
  {
    title: "Software Engineer",
    description: "Design and develop software applications and systems.",
    requiredSkills: ["Programming", "Problem Solving", "Analytical Thinking"],
    averageSalary: "$95,000",
    growthPotential: "High",
    matchScore: 0,
  },
  {
    title: "Data Scientist",
    description: "Analyze complex data sets to help guide business decisions.",
    requiredSkills: ["Mathematics", "Statistics", "Programming"],
    averageSalary: "$100,000",
    growthPotential: "High",
    matchScore: 0,
  },
  {
    title: "UX Designer",
    description: "Create user-friendly interfaces and experiences for digital products.",
    requiredSkills: ["Creativity", "User Empathy", "Design"],
    averageSalary: "$85,000",
    growthPotential: "Medium",
    matchScore: 0,
  },
];

export const courses: Course[] = [
  {
    id: "1",
    title: "Introduction to Programming",
    description: "Learn the basics of programming with Python",
    duration: "8 weeks",
    targetSkills: ["Programming"],
    difficulty: "Beginner",
  },
  {
    id: "2",
    title: "Advanced Problem Solving",
    description: "Master algorithmic thinking and problem-solving techniques",
    duration: "6 weeks",
    targetSkills: ["Problem Solving", "Analytical Thinking"],
    difficulty: "Intermediate",
  },
  {
    id: "3",
    title: "Professional Communication",
    description: "Develop effective communication skills for the workplace",
    duration: "4 weeks",
    targetSkills: ["Communication"],
    difficulty: "Beginner",
  },
];