import type { StudentProfile } from '../../src/types/studentProfile.js';
import type { GeminiCareerOutput, ReadinessRequestPayload } from '../../server/schemas.js';

export const fixtureTimestamp = '2026-05-01T00:00:00.000Z';

export const fixtureProfile: StudentProfile = {
  id: 'student-fixture',
  mode: 'personal',
  schemaVersion: 1,
  educationLevel: 'undergraduate',
  educationCustom: '',
  academicDiscipline: {
    category: 'engineering',
    label: 'Engineering & Computer Science',
    customInput: '',
  },
  academicStage: '2nd Year',
  interests: { selected: ['Data Analysis'], custom: [] },
  skills: { isBeginner: false, selected: ['Python'], description: '' },
  careerAspirations: {
    clarity: 'explore_options',
    targetRole: '',
    candidateIdeas: '',
    explorationFocus: '',
  },
  learningTime: '1_hour_day',
  careerPriorities: { selected: ['Job stability'], custom: [] },
  completed: true,
  updatedAt: fixtureTimestamp,
};

export function profileFromJsonb(profile: StudentProfile): StudentProfile {
  const { academicDiscipline, skills } = profile;
  return {
    ...profile,
    // PostgreSQL JSONB returns these keys in a different order than Zod and onboarding.
    academicDiscipline: {
      label: academicDiscipline.label,
      category: academicDiscipline.category,
      customInput: academicDiscipline.customInput,
    },
    skills: {
      selected: skills.selected,
      isBeginner: skills.isBeginner,
      description: skills.description,
    },
  };
}

const role = {
  id: 'data-analyst',
  title: 'Data Analyst',
  disciplineFit: 'Applied data analysis',
  whyItSuitsYou: 'You can extend your Python skills through real dataset exploration.',
  requiredSkills: ['Python', 'Statistics', 'Data Visualization'],
  qualifications: 'A degree or equivalent portfolio of applied projects.',
  outlookSummary: 'Explore analyst roles across industries and compare job descriptions.',
};

const resource = {
  id: 'python-course',
  title: 'CS50 Introduction to Python',
  platform: 'Harvard',
  url: 'https://cs50.harvard.edu/python/',
  isPrimaryFirstStep: true,
  skillsCovered: ['Python', 'Testing'],
  estimatedDuration: 'Two weeks',
  reasonRecommended: 'Start with structured practice in Python fundamentals.',
  costLabel: 'Free' as const,
};

export const careerModelOutput: GeminiCareerOutput = {
  selectedCareerId: role.id,
  recommendedCareerPathSummary: 'Build an analyst portfolio with small, reproducible projects.',
  immediateNextStep: 'Clean and summarize a public dataset.',
  recommendations: [
    role,
    { ...role, id: 'research-analyst', title: 'Research Analyst' },
    { ...role, id: 'analytics-engineer', title: 'Analytics Engineer' },
  ],
  roadmap: ['Foundations', 'Applied SQL', 'Data Visualization', 'Portfolio', 'Practice'].map(
    (title, index) => ({
      id: `milestone-${index + 1}`,
      title,
      order: index + 1,
      phaseLabel: 'Applied skills',
      summary: 'Practice a focused concept on a real dataset.',
      skillsToAcquire: ['Data cleaning', 'Reporting'],
      practicalActivities: ['Load a public dataset', 'Document the findings'],
      estimatedDuration: 'One week',
    }),
  ),
  firstLearningResource: resource,
  supportingResources: [
    {
      ...resource,
      id: 'postgres-tutorial',
      title: 'PostgreSQL Tutorial',
      platform: 'PostgreSQL',
      url: 'https://www.postgresql.org/docs/current/tutorial.html',
      isPrimaryFirstStep: false,
    },
  ],
};

export const persistedPlan = {
  ...careerModelOutput,
  schemaVersion: 1 as const,
  source: 'groq' as const,
  modelUsed: 'fixture-groq-model',
  generatedAt: fixtureTimestamp,
  profileFingerprint: 'fixture-fingerprint',
};

export const quizModelOutput = {
  instructions: 'Choose the best action for each scenario.',
  questions: ['Missing values', 'Data cleaning', 'Chart selection', 'Testing a hypothesis'].map(
    (topic, index) => ({
      id: `diagnostic-${index + 1}`,
      topic,
      prompt: `How would you handle a report that requires ${topic.toLowerCase()}?`,
      options: [
        'Document the assumptions and verify the source data',
        'Remove the source data from the analysis',
        'Ask a peer to create a slide from the incomplete results',
        'Publish the raw query before validating it',
      ],
    }),
  ),
};

export const evaluationModelOutput = {
  readinessBand: 'Building Momentum',
  summary: 'You show promising analytical judgment with room for more practice.',
  verifiedStrengths: ['Documenting assumptions', 'Checking source data'],
  skillGaps: ['Communicating data limits', 'Validating query accuracy'],
  preparationActions: ['Review a peer report', 'Write tests for a query', 'Compare visualizations'],
  questionFeedback: quizModelOutput.questions.map((question) => ({
    questionId: question.id,
    assessment: 'Checking the source and documenting assumptions supports reproducible work.',
    isStrong: true,
  })),
};

export const generateReadinessPayload: ReadinessRequestPayload = {
  action: 'generate',
  profile: fixtureProfile,
  career: role,
  completedMilestoneTitles: ['Foundations'],
};

export const evaluateReadinessPayload: Extract<ReadinessRequestPayload, { action: 'evaluate' }> = {
  ...generateReadinessPayload,
  action: 'evaluate',
  questions: quizModelOutput.questions,
  answers: quizModelOutput.questions.map((question) => ({
    questionId: question.id,
    selectedIndex: 0,
  })),
};

export function groqResponse(value: unknown): Response {
  return Response.json({
    choices: [{ message: { content: JSON.stringify(value) } }],
  });
}
