export function canReadPublishedLearningResource(
  materialSubjectIds: string[],
  publishedSubjectIds: string[],
  hasPublishedSubjectImage: boolean,
): boolean {
  if (hasPublishedSubjectImage) return true;
  const publishedSubjects = new Set(publishedSubjectIds);
  return materialSubjectIds.some((subjectId) => publishedSubjects.has(subjectId));
}