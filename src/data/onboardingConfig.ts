import type {
  CareerClarity,
  DisciplineCategory,
  EducationLevel,
  LearningTimeOption,
} from '../types/studentProfile';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
}

export interface DisciplineChoice {
  category: DisciplineCategory;
  label: string;
  hint?: string;
}

export const EDUCATION_LEVEL_OPTIONS: readonly SelectOption<EducationLevel>[] = [
  { value: 'school', label: 'School', hint: 'Classes 8–10 or secondary schooling' },
  { value: 'intermediate', label: 'Intermediate / Class 12', hint: 'Senior secondary (Grades 11–12)' },
  { value: 'diploma', label: 'Diploma', hint: 'Polytechnic or technical diploma' },
  { value: 'undergraduate', label: 'Undergraduate', hint: 'Bachelor’s degree program' },
  { value: 'postgraduate', label: 'Postgraduate', hint: 'Master’s, doctoral, or advanced degree' },
  { value: 'graduated', label: 'Graduated', hint: 'Completed degree or entering workforce' },
  { value: 'other', label: 'Other', hint: 'Alternative or independent learning path' },
];

const DISCIPLINE_OPTIONS_BY_EDUCATION: Record<EducationLevel, readonly DisciplineChoice[]> = {
  school: [
    { category: 'science', label: 'Science & Mathematics' },
    { category: 'engineering', label: 'Technology & Computing' },
    { category: 'medicine', label: 'Biology & Health Sciences' },
    { category: 'commerce', label: 'Commerce & Economics' },
    { category: 'business', label: 'Business & Entrepreneurship' },
    { category: 'humanities', label: 'Humanities & Social Studies' },
    { category: 'design', label: 'Design & Visual Arts' },
    { category: 'law', label: 'Law & Civic Studies' },
    { category: 'other', label: 'Other / General Exploration' },
  ],
  intermediate: [
    { category: 'engineering', label: 'Engineering Track (PCM / Computer Science)' },
    { category: 'medicine', label: 'Medicine & Life Sciences (PCB / BiPC)' },
    { category: 'commerce', label: 'Commerce & Accountancy (MEC / CEC)' },
    { category: 'business', label: 'Business & Economics' },
    { category: 'science', label: 'Pure & Mathematical Sciences' },
    { category: 'humanities', label: 'Humanities & Liberal Arts' },
    { category: 'law', label: 'Law & Legal Studies' },
    { category: 'design', label: 'Design & Architecture' },
    { category: 'other', label: 'Other Track' },
  ],
  diploma: [
    { category: 'engineering', label: 'Engineering & Applied Technology' },
    { category: 'design', label: 'Design & Digital Media' },
    { category: 'business', label: 'Business & Operations' },
    { category: 'commerce', label: 'Commerce & Accounting' },
    { category: 'medicine', label: 'Allied Health & Medical Technology' },
    { category: 'science', label: 'Applied & Laboratory Science' },
    { category: 'humanities', label: 'Humanities & Communication' },
    { category: 'law', label: 'Law & Paralegal Studies' },
    { category: 'other', label: 'Other Diploma' },
  ],
  undergraduate: [
    { category: 'engineering', label: 'Engineering & Computer Science' },
    { category: 'medicine', label: 'Medicine & Healthcare' },
    { category: 'commerce', label: 'Commerce & Finance' },
    { category: 'business', label: 'Business & Management' },
    { category: 'law', label: 'Law & Legal Studies' },
    { category: 'science', label: 'Natural & Mathematical Sciences' },
    { category: 'humanities', label: 'Humanities & Social Sciences' },
    { category: 'design', label: 'Design & Architecture' },
    { category: 'other', label: 'Other Discipline' },
  ],
  postgraduate: [
    { category: 'engineering', label: 'Engineering & Technology Research' },
    { category: 'medicine', label: 'Medicine & Clinical Sciences' },
    { category: 'business', label: 'Business & Management (MBA / MS)' },
    { category: 'commerce', label: 'Commerce, Economics & Finance' },
    { category: 'law', label: 'Law & Public Policy' },
    { category: 'science', label: 'Advanced Sciences & Mathematics' },
    { category: 'humanities', label: 'Humanities & Social Research' },
    { category: 'design', label: 'Design & Interactive Media' },
    { category: 'other', label: 'Other Postgraduate Field' },
  ],
  graduated: [
    { category: 'engineering', label: 'Engineering & Software' },
    { category: 'medicine', label: 'Medicine & Healthcare' },
    { category: 'commerce', label: 'Commerce & Finance' },
    { category: 'business', label: 'Business & Strategy' },
    { category: 'law', label: 'Law & Compliance' },
    { category: 'science', label: 'Science & Research' },
    { category: 'humanities', label: 'Humanities & Communications' },
    { category: 'design', label: 'Design & Creative Direction' },
    { category: 'other', label: 'Other Background' },
  ],
  other: [
    { category: 'engineering', label: 'Engineering' },
    { category: 'medicine', label: 'Medicine' },
    { category: 'commerce', label: 'Commerce' },
    { category: 'law', label: 'Law' },
    { category: 'business', label: 'Business' },
    { category: 'science', label: 'Science' },
    { category: 'humanities', label: 'Humanities' },
    { category: 'design', label: 'Design' },
    { category: 'other', label: 'Other' },
  ],
};

export function getDisciplineChoices(educationLevel: EducationLevel | null): readonly DisciplineChoice[] {
  return DISCIPLINE_OPTIONS_BY_EDUCATION[educationLevel ?? 'other'];
}

const STAGES_BY_EDUCATION: Record<EducationLevel, readonly SelectOption[]> = {
  school: [
    { value: 'Class 8 or earlier', label: 'Class 8 or earlier' },
    { value: 'Class 9', label: 'Class 9' },
    { value: 'Class 10', label: 'Class 10' },
  ],
  intermediate: [
    { value: 'Class 11 / 1st Year', label: 'Class 11 / 1st Year' },
    { value: 'Class 12 / Final Year', label: 'Class 12 / Final Year' },
    { value: 'Entrance Exam / Gap Year', label: 'Entrance Exam / Gap Year' },
  ],
  diploma: [
    { value: 'Year 1', label: 'Year 1' },
    { value: 'Year 2', label: 'Year 2' },
    { value: 'Final Year', label: 'Final Year' },
    { value: 'Completed Diploma', label: 'Completed Diploma' },
  ],
  undergraduate: [
    { value: '1st Year', label: '1st Year' },
    { value: '2nd Year', label: '2nd Year' },
    { value: '3rd Year', label: '3rd Year' },
    { value: '4th / Final Year', label: '4th / Final Year' },
    { value: '5th Year (Integrated / MBBS / B.Arch)', label: '5th Year (Integrated / MBBS / B.Arch)' },
  ],
  postgraduate: [
    { value: 'Year 1', label: 'Year 1' },
    { value: 'Year 2', label: 'Year 2' },
    { value: 'Thesis / Research Phase', label: 'Thesis / Research Phase' },
  ],
  graduated: [
    { value: 'Recently graduated (< 6 months)', label: 'Recently graduated (< 6 months)' },
    { value: '1–2 years post-graduation', label: '1–2 years post-graduation' },
    { value: 'Working / Transitioning career', label: 'Working / Transitioning career' },
  ],
  other: [
    { value: 'Early exploration', label: 'Early exploration' },
    { value: 'Mid-program', label: 'Mid-program' },
    { value: 'Completing studies', label: 'Completing studies' },
    { value: 'Self-directed / Independent', label: 'Self-directed / Independent' },
  ],
};

export function getAcademicStageOptions(educationLevel: EducationLevel | null): readonly SelectOption[] {
  return STAGES_BY_EDUCATION[educationLevel ?? 'other'];
}

export const INTEREST_SUGGESTIONS: readonly string[] = [
  'Artificial Intelligence & Data',
  'Software & Product Engineering',
  'Biomedical & Clinical Science',
  'Product & Visual Design',
  'Economics & Financial Markets',
  'Public Policy & Law',
  'Entrepreneurship & Venture Building',
  'Pure Science & Discovery',
  'Psychology & Human Behavior',
  'Architecture & Physical Systems',
  'Writing, Media & Storytelling',
  'Climate & Sustainability',
  'Operations & Strategy',
  'Education & Mentorship',
];

const GENERAL_SKILLS: readonly string[] = [
  'Problem Solving & Logic',
  'Written Communication',
  'Data & Spreadsheets',
  'Research & Synthesis',
  'Public Speaking',
  'Project Coordination',
];

const DISCIPLINE_SKILLS: Record<DisciplineCategory, readonly string[]> = {
  engineering: ['Programming (Python / JS / C++)', 'Git & Developer Tools', 'System Thinking', 'CAD / Hardware Prototyping'],
  medicine: ['Clinical Observation', 'Anatomy & Physiology', 'Medical Literature Review', 'Patient Empathy & Care'],
  commerce: ['Financial Accounting', 'Valuation & Ratio Analysis', 'Excel Modeling', 'Taxation & Compliance Basics'],
  law: ['Legal Research & Reading', 'Argumentation & Writing', 'Case Analysis', 'Policy & Contract Review'],
  business: ['Market & Competitive Analysis', 'Product Strategy', 'Presentation & Pitching', 'Operations Planning'],
  science: ['Experimental Design', 'Statistical Analysis', 'Laboratory Methods', 'Scientific Writing'],
  humanities: ['Critical Essay Writing', 'Qualitative Research', 'Cultural & Historical Analysis', 'Editorial Editing'],
  design: ['UI / UX & Wireframing', 'Typography & Layout', 'Visual Storytelling', 'Prototyping Tools (Figma)'],
  other: ['Digital Literacy', 'Creative Problem Solving', 'Self-Directed Learning', 'Visual / Written Expression'],
};

export function getSkillSuggestions(category: DisciplineCategory | null): readonly string[] {
  const specialized = DISCIPLINE_SKILLS[category ?? 'other'];
  return [...specialized, ...GENERAL_SKILLS];
}

export const CAREER_CLARITY_OPTIONS: readonly SelectOption<CareerClarity>[] = [
  {
    value: 'specific_goal',
    label: 'I have a specific career goal.',
    hint: 'You know the primary role or profession you want to work toward',
  },
  {
    value: 'few_ideas',
    label: 'I have a few ideas.',
    hint: 'You are weighing two or three promising directions',
  },
  {
    value: 'explore_options',
    label: 'I want to explore my options.',
    hint: 'You want structured discovery across fitting paths',
  },
  {
    value: 'completely_undecided',
    label: "I'm completely undecided.",
    hint: 'Start from your interests, pace, and values',
  },
];

export const LEARNING_TIME_OPTIONS: readonly SelectOption<LearningTimeOption>[] = [
  {
    value: '15_30_min_day',
    label: '15–30 minutes / day',
    hint: 'Roughly 2–3 hours per week alongside heavy coursework',
  },
  {
    value: '1_hour_day',
    label: '45–60 minutes / day',
    hint: 'Roughly 5–7 hours per week for steady weekly momentum',
  },
  {
    value: '2_3_hours_day',
    label: '2–3 hours / day',
    hint: 'Roughly 14–20 hours per week for rapid skill building',
  },
  {
    value: 'weekends_only',
    label: 'Weekends only',
    hint: 'Focused 4–6 hour blocks across Saturday and Sunday',
  },
  {
    value: 'full_time',
    label: 'Full-time focus',
    hint: '25+ hours per week of dedicated transition or study time',
  },
];

export const CAREER_PRIORITY_OPTIONS: readonly string[] = [
  'High income',
  'Job stability',
  'Creativity',
  'Helping others',
  'Entrepreneurship',
  'Research and innovation',
  'Work-life balance',
  'Personal interests',
];

export function getEducationLabel(level: EducationLevel | null, custom?: string): string {
  if (!level) return 'Not specified';
  const match = EDUCATION_LEVEL_OPTIONS.find((item) => item.value === level);
  if (level === 'other' && custom?.trim()) {
    return `${match?.label ?? 'Other'} — ${custom.trim()}`;
  }
  return match?.label ?? 'Not specified';
}

export function getLearningTimeLabel(option: LearningTimeOption | null): string {
  if (!option) return 'Not specified';
  return LEARNING_TIME_OPTIONS.find((item) => item.value === option)?.label ?? 'Not specified';
}

export function getCareerClarityLabel(clarity: CareerClarity | null): string {
  if (!clarity) return 'Not specified';
  return CAREER_CLARITY_OPTIONS.find((item) => item.value === clarity)?.label ?? 'Not specified';
}
