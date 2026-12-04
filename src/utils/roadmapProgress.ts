import type { RoadmapMilestone } from '../types/careerIntelligence';

export function summarizeRoadmapProgress(
  roadmap: RoadmapMilestone[],
  completedMilestoneIds: string[],
) {
  const completedIds = new Set(completedMilestoneIds);
  let completedCount = 0;
  let firstIncompleteId: string | undefined;

  for (const { id } of roadmap) {
    if (completedIds.has(id)) completedCount += 1;
    else firstIncompleteId ??= id;
  }

  return { completedCount, completedIds, firstIncompleteId };
}
