import type {
  CareerIntelligencePlan,
  CareerRecommendation,
  LearningResource,
  RoadmapMilestone,
} from '../types/careerIntelligence';

interface DemoPlanPreset {
  recommendations: CareerRecommendation[];
  byCareerId: Record<
    string,
    {
      recommendedCareerPathSummary: string;
      immediateNextStep: string;
      roadmap: RoadmapMilestone[];
      firstLearningResource: LearningResource;
      supportingResources: LearningResource[];
    }
  >;
}

const DEMO_SAMPLE_PLANS: Record<string, DemoPlanPreset> = {
  'demo-engineering': {
    recommendations: [
      {
        id: 'ai-systems-engineer',
        title: 'AI Systems Engineer',
        disciplineFit: 'Engineering & Computer Science',
        whyItSuitsYou:
          'Aligns directly with your stated goal, 3rd-year CS foundation, Python/TypeScript experience, and interest in distributed systems and AI.',
        requiredSkills: [
          'Python & TypeScript',
          'Distributed Systems Fundamentals',
          'LLM / Inference Architecture',
          'API & Latency Optimization',
          'Evaluation & Reliability Testing',
        ],
        qualifications:
          'B.Tech / B.E. in Computer Science with applied systems and inference engineering projects.',
        outlookSummary:
          'Focuses on building reliable data pipelines, serving infrastructure, and evaluated AI workflows in production teams.',
      },
      {
        id: 'distributed-backend-engineer',
        title: 'Distributed Backend Engineer',
        disciplineFit: 'Software Systems & Infrastructure',
        whyItSuitsYou:
          'Builds directly on your REST API coursework, system thinking, and strong desire for technical depth and work-life balance.',
        requiredSkills: [
          'Concurrency & Networking',
          'Relational & Distributed Storage',
          'Observability & Tracing',
          'Fault Tolerance & Caching',
        ],
        qualifications:
          'Computer Science undergraduate degree supported by reproducible backend architecture projects.',
        outlookSummary:
          'Centers on high-throughput services, storage reliability, and clean service boundaries across modern software platforms.',
      },
      {
        id: 'design-systems-product-engineer',
        title: 'Product & Design Systems Engineer',
        disciplineFit: 'Full-Stack Engineering & Design',
        whyItSuitsYou:
          'Connects your TypeScript web-app experience with your interest in product design and venture building.',
        requiredSkills: [
          'TypeScript & React Architecture',
          'Design Token Systems',
          'Web Accessibility (WCAG)',
          'End-to-End API Integration',
        ],
        qualifications:
          'Computer Science background paired with interactive frontend systems and thoughtful UX craft.',
        outlookSummary:
          'Bridges visual precision and frontend performance in product-led technology organizations.',
      },
    ],
    byCareerId: {
      'ai-systems-engineer': {
        recommendedCareerPathSummary:
          'Consolidate systems fundamentals first, then build evaluated model-serving APIs and distributed inference pipelines at your 2–3 hours/day pace.',
        immediateNextStep:
          'Begin the Hugging Face LLM Course Chapter 1–3 to ground transformer inference and evaluation concepts alongside your existing Python skills.',
        roadmap: [
          {
            id: 'eng-ai-m1',
            order: 1,
            title: 'Transformer & Inference Foundations',
            phaseLabel: 'Foundation',
            summary:
              'Understand tokenization, attention mechanics, context limits, and inference latency trade-offs.',
            skillsToAcquire: ['LLM Architecture', 'Prompt & Schema Design', 'Token Budgeting'],
            practicalActivities: [
              'Complete the core LLM lifecycle modules and inspect model latency vs. output determinism.',
              'Build a typed JSON extraction CLI script using structured schemas.',
            ],
            estimatedDuration: '2 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ai-m2',
            order: 2,
            title: 'Async Backend & Streaming APIs',
            phaseLabel: 'Core Systems',
            summary:
              'Design resilient streaming HTTP endpoints with validation, timeouts, and rate limiting.',
            skillsToAcquire: ['Streaming Responses', 'Request Validation', 'Error Containment'],
            practicalActivities: [
              'Implement a rate-limited backend proxy with strict input/output schema checking.',
              'Benchmark tail latency under concurrent test requests.',
            ],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ai-m3',
            order: 3,
            title: 'Retrieval & Evaluation Harnesses',
            phaseLabel: 'Applied AI',
            summary:
              'Measure model accuracy objectively rather than relying on manual spot-checks.',
            skillsToAcquire: ['Embedding Retrieval', 'Automated Eval Suites', 'Latency Profiling'],
            practicalActivities: [
              'Create a 30-case golden evaluation dataset covering edge cases and hallucination traps.',
              'Compare grounded retrieval output against ungrounded baselines.',
            ],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ai-m4',
            order: 4,
            title: 'Distributed Queue & Caching Layer',
            phaseLabel: 'Scale & Reliability',
            summary:
              'Offload long-running inference jobs and cache deterministic responses safely.',
            skillsToAcquire: ['Worker Queues', 'Cache Invalidation', 'Structured Logging'],
            practicalActivities: [
              'Add asynchronous job retries and deterministic cache keys to your AI service.',
            ],
            estimatedDuration: '2–3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ai-m5',
            order: 5,
            title: 'End-to-End Flagship Systems Project',
            phaseLabel: 'Portfolio Proof',
            summary:
              'Ship and document one production-ready AI systems project with measurable benchmarks.',
            skillsToAcquire: ['System Documentation', 'Container Deployment', 'Reliability Metrics'],
            practicalActivities: [
              'Publish an architecture write-up detailing latency, eval scores, and failure recovery.',
            ],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
        ],
        firstLearningResource: {
          id: 'res-hf-llm',
          title: 'Hugging Face LLM Course',
          platform: 'Hugging Face Learn',
          url: 'https://huggingface.co/learn/llm-course/chapter1/1',
          isPrimaryFirstStep: true,
          skillsCovered: ['Transformer Architecture', 'Inference Pipelines', 'Model Evaluation'],
          estimatedDuration: '12–15 hours self-paced',
          reasonRecommended:
            'Completely free, practical for students who already write Python, and bridges directly into production AI engineering.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-mit-missing',
            title: 'The Missing Semester of Your CS Education',
            platform: 'MIT',
            url: 'https://missing.csail.mit.edu/',
            isPrimaryFirstStep: false,
            skillsCovered: ['Shell Tooling', 'Git Workflows', 'Debugging & Profiling'],
            estimatedDuration: '10 hours self-paced',
            reasonRecommended:
              'Sharpens systems fluency and developer productivity habits essential for backend and AI infrastructure work.',
            costLabel: 'Free',
          },
          {
            id: 'res-fullstack-open',
            title: 'Full Stack Open — TypeScript & GraphQL/REST Systems',
            platform: 'University of Helsinki',
            url: 'https://fullstackopen.com/en/',
            isPrimaryFirstStep: false,
            skillsCovered: ['TypeScript Services', 'Testing', 'Containerization'],
            estimatedDuration: 'Flexible modular pace',
            reasonRecommended:
              'Reinforces production TypeScript service architecture without cost or subscription gates.',
            costLabel: 'Free',
          },
        ],
      },
      'distributed-backend-engineer': {
        recommendedCareerPathSummary:
          'Deepen core operating systems, database internals, and concurrent networking while shipping fault-tolerant services.',
        immediateNextStep:
          'Study MIT OpenCourseWare Distributed Systems lecture notes and implement a single-node Raft log prototype.',
        roadmap: [
          {
            id: 'eng-dist-m1',
            order: 1,
            title: 'Concurrency & Network Protocols',
            phaseLabel: 'Foundation',
            summary: 'Master TCP/HTTP internals, timeouts, backpressure, and thread/event models.',
            skillsToAcquire: ['HTTP/2 & TCP', 'Connection Pooling', 'Concurrency Safety'],
            practicalActivities: [
              'Write a concurrent HTTP worker pool with graceful shutdown.',
            ],
            estimatedDuration: '2–3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-dist-m2',
            order: 2,
            title: 'Database Indexing & Transactions',
            phaseLabel: 'Core Systems',
            summary: 'Understand B-Trees, isolation levels, locks, and query plans.',
            skillsToAcquire: ['SQL Query Optimization', 'ACID Isolation', 'Schema Migrations'],
            practicalActivities: [
              'Profile slow queries with EXPLAIN ANALYZE and eliminate N+1 bottlenecks.',
            ],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-dist-m3',
            order: 3,
            title: 'Consensus, Replication & Caching',
            phaseLabel: 'Distributed Core',
            summary: 'Explore leader election, idempotency keys, and read/write consistency.',
            skillsToAcquire: ['Idempotency', 'Replication Trade-offs', 'Cache Consistency'],
            practicalActivities: [
              'Build an idempotent payment-style ledger endpoint under simulated retries.',
            ],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-dist-m4',
            order: 4,
            title: 'Observability & Load Testing',
            phaseLabel: 'Reliability',
            summary: 'Instrument metrics, traces, and synthetic load scenarios.',
            skillsToAcquire: ['OpenTelemetry Tracing', 'Load Testing', 'SLO Thinking'],
            practicalActivities: [
              'Measure p95 and p99 latency under spike traffic and fix resource leaks.',
            ],
            estimatedDuration: '2 weeks (at 2–3 hrs/day)',
          },
        ],
        firstLearningResource: {
          id: 'res-mit-dist',
          title: 'MIT 6.824 Distributed Systems Lecture Notes & Schedule',
          platform: 'MIT PDOS',
          url: 'https://pdos.csail.mit.edu/6.824/',
          isPrimaryFirstStep: true,
          skillsCovered: ['Fault Tolerance', 'Replication', 'Consistency Models'],
          estimatedDuration: 'Self-paced modular study',
          reasonRecommended:
            'Authoritative free university curriculum matching your explicit interest in distributed systems.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-postgres-docs',
            title: 'PostgreSQL Official Tutorial & Concurrency Control Docs',
            platform: 'PostgreSQL Global Development Group',
            url: 'https://www.postgresql.org/docs/current/tutorial.html',
            isPrimaryFirstStep: false,
            skillsCovered: ['Relational Modeling', 'MVCC', 'Indexing'],
            estimatedDuration: '8–12 hours',
            reasonRecommended:
              'Direct primary-source mastery of relational storage internals at zero cost.',
            costLabel: 'Free',
          },
          {
            id: 'res-missing-cs',
            title: 'The Missing Semester of Your CS Education',
            platform: 'MIT',
            url: 'https://missing.csail.mit.edu/',
            isPrimaryFirstStep: false,
            skillsCovered: ['Linux Tooling', 'Command-Line Profiling', 'Git'],
            estimatedDuration: '10 hours',
            reasonRecommended: 'Builds essential systems debugging ergonomics.',
            costLabel: 'Free',
          },
        ],
      },
      'design-systems-product-engineer': {
        recommendedCareerPathSummary:
          'Combine TypeScript state modeling with accessibility, motion physics, and disciplined visual design systems.',
        immediateNextStep:
          'Review MDN Web Accessibility and start building a keyboard-first component library with strict design tokens.',
        roadmap: [
          {
            id: 'eng-ui-m1',
            order: 1,
            title: 'Semantic HTML & Keyboard Mechanics',
            phaseLabel: 'Foundation',
            summary: 'Ensure every interactive pattern works seamlessly with screen readers and keyboards.',
            skillsToAcquire: ['ARIA Patterns', 'Focus Management', 'Semantic DOM'],
            practicalActivities: ['Audit and fix focus trapping and roving tabindex in a sample dialog.'],
            estimatedDuration: '2 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ui-m2',
            order: 2,
            title: 'Design Tokens & Layout Architecture',
            phaseLabel: 'Visual Systems',
            summary: 'Codify typographic scales, spacing rhythm, and surface contrast systematically.',
            skillsToAcquire: ['CSS Custom Properties', 'Fluid Typography', 'Responsive Grids'],
            practicalActivities: ['Create a disciplined token sheet without decorative bloat.'],
            estimatedDuration: '2 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ui-m3',
            order: 3,
            title: 'Client Performance & State Flow',
            phaseLabel: 'Engineering',
            summary: 'Minimize unnecessary renders, layout shifts, and bundle overhead.',
            skillsToAcquire: ['Core Web Vitals', 'React State Architecture', 'Bundle Splitting'],
            practicalActivities: ['Profile and eliminate a render waterfall using browser DevTools.'],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
          {
            id: 'eng-ui-m4',
            order: 4,
            title: 'End-to-End Product Case Study',
            phaseLabel: 'Portfolio Proof',
            summary: 'Deliver a polished product workflow combining clean UI with reliable backend APIs.',
            skillsToAcquire: ['Product Scoping', 'E2E Verification', 'UX Writing'],
            practicalActivities: ['Ship a focused interactive tool and document UX trade-offs.'],
            estimatedDuration: '3 weeks (at 2–3 hrs/day)',
          },
        ],
        firstLearningResource: {
          id: 'res-mdn-a11y',
          title: 'Accessibility — MDN Web Docs',
          platform: 'MDN Web Docs',
          url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility',
          isPrimaryFirstStep: true,
          skillsCovered: ['WCAG Semantics', 'Keyboard Interaction', 'CSS & ARIA'],
          estimatedDuration: '8–10 hours self-paced',
          reasonRecommended:
            'Authoritative free reference that distinguishes disciplined product engineers from template builders.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-webdev-learn',
            title: 'Learn CSS & Performance Guides',
            platform: 'web.dev',
            url: 'https://web.dev/learn/css',
            isPrimaryFirstStep: false,
            skillsCovered: ['Modern Layout', 'Typography', 'Rendering Performance'],
            estimatedDuration: '10 hours',
            reasonRecommended: 'Concise visual engineering fundamentals.',
            costLabel: 'Free',
          },
          {
            id: 'res-ts-handbook',
            title: 'The TypeScript Handbook',
            platform: 'TypeScript Docs',
            url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
            isPrimaryFirstStep: false,
            skillsCovered: ['Type Modeling', 'Strict Generics', 'Safe Refactoring'],
            estimatedDuration: '6–8 hours',
            reasonRecommended: 'Cements type safety across frontend state and API contracts.',
            costLabel: 'Free',
          },
        ],
      },
    },
  },

  'demo-commerce': {
    recommendations: [
      {
        id: 'corporate-strategy-analyst',
        title: 'Corporate Strategy & FP&A Analyst',
        disciplineFit: 'Commerce, Finance & Strategy',
        whyItSuitsYou:
          'Directly matches your 2nd-year B.Com Honors foundation, 3-statement Excel modeling skills, and preference for structured strategic problem solving.',
        requiredSkills: [
          'Three-Statement Financial Modeling',
          'Unit Economics & KPI Analysis',
          'Competitive Market Sizing',
          'Executive Memo Writing',
        ],
        qualifications:
          'B.Com (Honors) degree reinforced with financial modeling case studies and commercial awareness.',
        outlookSummary:
          'Works directly with leadership teams to evaluate growth bets, capital allocation, and margin drivers.',
      },
      {
        id: 'fintech-product-analyst',
        title: 'FinTech Product & Risk Analyst',
        disciplineFit: 'Finance & Financial Technology',
        whyItSuitsYou:
          'Bridges your corporate finance strengths with your curiosity about FinTech infrastructure, policy, and entrepreneurship.',
        requiredSkills: [
          'Payment & Ledger Flows',
          'Regulatory & Compliance Awareness',
          'SQL & Cohort Analysis',
          'Product Metrics Framing',
        ],
        qualifications:
          'Commerce & Finance degree paired with basic data querying and payments ecosystem fluency.',
        outlookSummary:
          'Examines transaction economics, credit/fraud risk levers, and user adoption across digital financial products.',
      },
      {
        id: 'equity-investment-analyst',
        title: 'Investment & Valuation Research Analyst',
        disciplineFit: 'Capital Markets & Valuation',
        whyItSuitsYou:
          'Builds directly on your valuation ratio analysis, accounting foundation, and strong interest in economics and financial markets.',
        requiredSkills: [
          'DCF & Comparable Valuation',
          'Annual Report Reading',
          'Macro & Sector Research',
          'Investment Thesis Memoing',
        ],
        qualifications:
          'Strong accounting/finance academic track plus a portfolio of independent company valuation memos.',
        outlookSummary:
          'Focuses on rigorous financial statement dissection and long-term business quality assessment.',
      },
    ],
    byCareerId: {
      'corporate-strategy-analyst': {
        recommendedCareerPathSummary:
          'Strengthen analytical rigor from financial statements into business drivers, market sizing, and decision-ready executive memos at 45–60 minutes/day.',
        immediateNextStep:
          'Start Yale’s Financial Markets open course lectures alongside reading one public company 10-K/annual report per week.',
        roadmap: [
          {
            id: 'com-strat-m1',
            order: 1,
            title: 'Financial Drivers & Unit Economics',
            phaseLabel: 'Foundation',
            summary:
              'Connect accounting statements directly to operational levers like CAC, retention, working capital, and ROIC.',
            skillsToAcquire: ['Working Capital Analysis', 'Unit Economics', 'Margin Bridges'],
            practicalActivities: [
              'Deconstruct a real listed retail or SaaS company’s gross-to-operating margin drivers.',
            ],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-strat-m2',
            order: 2,
            title: 'Scenario Modeling in Spreadsheets',
            phaseLabel: 'Core Craft',
            summary:
              'Build clean sensitivity tables linking revenue assumptions to cash flow outcomes.',
            skillsToAcquire: ['Sensitivity Modeling', 'Cash Conversion Analysis', 'Model Auditing'],
            practicalActivities: [
              'Add bear, base, and bull operating scenarios to an existing 3-statement workbook.',
            ],
            estimatedDuration: '3–4 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-strat-m3',
            order: 3,
            title: 'Competitive Strategy & Market Sizing',
            phaseLabel: 'Strategic Framing',
            summary:
              'Structure messy commercial questions cleanly from bottom-up market data.',
            skillsToAcquire: ['Bottom-Up Market Sizing', 'Pricing Strategy', 'Industry Structure'],
            practicalActivities: [
              'Write a 2-page strategic brief evaluating an industry expansion decision.',
            ],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-strat-m4',
            order: 4,
            title: 'SQL & Structured Data Fluency',
            phaseLabel: 'Analytical Edge',
            summary:
              'Move beyond static spreadsheets by querying transactional datasets directly.',
            skillsToAcquire: ['SQL Aggregations', 'Cohort Retention Basics', 'Data Storytelling'],
            practicalActivities: [
              'Complete introductory relational SQL exercises and summarize cohort trends.',
            ],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-strat-m5',
            order: 5,
            title: 'Capstone Strategy Case Portfolio',
            phaseLabel: 'Internship Readiness',
            summary:
              'Assemble 2 concise, evidence-backed strategy & financial memos ready to share in interviews.',
            skillsToAcquire: ['Executive Memo Writing', 'Case Presentation', 'Commercial Judgment'],
            practicalActivities: [
              'Publish a polished teardown comparing two competing listed businesses.',
            ],
            estimatedDuration: '2–3 weeks (at 45–60 min/day)',
          },
        ],
        firstLearningResource: {
          id: 'res-yale-fin',
          title: 'Financial Markets (Open Yale Courses — Robert Shiller)',
          platform: 'Open Yale Courses',
          url: 'https://oyc.yale.edu/economics/econ-252',
          isPrimaryFirstStep: true,
          skillsCovered: ['Capital Markets', 'Risk & Valuation Principles', 'Financial Institutions'],
          estimatedDuration: 'Self-paced video & reading series',
          reasonRecommended:
            'Completely free university-level rigor expanding your accounting skills into broader market and strategic finance judgment.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-khan-fin',
            title: 'Finance and Capital Markets',
            platform: 'Khan Academy',
            url: 'https://www.khanacademy.org/economics-finance-domain/core-finance',
            isPrimaryFirstStep: false,
            skillsCovered: ['Accounting & Statements', 'Interest & Debt', 'Valuation Intuition'],
            estimatedDuration: '12–16 hours',
            reasonRecommended:
              'Crisp conceptual reinforcement of valuation, cash flow, and macro mechanics.',
            costLabel: 'Free',
          },
          {
            id: 'res-openstax-econ',
            title: 'Principles of Economics 3e',
            platform: 'OpenStax',
            url: 'https://openstax.org/details/books/principles-economics-3e',
            isPrimaryFirstStep: false,
            skillsCovered: ['Microeconomic Pricing', 'Market Structure', 'Monetary Policy'],
            estimatedDuration: 'Reference / modular study',
            reasonRecommended:
              'Peer-reviewed free textbook aligning directly with your economics and policy interests.',
            costLabel: 'Free',
          },
        ],
      },
      'fintech-product-analyst': {
        recommendedCareerPathSummary:
          'Pair your financial accounting base with payment rails, regulatory awareness, and quantitative cohort metrics.',
        immediateNextStep:
          'Study Khan Academy Finance & Capital Markets modules alongside public payment-rail architecture documentation.',
        roadmap: [
          {
            id: 'com-ft-m1',
            order: 1,
            title: 'Payment Rails & Ledger Mechanics',
            phaseLabel: 'Foundation',
            summary: 'Understand clearing, settlement, interchange, and double-entry ledgers.',
            skillsToAcquire: ['Double-Entry Ledgers', 'Card & Bank Rails', 'Settlement Risk'],
            practicalActivities: ['Map the end-to-end money flow of a card vs. instant bank transfer.'],
            estimatedDuration: '2–3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-ft-m2',
            order: 2,
            title: 'SQL & Funnel Diagnostics',
            phaseLabel: 'Data Craft',
            summary: 'Analyze onboarding drop-offs, transaction failure rates, and unit economics.',
            skillsToAcquire: ['SQL Queries', 'Funnel Conversion Analysis', 'Fraud Loss Metrics'],
            practicalActivities: ['Analyze a sample transaction dataset for drop-off and chargeback patterns.'],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-ft-m3',
            order: 3,
            title: 'FinTech Regulation & Compliance',
            phaseLabel: 'Policy Context',
            summary: 'Navigate KYC/AML obligations, licensing models, and consumer protection rules.',
            skillsToAcquire: ['KYC / AML Basics', 'Regulatory Framing', 'Risk Trade-offs'],
            practicalActivities: ['Summarize key compliance checkpoints for a digital wallet launch.'],
            estimatedDuration: '2–3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-ft-m4',
            order: 4,
            title: 'FinTech Product Case Study',
            phaseLabel: 'Portfolio Proof',
            summary: 'Design an improvement proposal grounded in unit economics and policy safety.',
            skillsToAcquire: ['Product Specs', 'Unit Economics Impact', 'Stakeholder Writing'],
            practicalActivities: ['Write a 2-page product teardown for a consumer finance app.'],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
        ],
        firstLearningResource: {
          id: 'res-khan-fintech',
          title: 'Finance and Capital Markets — Money, Banking & Markets',
          platform: 'Khan Academy',
          url: 'https://www.khanacademy.org/economics-finance-domain/core-finance',
          isPrimaryFirstStep: true,
          skillsCovered: ['Banking Mechanics', 'Credit & Interest', 'Market Infrastructure'],
          estimatedDuration: '10–14 hours',
          reasonRecommended:
            'Builds foundational banking and settlement intuition needed before diving into modern FinTech infrastructure.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-yale-fin-ft',
            title: 'Financial Markets (Open Yale Courses)',
            platform: 'Open Yale Courses',
            url: 'https://oyc.yale.edu/economics/econ-252',
            isPrimaryFirstStep: false,
            skillsCovered: ['Financial Regulation', 'Risk Management', 'Fintech Innovation'],
            estimatedDuration: 'Self-paced',
            reasonRecommended: 'Provides regulatory and institutional perspective directly aligned with policy interests.',
            costLabel: 'Free',
          },
          {
            id: 'res-openstax-stat',
            title: 'Introductory Business Statistics',
            platform: 'OpenStax',
            url: 'https://openstax.org/details/books/introductory-business-statistics-2e',
            isPrimaryFirstStep: false,
            skillsCovered: ['Probability', 'Hypothesis Testing', 'Risk Metrics'],
            estimatedDuration: 'Modular study',
            reasonRecommended: 'Free textbook grounding quantitative risk and product metrics.',
            costLabel: 'Free',
          },
        ],
      },
      'equity-investment-analyst': {
        recommendedCareerPathSummary:
          'Advance from textbook ratio analysis to primary-filing dissection, intrinsic valuation, and disciplined investment theses.',
        immediateNextStep:
          'Begin NYU Stern’s open Undergraduate Valuation material by Aswath Damodaran alongside one annual report teardown.',
        roadmap: [
          {
            id: 'com-eq-m1',
            order: 1,
            title: 'Accounting Quality & Red Flags',
            phaseLabel: 'Foundation',
            summary: 'Spot revenue recognition nuances, off-balance-sheet leases, and cash conversion gaps.',
            skillsToAcquire: ['Footnotes Analysis', 'Free Cash Flow Adjustment', 'ROIC'],
            practicalActivities: ['Compare net income vs. operating cash flow over 5 years for 2 companies.'],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-eq-m2',
            order: 2,
            title: 'Intrinsic Valuation (DCF & Multiples)',
            phaseLabel: 'Core Craft',
            summary: 'Connect reinvestment rate, cost of capital, and growth assumptions rigorously.',
            skillsToAcquire: ['WACC Estimation', 'Terminal Value Discipline', 'Relative Valuation'],
            practicalActivities: ['Build an unencumbered 5-year DCF spreadsheet with sensitivity checks.'],
            estimatedDuration: '4 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-eq-m3',
            order: 3,
            title: 'Industry Moat & Management Assessment',
            phaseLabel: 'Judgment',
            summary: 'Evaluate pricing power, capital allocation history, and competitive threats.',
            skillsToAcquire: ['Capital Allocation Analysis', 'Competitive Advantage', 'Variant Perception'],
            practicalActivities: ['Read 3 consecutive annual shareholder letters and track past promises.'],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
          {
            id: 'com-eq-m4',
            order: 4,
            title: 'Independent Investment Memo',
            phaseLabel: 'Portfolio Proof',
            summary: 'Write a concise, falsifiable thesis clearly outlining key risks.',
            skillsToAcquire: ['Thesis Structuring', 'Risk Cataloging', 'Valuation Synthesis'],
            practicalActivities: ['Write a 3-page equity research memo with bull/bear risk triggers.'],
            estimatedDuration: '3 weeks (at 45–60 min/day)',
          },
        ],
        firstLearningResource: {
          id: 'res-damodaran',
          title: 'NYU Stern Open Valuation Course Materials',
          platform: 'NYU Stern (Aswath Damodaran)',
          url: 'https://pages.stern.nyu.edu/~adamodar/',
          isPrimaryFirstStep: true,
          skillsCovered: ['Intrinsic Valuation', 'Cost of Capital', 'Cash Flow Modeling'],
          estimatedDuration: 'Self-paced lecture series',
          reasonRecommended:
            'Widely respected university valuation curriculum made freely available with full lecture notes and spreadsheets.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-yale-eq',
            title: 'Financial Markets (Open Yale Courses)',
            platform: 'Open Yale Courses',
            url: 'https://oyc.yale.edu/economics/econ-252',
            isPrimaryFirstStep: false,
            skillsCovered: ['Behavioral Finance', 'Market Efficiency', 'Portfolio Risk'],
            estimatedDuration: 'Self-paced',
            reasonRecommended: 'Complements DCF mechanics with behavioral and market-structure perspective.',
            costLabel: 'Free',
          },
          {
            id: 'res-openstax-fin',
            title: 'Principles of Finance',
            platform: 'OpenStax',
            url: 'https://openstax.org/details/books/principles-finance',
            isPrimaryFirstStep: false,
            skillsCovered: ['Time Value of Money', 'Capital Budgeting', 'Corporate Finance'],
            estimatedDuration: 'Reference study',
            reasonRecommended: 'Free peer-reviewed finance reference.',
            costLabel: 'Free',
          },
        ],
      },
    },
  },

  'demo-medical': {
    recommendations: [
      {
        id: 'clinical-research-physician',
        title: 'Academic Clinician & Clinical Research Fellow',
        disciplineFit: 'Medicine & Clinical Science',
        whyItSuitsYou:
          'Honors your 4th-year MBBS clinical rotations, patient empathy, and high priority on helping others alongside research and innovation.',
        requiredSkills: [
          'Clinical Trial & Study Design',
          'Biostatistics & Evidence Appraisal',
          'Systematic Literature Synthesis',
          'Patient-Centered Clinical Reasoning',
        ],
        qualifications:
          'MBBS completion followed by clinical residency / fellowship and peer-reviewed clinical research participation.',
        outlookSummary:
          'Combines active patient care with designing clinical protocols and translating evidence into bedside practice.',
      },
      {
        id: 'clinical-ai-diagnostics-specialist',
        title: 'Clinical Informatics & Digital Diagnostics Specialist',
        disciplineFit: 'Medicine, Biomedical Data & AI',
        whyItSuitsYou:
          'Directly bridges your clinical medicine postings with your curiosity in AI/data and preventive digital diagnostics.',
        requiredSkills: [
          'Medical Imaging & Diagnostic Workflows',
          'Clinical Validation & Sensitivity/Specificity',
          'Biomedical Data Governance',
          'Interdisciplinary Clinical-Engineering Translation',
        ],
        qualifications:
          'Medical degree paired with clinical biostatistics, health informatics, and diagnostic validation fluency.',
        outlookSummary:
          'Guides safe clinical deployment and evaluation of AI diagnostic tools inside hospital and preventive care systems.',
      },
      {
        id: 'epidemiology-preventive-health',
        title: 'Epidemiology & Preventive Medicine Researcher',
        disciplineFit: 'Public Health & Biomedical Research',
        whyItSuitsYou:
          'Connects your community health clinical postings, behavioral curiosity, and desire for measurable population-level impact.',
        requiredSkills: [
          'Epidemiological Study Methods',
          'Population Screening Evaluation',
          'Health Outcomes Measurement',
          'Evidence-Based Public Health Writing',
        ],
        qualifications:
          'Medical degree with specialized epidemiology or public health training (MPH / MD Community Medicine).',
        outlookSummary:
          'Designs population screening programs, preventive interventions, and real-world health outcomes studies.',
      },
    ],
    byCareerId: {
      'clinical-research-physician': {
        recommendedCareerPathSummary:
          'Strengthen formal biostatistics and critical literature appraisal during weekend blocks so your ward observations become publishable clinical insights.',
        immediateNextStep:
          'Start Khan Academy Statistics & Probability modules tailored to confidence intervals, p-values, and hypothesis testing in clinical studies.',
        roadmap: [
          {
            id: 'med-res-m1',
            order: 1,
            title: 'Biostatistics & Evidence Appraisal',
            phaseLabel: 'Foundation',
            summary:
              'Build intuition for study power, bias, confounding, odds ratios, and diagnostic likelihood ratios.',
            skillsToAcquire: ['Study Bias Detection', 'Sensitivity / Specificity', 'Hypothesis Testing'],
            practicalActivities: [
              'Critically appraise one randomized controlled trial paper from PubMed using a structured checklist.',
            ],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-res-m2',
            order: 2,
            title: 'Clinical Study Design & Ethics',
            phaseLabel: 'Methodology',
            summary:
              'Distinguish cohort, case-control, and trial designs alongside IRB and patient consent standards.',
            skillsToAcquire: ['Protocol Framing', 'Ethical Review Standards', 'Endpoint Selection'],
            practicalActivities: [
              'Draft a concise 1-page clinical research question using the PICO framework from a real ward case.',
            ],
            estimatedDuration: '3–4 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-res-m3',
            order: 3,
            title: 'Structured Literature Synthesis',
            phaseLabel: 'Research Craft',
            summary:
              'Organize systematic PubMed searches and synthesize conflicting clinical findings cleanly.',
            skillsToAcquire: ['Systematic Search Queries', 'Evidence Tables', 'Citation Discipline'],
            practicalActivities: [
              'Compile a 10-paper structured evidence matrix around one internal medicine question.',
            ],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-res-m4',
            order: 4,
            title: 'Case Report or Audit Participation',
            phaseLabel: 'Applied Clinical Work',
            summary:
              'Collaborate with a clinical mentor on a case report or quality-improvement audit during final-year rotations.',
            skillsToAcquire: ['Manuscript Structure', 'Clinical Audit Ethics', 'Mentor Collaboration'],
            practicalActivities: [
              'Prepare a structured abstract or clinical quality-audit proposal with faculty guidance.',
            ],
            estimatedDuration: '4–6 weekends (alongside rotations)',
          },
        ],
        firstLearningResource: {
          id: 'res-khan-biostat',
          title: 'Statistics and Probability — Study Design & Inference',
          platform: 'Khan Academy',
          url: 'https://www.khanacademy.org/math/statistics-probability',
          isPrimaryFirstStep: true,
          skillsCovered: ['Study Design', 'Confidence Intervals', 'Hypothesis Testing'],
          estimatedDuration: '10–14 hours across weekends',
          reasonRecommended:
            'Free, modular lessons that translate smoothly into medical biostatistics without colliding with clinical ward hours.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-openstax-anat',
            title: 'Anatomy and Physiology 2e',
            platform: 'OpenStax',
            url: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
            isPrimaryFirstStep: false,
            skillsCovered: ['Systems Physiology', 'Pathophysiology Foundations'],
            estimatedDuration: 'Reference study',
            reasonRecommended: 'High-clarity open reference for quick cross-system review.',
            costLabel: 'Free',
          },
          {
            id: 'res-pubmed-help',
            title: 'PubMed User Guide & Search Mastery',
            platform: 'National Library of Medicine (NIH)',
            url: 'https://pubmed.ncbi.nlm.nih.gov/help/',
            isPrimaryFirstStep: false,
            skillsCovered: ['MeSH Querying', 'Clinical Literature Filtering'],
            estimatedDuration: '3–4 hours',
            reasonRecommended:
              'Essential free tooling guide for conducting systematic clinical literature reviews.',
            costLabel: 'Free',
          },
        ],
      },
      'clinical-ai-diagnostics-specialist': {
        recommendedCareerPathSummary:
          'Combine clinical reasoning with diagnostic validation statistics and foundational biomedical AI evaluation across weekend study blocks.',
        immediateNextStep:
          'Complete Kaggle Learn’s Python & Intro to Machine Learning micro-modules to understand model evaluation metrics firsthand.',
        roadmap: [
          {
            id: 'med-ai-m1',
            order: 1,
            title: 'Diagnostic Metrics & Calibration',
            phaseLabel: 'Foundation',
            summary: 'Understand ROC-AUC, PPV/NPV under real disease prevalence, and calibration drift.',
            skillsToAcquire: ['Prevalence-Adjusted PPV/NPV', 'ROC Analysis', 'False Negative Costing'],
            practicalActivities: ['Evaluate why high accuracy can still fail in rare-disease screening.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-ai-m2',
            order: 2,
            title: 'Biomedical Data & Python Literacy',
            phaseLabel: 'Technical Fluency',
            summary: 'Gain practical literacy reading tabular patient data and basic model evaluations.',
            skillsToAcquire: ['Python Basics', 'Tabular Data Exploration', 'Validation Splits'],
            practicalActivities: ['Explore an anonymized public clinical dataset for missingness and bias.'],
            estimatedDuration: '4 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-ai-m3',
            order: 3,
            title: 'Clinical Workflow & Safety Design',
            phaseLabel: 'Clinical Integration',
            summary: 'Design human-in-the-loop review workflows that assist rather than distract clinicians.',
            skillsToAcquire: ['Alert Fatigue Reduction', 'Clinical Trial Validation', 'Patient Privacy'],
            practicalActivities: ['Review one published clinical AI prospective trial and map failure modes.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-ai-m4',
            order: 4,
            title: 'Diagnostic Evaluation Brief',
            phaseLabel: 'Applied Portfolio',
            summary: 'Write a clinician-perspective validation critique of a preventive diagnostic tool.',
            skillsToAcquire: ['Clinical Appraisal', 'Cross-Disciplinary Communication'],
            practicalActivities: ['Draft a structured clinical validation rubric for a screening model.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
        ],
        firstLearningResource: {
          id: 'res-kaggle-ml',
          title: 'Intro to Machine Learning',
          platform: 'Kaggle Learn',
          url: 'https://www.kaggle.com/learn/intro-to-machine-learning',
          isPrimaryFirstStep: true,
          skillsCovered: ['Validation Splits', 'Model Overfitting', 'Evaluation Metrics'],
          estimatedDuration: '3–4 hours (fits one weekend)',
          reasonRecommended:
            'Completely free, zero local setup required, and ideal for medical students exploring clinical AI fundamentals.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-khan-health-stats',
            title: 'Statistics and Probability',
            platform: 'Khan Academy',
            url: 'https://www.khanacademy.org/math/statistics-probability',
            isPrimaryFirstStep: false,
            skillsCovered: ['Conditional Probability', 'Bayesian Diagnostics'],
            estimatedDuration: '10 hours',
            reasonRecommended: 'Reinforces Bayesian thinking critical for clinical diagnostics.',
            costLabel: 'Free',
          },
          {
            id: 'res-harvard-cs50',
            title: 'CS50x — Introduction to Computer Science',
            platform: 'Harvard CS50',
            url: 'https://cs50.harvard.edu/x/',
            isPrimaryFirstStep: false,
            skillsCovered: ['Computational Thinking', 'Python', 'Data Structures'],
            estimatedDuration: 'Self-paced modular',
            reasonRecommended: 'Gold-standard free computer science foundation if going deeper into technical collaboration.',
            costLabel: 'Free',
          },
        ],
      },
      'epidemiology-preventive-health': {
        recommendedCareerPathSummary:
          'Channel community medicine observations into rigorous epidemiological design and population-health evidence evaluation.',
        immediateNextStep:
          'Read CDC’s free Principles of Epidemiology in Public Health Practice self-study textbook across your next two weekends.',
        roadmap: [
          {
            id: 'med-epi-m1',
            order: 1,
            title: 'Measures of Disease Frequency & Risk',
            phaseLabel: 'Foundation',
            summary: 'Master incidence, prevalence, relative risk, and attributable risk cleanly.',
            skillsToAcquire: ['Incidence vs Prevalence', 'Risk Ratios', 'Standardization'],
            practicalActivities: ['Compute disease burden comparisons across two community cohorts.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-epi-m2',
            order: 2,
            title: 'Screening Program Evaluation',
            phaseLabel: 'Preventive Care',
            summary: 'Analyze lead-time bias, length bias, and population screening trade-offs.',
            skillsToAcquire: ['Screening Validity', 'Lead-Time Bias', 'Preventive Guidelines'],
            practicalActivities: ['Evaluate a national screening guideline against Wilson-Jungner principles.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-epi-m3',
            order: 3,
            title: 'Outbreak & Observational Study Design',
            phaseLabel: 'Public Health Practice',
            summary: 'Design ethical observational surveys and outbreak case definitions.',
            skillsToAcquire: ['Surveillance Systems', 'Survey Sampling', 'Confounding Control'],
            practicalActivities: ['Outline a community health survey instrument for preventive risk factors.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
          {
            id: 'med-epi-m4',
            order: 4,
            title: 'Preventive Health Policy Brief',
            phaseLabel: 'Applied Impact',
            summary: 'Translate epidemiological findings into clear, practical community interventions.',
            skillsToAcquire: ['Health Communication', 'Intervention Feasibility'],
            practicalActivities: ['Draft a 2-page preventive intervention plan grounded in local health realities.'],
            estimatedDuration: '3 weekends (at 4–6 hrs/weekend)',
          },
        ],
        firstLearningResource: {
          id: 'res-cdc-epi',
          title: 'Principles of Epidemiology in Public Health Practice (3rd Ed.)',
          platform: 'CDC Self-Study Course',
          url: 'https://archive.cdc.gov/www_cdc_gov/csels/dsepd/ss1978/index.html',
          isPrimaryFirstStep: true,
          skillsCovered: ['Epidemiologic Measures', 'Outbreak Investigation', 'Screening Evaluation'],
          estimatedDuration: '12–16 hours across weekends',
          reasonRecommended:
            'Authoritative, 100% free self-study epidemiology text widely used in preventive medicine training.',
          costLabel: 'Free',
        },
        supportingResources: [
          {
            id: 'res-khan-epi-stats',
            title: 'Statistics and Probability',
            platform: 'Khan Academy',
            url: 'https://www.khanacademy.org/math/statistics-probability',
            isPrimaryFirstStep: false,
            skillsCovered: ['Sampling Distributions', 'Statistical Inference'],
            estimatedDuration: '10 hours',
            reasonRecommended: 'Supports quantitative population analysis.',
            costLabel: 'Free',
          },
          {
            id: 'res-pubmed-epi',
            title: 'PubMed User Guide',
            platform: 'National Library of Medicine (NIH)',
            url: 'https://pubmed.ncbi.nlm.nih.gov/help/',
            isPrimaryFirstStep: false,
            skillsCovered: ['Systematic Evidence Retrieval'],
            estimatedDuration: '3 hours',
            reasonRecommended: 'Essential for tracking peer-reviewed preventive medicine evidence.',
            costLabel: 'Free',
          },
        ],
      },
    },
  },
};

export function getDemoSamplePlan(
  demoProfileId: string,
  profileFingerprint: string,
  preferredCareerId?: string,
  preferredCareerTitle?: string,
): { plan: CareerIntelligencePlan; matchedRequestedCareer: boolean } | null {
  const preset = DEMO_SAMPLE_PLANS[demoProfileId];
  if (!preset) return null;

  const firstCareerId = preset.recommendations[0]?.id;
  let targetCareerId: string | undefined;
  let matchedRequestedCareer = true;

  if (preferredCareerId && preset.byCareerId[preferredCareerId]) {
    targetCareerId = preferredCareerId;
  } else if (preferredCareerTitle) {
    const normalizedTitle = preferredCareerTitle.trim().toLowerCase();
    const matchedByTitle = preset.recommendations.find(
      (rec) => rec.title.trim().toLowerCase() === normalizedTitle,
    );
    if (matchedByTitle && preset.byCareerId[matchedByTitle.id]) {
      targetCareerId = matchedByTitle.id;
    } else {
      matchedRequestedCareer = false;
      targetCareerId = firstCareerId;
    }
  } else {
    targetCareerId = firstCareerId;
  }

  if (!targetCareerId || !preset.byCareerId[targetCareerId]) return null;
  const detail = preset.byCareerId[targetCareerId];

  return {
    matchedRequestedCareer,
    plan: {
      schemaVersion: 1,
      source: 'sample-fallback',
      generatedAt: new Date().toISOString(),
      profileFingerprint,
      selectedCareerId: targetCareerId,
      recommendedCareerPathSummary: detail.recommendedCareerPathSummary,
      immediateNextStep: detail.immediateNextStep,
      recommendations: preset.recommendations,
      roadmap: detail.roadmap,
      firstLearningResource: detail.firstLearningResource,
      supportingResources: detail.supportingResources,
    },
  };
}
