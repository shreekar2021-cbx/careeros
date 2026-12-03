export const CAREER_TITLE_MIN_LENGTH = 2;
export const CAREER_TITLE_MAX_LENGTH = 180;

export interface CareerRecommendation {
  id: string;
  title: string;
  disciplineFit: string;
  whyItSuitsYou: string;
  requiredSkills: string[];
  qualifications: string;
  outlookSummary: string;
}

export interface RoadmapMilestone {
  id: string;
  order: number;
  title: string;
  phaseLabel: string;
  summary: string;
  skillsToAcquire: string[];
  practicalActivities: string[];
  estimatedDuration: string;
}

export interface LearningResource {
  id: string;
  title: string;
  platform: string;
  url: string;
  isPrimaryFirstStep: boolean;
  skillsCovered: string[];
  estimatedDuration: string;
  reasonRecommended: string;
  costLabel: 'Free';
}

export interface CareerIntelligencePlan {
  schemaVersion: 1;
  source: 'gemini' | 'groq' | 'sample-fallback';
  modelUsed?: string;
  generatedAt: string;
  profileFingerprint: string;
  selectedCareerId: string;
  recommendedCareerPathSummary: string;
  immediateNextStep: string;
  recommendations: CareerRecommendation[];
  roadmap: RoadmapMilestone[];
  firstLearningResource: LearningResource;
  supportingResources: LearningResource[];
}

export type ResourceProgressStatus = 'not_started' | 'in_progress' | 'completed';

export interface CareerProgressState {
  completedMilestoneIds: string[];
  resourceStatuses: Record<string, ResourceProgressStatus>;
}
