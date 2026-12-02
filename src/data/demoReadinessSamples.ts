import type { CareerRecommendation } from '../types/careerIntelligence';
import type {
  DiscoveryPlatform,
  ReadinessAnswerSubmission,
  ReadinessAssessmentQuiz,
  ReadinessBand,
  ReadinessEvaluationResult,
} from '../types/readiness';
import type { DisciplineCategory, StudentProfile } from '../types/studentProfile';

interface DemoQuestionSeed {
  id: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  strongIndices: number[];
  strongFeedback: string;
  gapFeedback: string;
  gapSkill: string;
  prepAction: string;
}

const DEMO_DISCOVERY_PLATFORMS: Record<string, DiscoveryPlatform[]> = {
  engineering: [
    {
      id: 'demo-plat-linkedin',
      name: 'LinkedIn Jobs & Internships',
      url: 'https://www.linkedin.com/jobs/',
      focus: 'Filtered software, data, and AI systems internship postings across engineering teams.',
      howToUse: 'Filter by "Internship" and review required technical deliverables before applying.',
    },
    {
      id: 'demo-plat-wellfound',
      name: 'Wellfound',
      url: 'https://wellfound.com/jobs',
      focus: 'Early-stage engineering, systems, and product roles open to strong student builders.',
      howToUse: 'Highlight two evaluated projects with reproducible code in your profile note.',
    },
    {
      id: 'demo-plat-internshala',
      name: 'Internshala',
      url: 'https://internshala.com/internships/',
      focus: 'Structured technical and engineering internships for university students.',
      howToUse: 'Match coursework and practical API/evaluation skills directly to role briefs.',
    },
  ],
  commerce: [
    {
      id: 'demo-plat-linkedin',
      name: 'LinkedIn Jobs & Internships',
      url: 'https://www.linkedin.com/jobs/',
      focus: 'Corporate finance, advisory, equity research, and strategy internship tracks.',
      howToUse: 'Search by "Financial Analyst Intern" or "Strategy Intern" and track seasonal cycles.',
    },
    {
      id: 'demo-plat-indeed',
      name: 'Indeed Early Career Search',
      url: 'https://www.indeed.com/',
      focus: 'Regional accounting, FP&A, and corporate operations junior opportunities.',
      howToUse: 'Cross-reference employer role descriptions directly against your modeling portfolio.',
    },
    {
      id: 'demo-plat-internshala',
      name: 'Internshala',
      url: 'https://internshala.com/internships/',
      focus: 'Commerce, financial research, audit, and business analyst student internships.',
      howToUse: 'Prepare one concise 3-statement valuation memo as a writing sample.',
    },
  ],
  medicine: [
    {
      id: 'demo-plat-nih',
      name: 'NIH Office of Intramural Training',
      url: 'https://www.training.nih.gov/research-training/pb/',
      focus: 'Clinical science, public health, and biomedical research training fellowships.',
      howToUse: 'Inspect eligibility timelines and research mentorship inquiry expectations.',
    },
    {
      id: 'demo-plat-linkedin',
      name: 'LinkedIn Jobs & Internships',
      url: 'https://www.linkedin.com/jobs/',
      focus: 'Clinical research coordinator, health informatics, and public health fellowships.',
      howToUse: 'Filter for clinical research assistant or medical data validation openings.',
    },
    {
      id: 'demo-plat-usajobs',
      name: 'USAJOBS Pathways & Internships',
      url: 'https://www.usajobs.gov/Help/working-in-government/unique-hiring-paths/students/',
      focus: 'Public health, epidemiology, and biomedical student fellowship pathways.',
      howToUse: 'Prepare academic transcripts and documented clinical or study design work early.',
    },
  ],
};

function getPlatformsByCategory(
  category: DisciplineCategory | null,
): DiscoveryPlatform[] {
  if (category === 'commerce' || category === 'business') {
    return DEMO_DISCOVERY_PLATFORMS.commerce;
  }
  if (category === 'medicine' || category === 'science') {
    return DEMO_DISCOVERY_PLATFORMS.medicine;
  }
  return DEMO_DISCOVERY_PLATFORMS.engineering;
}

const DEMO_QUESTION_BANK: Record<string, DemoQuestionSeed[]> = {
  'demo-engineering': [
    {
      id: 'eng-q1',
      topic: 'Evaluation & Reliability',
      prompt:
        'Before shipping a prompt-based workflow or AI feature to users, what establishes trustworthy quality?',
      options: [
        'Run five manual sanity tests on prompts and rely on subjective feel.',
        'Measure pass rates across a labeled test suite tracking accuracy, latency, and schema failures.',
        'Increase temperature to maximize output variety before release.',
        'Cache every prompt indefinitely without checking version drift.',
      ],
      strongIndices: [1],
      strongFeedback:
        'Sound engineering instinct: systematic evaluation benchmarks catch regressions before release.',
      gapFeedback:
        'Manual spot checks miss edge-case regressions; structured evaluation suites are essential for production engineering.',
      gapSkill: 'Systematic evaluation suites and regression testing',
      prepAction:
        'Build a 25-case JSON evaluation harness for an existing API project measuring latency and validation errors.',
    },
    {
      id: 'eng-q2',
      topic: 'API Resilience',
      prompt:
        'When an upstream external service stalls under peak traffic, how should a backend endpoint protect system availability?',
      options: [
        'Keep connections open indefinitely until the downstream service recovers.',
        'Enforce bounded timeouts, concurrency caps, and graceful fallback or retry backoff.',
        'Store full user secrets in client localStorage so the server stays stateless.',
        'Ignore HTTP error codes and return HTTP 200 with empty JSON.',
      ],
      strongIndices: [1],
      strongFeedback:
        'Correct: bounded timeouts and backpressure keep tail latency predictable under load.',
      gapFeedback:
        'Unbounded waits exhaust worker pools quickly; explicit timeouts and concurrency limits are core backend fundamentals.',
      gapSkill: 'Timeout bounds, rate limiting, and backpressure control',
      prepAction:
        'Implement AbortController timeouts and a clean rate limiter in a backend route and test with simulated upstream failure.',
    },
    {
      id: 'eng-q3',
      topic: 'Data Modeling & Integrity',
      prompt:
        'When persisting user-owned progress in PostgreSQL, what enforces access control reliably?',
      options: [
        'Trust a userId string passed inside the JSON request body from the frontend.',
        'Derive userId strictly from the verified server session and scope every SQL query with ownership filters.',
        'Store each user’s full database password in browser cookies.',
        'Perform filtering inside client React components after fetching all table rows.',
      ],
      strongIndices: [1],
      strongFeedback:
        'Strong security judgment: server-derived identity checks prevent IDOR and client tampering.',
      gapFeedback:
        'Client-supplied IDs can be forged immediately; authorization must always derive identity server-side.',
      gapSkill: 'Server-side authorization and relational scoping',
      prepAction:
        'Write integration checks confirming unauthenticated and cross-user requests fail with HTTP 401/403.',
    },
    {
      id: 'eng-q4',
      topic: 'Debugging & Observability',
      prompt:
        'Users report an intermittent slow page load in production that does not reproduce locally. What is your first diagnostic step?',
      options: [
        'Rewrite the database schema without measuring query timing.',
        'Inspect server request traces, p95 latency logs, and slow SQL plans against exact reproduction inputs.',
        'Disable browser caching across all static JavaScript bundles.',
        'Add random retry loops inside React useEffect hooks.',
      ],
      strongIndices: [1],
      strongFeedback:
        'Disciplined workflow: profiling real traces and slow queries isolates root causes without guesswork.',
      gapFeedback:
        'Guessing fixes without telemetry wastes time and can add regressions; trace real p95 timings first.',
      gapSkill: 'Production profiling and structured diagnostics',
      prepAction:
        'Instrument a sample service with timing logs and practice diagnosing an intentional N+1 query bottleneck.',
    },
  ],
  'demo-commerce': [
    {
      id: 'com-q1',
      topic: 'Financial Statement Linkage',
      prompt:
        'If a company’s accounts receivable increases sharply without cash collection, how do the three statements connect?',
      options: [
        'Revenue rises on the income statement while operating cash flow is reduced by the working-capital outflow.',
        'Revenue stays zero until cash lands, leaving the balance sheet unchanged.',
        'Operating cash flow increases by the exact amount of uncollected receivables.',
        'Depreciation expense must immediately rise to offset the receivable.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Clear grasp of accrual vs cash accounting across the income statement, balance sheet, and cash flow.',
      gapFeedback:
        'Distinguishing accrued revenue from actual cash inflow is fundamental to analyst modeling and working-capital checks.',
      gapSkill: 'Three-statement working capital reconciliation',
      prepAction:
        'Model a 3-year linked statement schedule for one listed company highlighting net working capital changes.',
    },
    {
      id: 'com-q2',
      topic: 'Valuation Discipline',
      prompt:
        'Why do strategy and equity analysts cross-check a Discounted Cash Flow (DCF) model against trading multiples?',
      options: [
        'Because DCF terminal growth and WACC assumptions are highly sensitive, so comparables anchor market reality.',
        'Because trading multiples guarantee higher company valuations than DCF.',
        'Because DCF models ignore free cash flows.',
        'Because multiples eliminate the need to inspect company debt.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Sound analytical judgment: triangulating intrinsic assumptions with market multiples exposes unrealistic sensitivity ranges.',
      gapFeedback:
        'Relying on one unanchored valuation method creates blind spots; sensitivity checks plus comparable context keep assumptions grounded.',
      gapSkill: 'Sensitivity tables and comparable benchmarking',
      prepAction:
        'Build a compact valuation tear-sheet comparing WACC sensitivity against 4 peer EV/EBITDA multiples.',
    },
    {
      id: 'com-q3',
      topic: 'Unit Economics & Strategy',
      prompt:
        'A firm grows top-line revenue 45% year-over-year while customer acquisition cost rises faster than gross margin contribution. What merits urgent analysis?',
      options: [
        'Contribution margin payback period, cohort retention, and marginal return on marketing spend.',
        'Only headline revenue growth percentage.',
        'Increasing fixed office expenses to signal expansion.',
        'Excluding customer acquisition costs from management reporting permanently.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Strong strategic instinct: revenue quality depends on unit payback and retained gross margin.',
      gapFeedback:
        'Top-line growth without cohort payback can destroy value as volume scales; always inspect unit contribution.',
      gapSkill: 'Cohort retention and unit economics analysis',
      prepAction:
        'Write a 1-page commercial case memo dissecting CAC payback and contribution margin drivers for a public consumer business.',
    },
    {
      id: 'com-q4',
      topic: 'Spreadsheet Auditability',
      prompt:
        'Before sending an internship financial workbook to a manager, what check prevents silent model errors?',
      options: [
        'Hardcode calculated totals over formulas so numbers cannot change.',
        'Verify balance sheet checks sum to zero across periods, separate inputs from formulas, and trace hardcodes.',
        'Hide intermediate driver tabs completely.',
        'Remove scenario toggles before review.',
      ],
      strongIndices: [1],
      strongFeedback:
        'Professional modeling discipline: explicit balance checks and clean input/formula separation build immediate trust.',
      gapFeedback:
        'Hardcoded totals and missing balance assertions lead to silent analyst errors under review.',
      gapSkill: 'Model auditing and structured workbook hygiene',
      prepAction:
        'Audit an existing practice spreadsheet to add color-coded assumptions and an automated balance-check row.',
    },
  ],
  'demo-medical': [
    {
      id: 'med-q1',
      topic: 'Diagnostic Validation',
      prompt:
        'A new screening tool reports 96% sensitivity but only 68% specificity in a low-prevalence primary care clinic. What is the key clinical risk?',
      options: [
        'A large proportion of positive screening results will be false positives requiring careful confirmatory testing.',
        'Almost all diseased patients will be missed by the test.',
        'Sensitivity guarantees low false-positive rates regardless of prevalence.',
        'Specificity only matters for laboratory calibration, not patient flow.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Sharp epidemiological reasoning: predictive value shifts dramatically when low specificity meets low disease prevalence.',
      gapFeedback:
        'Distinguishing sensitivity from positive predictive value is critical before adopting any clinical screening workflow.',
      gapSkill: 'Diagnostic accuracy interpretation (PPV, NPV, specificity)',
      prepAction:
        'Work through a 2x2 contingency table computing PPV at 1% vs 20% prevalence to solidify diagnostic intuition.',
    },
    {
      id: 'med-q2',
      topic: 'Clinical Study Design',
      prompt:
        'When reviewing a retrospective observational study claiming a new intervention improves outcomes, what bias must be examined first?',
      options: [
        'Confounding by indication, selection bias, and missing adjustment for baseline severity.',
        'Whether the article title sounds statistically significant.',
        'Replacing p-values with sample size totals alone.',
        'Assuming retrospective associations prove causal treatment effects directly.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Rigorous evidence appraisal: baseline confounding explains many apparent retrospective treatment benefits.',
      gapFeedback:
        'Critical appraisal requires testing for confounding and selection bias before treating observational data as causal.',
      gapSkill: 'Bias & confounding appraisal in clinical literature',
      prepAction:
        'Appraise two recent clinical papers using CONSORT or STROBE checklists noting potential confounders.',
    },
    {
      id: 'med-q3',
      topic: 'Patient Communication & Ethics',
      prompt:
        'When discussing an uncertain prognosis or clinical study option with a patient, what best upholds informed care?',
      options: [
        'Use structured plain language summarizing known benefits, risks, uncertainties, and alternatives while inviting questions.',
        'Present exploratory interventions as guaranteed cures to reduce anxiety.',
        'Rely strictly on technical abbreviations from the chart.',
        'Skip alternatives when time is short.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Exemplary clinical judgment: transparent plain-language framing respects patient autonomy and safety.',
      gapFeedback:
        'Translating statistical uncertainty into accessible patient language is essential across clinical and research roles.',
      gapSkill: 'Structured shared decision-making and consent communication',
      prepAction:
        'Practice drafting a 150-word plain-language patient summary for one clinical guideline you reviewed this week.',
    },
    {
      id: 'med-q4',
      topic: 'Health Data Governance',
      prompt:
        'Before analyzing de-identified hospital audit records for a clinical quality project, what protocol step is mandatory?',
      options: [
        'Confirm ethics/IRB exemption or approval and verify removal of indirect patient identifiers before export.',
        'Upload raw clinical notes directly onto unapproved external web tools.',
        'Store patient MRNs alongside notes in a personal cloud drive.',
        'Publish subgroup tables with single-patient counts without aggregation.',
      ],
      strongIndices: [0],
      strongFeedback:
        'Strong governance rigor: privacy safeguards and ethics clearance protect patients and research integrity.',
      gapFeedback:
        'Indirect re-identification and unapproved external uploads create severe clinical ethics risks.',
      gapSkill: 'Clinical data ethics and IRB/HIPAA governance',
      prepAction:
        'Review institutional de-identification rules (Safe Harbor / GDPR health standards) for clinical research datasets.',
    },
  ],
};

function getSeedQuestions(profile: StudentProfile): DemoQuestionSeed[] {
  if (DEMO_QUESTION_BANK[profile.id]) {
    return DEMO_QUESTION_BANK[profile.id];
  }
  if (profile.academicDiscipline.category === 'commerce' || profile.academicDiscipline.category === 'business') {
    return DEMO_QUESTION_BANK['demo-commerce'];
  }
  if (profile.academicDiscipline.category === 'medicine') {
    return DEMO_QUESTION_BANK['demo-medical'];
  }
  return DEMO_QUESTION_BANK['demo-engineering'];
}

export function generateDemoReadinessQuiz(
  profile: StudentProfile,
  career: CareerRecommendation,
): ReadinessAssessmentQuiz {
  const seeds = getSeedQuestions(profile);
  return {
    schemaVersion: 1,
    careerId: career.id,
    careerTitle: career.title,
    disciplineLabel: profile.academicDiscipline.label || 'General',
    source: 'sample-fallback',
    modelUsed: 'Offline Demo Evaluator',
    generatedAt: new Date().toISOString(),
    instructions: `Sample readiness diagnostic for ${career.title}. Choose the response reflecting sound practical judgment in this field.`,
    questions: seeds.map((q) => ({
      id: q.id,
      topic: q.topic,
      prompt: q.prompt,
      options: [...q.options],
    })),
  };
}

export function evaluateDemoReadiness(
  profile: StudentProfile,
  career: CareerRecommendation,
  answers: ReadinessAnswerSubmission[],
): ReadinessEvaluationResult {
  const seeds = getSeedQuestions(profile);
  const answerMap = new Map(answers.map((a) => [a.questionId, a.selectedIndex]));

  let strongCount = 0;
  const verifiedStrengths: string[] = [];
  const skillGaps: string[] = [];
  const preparationActions: string[] = [];

  const questionFeedback = seeds.map((seed) => {
    const selectedIdx = answerMap.get(seed.id);
    const isStrong = selectedIdx !== undefined && seed.strongIndices.includes(selectedIdx);
    if (isStrong) {
      strongCount += 1;
      verifiedStrengths.push(`${seed.topic}: ${seed.strongFeedback}`);
    } else {
      skillGaps.push(seed.gapSkill);
      preparationActions.push(seed.prepAction);
    }

    return {
      questionId: seed.id,
      prompt: seed.prompt,
      topic: seed.topic,
      selectedOption: selectedIdx === undefined ? 'No answer' : seed.options[selectedIdx] ?? 'No answer',
      assessment: isStrong ? seed.strongFeedback : seed.gapFeedback,
      isStrong,
    };
  });

  if (skillGaps.length === 0) {
    skillGaps.push(
      'Deepening timed portfolio case studies and role-specific interview articulation.',
    );
    preparationActions.push(
      `Document two realistic work samples tailored to ${career.title} showing measurable craft and clear reasoning.`,
    );
  }
  while (preparationActions.length < 3) {
    preparationActions.push(
      `Review ${career.requiredSkills[preparationActions.length % career.requiredSkills.length] ?? 'core domain fundamentals'} in your Career Roadmap and complete the associated practical task.`,
    );
  }

  let readinessBand: ReadinessBand = 'Early Foundation';
  if (strongCount === seeds.length) {
    readinessBand = 'Entry-Role Competitive';
  } else if (strongCount >= seeds.length - 1) {
    readinessBand = 'Internship Ready';
  } else if (strongCount >= 2) {
    readinessBand = 'Building Momentum';
  }

  return {
    schemaVersion: 1,
    careerId: career.id,
    careerTitle: career.title,
    source: 'sample-fallback',
    modelUsed: 'Offline Demo Evaluator',
    evaluatedAt: new Date().toISOString(),
    readinessBand,
    summary: `Sample offline evaluation for ${career.title}: demonstrated sound judgment on ${strongCount} of ${seeds.length} core workflow scenarios, indicating ${readinessBand.toLowerCase()} standing.`,
    verifiedStrengths,
    skillGaps,
    preparationActions,
    questionFeedback,
    discoveryPlatforms: getPlatformsByCategory(profile.academicDiscipline.category),
  };
}
