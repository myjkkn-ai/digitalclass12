import { canReadLearningResource, canReadPublishedLearningResource } from "./resource-access.ts";

Deno.test("published lessons require a published parent course", () => {
  if (canReadPublishedLearningResource(["course-a"], [], false)) {
    throw new Error("A lesson under an unpublished course was allowed.");
  }
  if (!canReadPublishedLearningResource(["course-a"], ["course-a"], false)) {
    throw new Error("A lesson under a published course was denied.");
  }
});

Deno.test("published course images are readable without opening unpublished files", () => {
  if (!canReadPublishedLearningResource([], [], true)) {
    throw new Error("A published course image was denied.");
  }
  if (canReadPublishedLearningResource([], [], false)) {
    throw new Error("An unlisted file was allowed.");
  }
});

Deno.test("a published lesson cannot use another course's published state", () => {
  if (canReadPublishedLearningResource(["course-a"], ["course-b"], false)) {
    throw new Error("A lesson was allowed using a different course's publication state.");
  }
});

Deno.test("administrators can open private resources while students cannot", () => {
  if (!canReadLearningResource(true, [], [], false)) {
    throw new Error("An administrator could not open a private learning resource.");
  }
  if (canReadLearningResource(false, [], [], false)) {
    throw new Error("A student could open an unlisted learning resource.");
  }
});