export type ReadinessBand =
  | 'Early Foundation'
  | 'Building Momentum'
  | 'Internship Ready'
  | 'Entry-Role Competitive';

export interface ReadinessQuestion {
  id: string;
  prompt: string;
  topic: string;
  options: string[];
}

export interface ReadinessAssessmentQuiz {
  schemaVersion: 1;
  careerId: string;
  careerTitle: string;
  disciplineLabel: string;
  source: 'groq' | 'gemini' | 'sample-fallback';
  modelUsed?: string;
  generatedAt: string;
  instructions: string;
  questions: ReadinessQuestion[];
}

export interface ReadinessAnswerSubmission {
  questionId: string;
  selectedIndex: number;
}

export interface ReadinessQuestionFeedback {
  questionId: string;
  prompt: string;
  topic: string;
  selectedOption: string;
  assessment: string;
  isStrong: boolean;
}

export interface DiscoveryPlatform {
  id: string;
  name: string;
  url: string;
  focus: string;
  howToUse: string;
}

export interface ReadinessEvaluationResult {
  schemaVersion: 1;
  careerId: string;
  careerTitle: string;
  source: 'groq' | 'gemini' | 'sample-fallback';
  modelUsed?: string;
  evaluatedAt: string;
  readinessBand: ReadinessBand;
  summary: string;
  verifiedStrengths: string[];
  skillGaps: string[];
  preparationActions: string[];
  questionFeedback: ReadinessQuestionFeedback[];
  discoveryPlatforms: DiscoveryPlatform[];
}
