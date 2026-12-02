import type { StudentProfile } from '../types/studentProfile';

export interface DemoProfileEntry {
  id: 'demo-engineering' | 'demo-commerce' | 'demo-medical';
  personaTitle: string;
  tagline: string;
  profile: StudentProfile;
}

export const DEMO_PROFILES: readonly DemoProfileEntry[] = [
  {
    id: 'demo-engineering',
    personaTitle: 'Engineering student',
    tagline: '3rd-year Computer Science student exploring AI systems and product engineering.',
    profile: {
      id: 'demo-engineering',
      mode: 'demo',
      schemaVersion: 1,
      educationLevel: 'undergraduate',
      educationCustom: '',
      academicDiscipline: {
        category: 'engineering',
        label: 'Engineering & Computer Science',
        customInput: 'Computer Science & Systems Engineering',
      },
      academicStage: '3rd Year',
      interests: {
        selected: [
          'Artificial Intelligence & Data',
          'Software & Product Engineering',
          'Product & Visual Design',
          'Entrepreneurship & Venture Building',
        ],
        custom: ['Distributed Systems'],
      },
      skills: {
        isBeginner: false,
        selected: [
          'Programming (Python / JS / C++)',
          'Git & Developer Tools',
          'System Thinking',
          'Problem Solving & Logic',
        ],
        description:
          'Built full-stack TypeScript web apps, REST APIs, and introductory ML pipelines in coursework.',
      },
      careerAspirations: {
        clarity: 'specific_goal',
        targetRole: 'AI Systems & Product Engineer',
        candidateIdeas: '',
        explorationFocus: '',
      },
      learningTime: '2_3_hours_day',
      careerPriorities: {
        selected: [
          'Research and innovation',
          'High income',
          'Work-life balance',
        ],
        custom: ['Technical depth'],
      },
      completed: true,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  },
  {
    id: 'demo-commerce',
    personaTitle: 'Commerce student',
    tagline: '2nd-year Finance & Commerce student weighing corporate strategy, banking, and FinTech.',
    profile: {
      id: 'demo-commerce',
      mode: 'demo',
      schemaVersion: 1,
      educationLevel: 'undergraduate',
      educationCustom: '',
      academicDiscipline: {
        category: 'commerce',
        label: 'Commerce & Finance',
        customInput: 'B.Com (Honors) — Corporate Finance & Accounting',
      },
      academicStage: '2nd Year',
      interests: {
        selected: [
          'Economics & Financial Markets',
          'Operations & Strategy',
          'Entrepreneurship & Venture Building',
          'Public Policy & Law',
        ],
        custom: ['FinTech Infrastructure'],
      },
      skills: {
        isBeginner: false,
        selected: [
          'Financial Accounting',
          'Valuation & Ratio Analysis',
          'Excel Modeling',
          'Written Communication',
        ],
        description:
          'Completed financial statement analysis case competitions and built three-statement Excel models.',
      },
      careerAspirations: {
        clarity: 'few_ideas',
        targetRole: '',
        candidateIdeas: 'Corporate Strategy Analyst, FinTech Product Analyst, or Investment Banking',
        explorationFocus: '',
      },
      learningTime: '1_hour_day',
      careerPriorities: {
        selected: [
          'High income',
          'Job stability',
          'Personal interests',
        ],
        custom: [],
      },
      completed: true,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  },
  {
    id: 'demo-medical',
    personaTitle: 'Medical student',
    tagline: '4th-year Medical student exploring clinical research and digital diagnostics.',
    profile: {
      id: 'demo-medical',
      mode: 'demo',
      schemaVersion: 1,
      educationLevel: 'undergraduate',
      educationCustom: '',
      academicDiscipline: {
        category: 'medicine',
        label: 'Medicine & Healthcare',
        customInput: 'MBBS — Clinical Medicine',
      },
      academicStage: '4th / Final Year',
      interests: {
        selected: [
          'Biomedical & Clinical Science',
          'Pure Science & Discovery',
          'Artificial Intelligence & Data',
          'Psychology & Human Behavior',
        ],
        custom: ['Preventive & Digital Diagnostics'],
      },
      skills: {
        isBeginner: false,
        selected: [
          'Clinical Observation',
          'Anatomy & Physiology',
          'Medical Literature Review',
          'Patient Empathy & Care',
        ],
        description:
          'Completed clinical ward postings across internal medicine, pediatrics, and community health.',
      },
      careerAspirations: {
        clarity: 'explore_options',
        targetRole: '',
        candidateIdeas: '',
        explorationFocus: 'Clinical research fellowships, residency pathways, and medical AI diagnostics',
      },
      learningTime: 'weekends_only',
      careerPriorities: {
        selected: [
          'Helping others',
          'Research and innovation',
          'Job stability',
        ],
        custom: [],
      },
      completed: true,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  },
];

export function getDemoProfileById(id: string | null): DemoProfileEntry | null {
  if (!id) return null;
  return DEMO_PROFILES.find((entry) => entry.id === id) ?? null;
}
