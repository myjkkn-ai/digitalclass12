const LESSON_VIEW_PREFIX = "lesson_view:";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function makeLessonViewActivity(lessonId: string) {
  if (!UUID_PATTERN.test(lessonId)) throw new Error("A valid lesson ID is required.");
  return `${LESSON_VIEW_PREFIX}${lessonId}`;
}

export function lessonIdFromActivity(activityType: string) {
  if (!activityType.startsWith(LESSON_VIEW_PREFIX)) return null;
  const lessonId = activityType.slice(LESSON_VIEW_PREFIX.length);
  return UUID_PATTERN.test(lessonId) ? lessonId : null;
}