import { ArrowRightIcon } from '../BrandMark';
import {
  getCareerClarityLabel,
  getEducationLabel,
  getLearningTimeLabel,
} from '../../data/onboardingConfig';
import type { StudentProfile } from '../../types/studentProfile';
import { getAllInterests, getAllPriorities } from '../../utils/profileValidation';

interface OnboardingSummaryProps {
  profile: StudentProfile;
  storageAvailable: boolean;
  onEditStep: (stepIndex: number) => void;
  onBackToFinalQuestion: () => void;
  onComplete: () => void;
}

export function formatAspirationSummary(profile: StudentProfile): string {
  const { clarity, targetRole, candidateIdeas, explorationFocus } =
    profile.careerAspirations;
  const base = getCareerClarityLabel(clarity);
  if (clarity === 'specific_goal' && targetRole.trim()) {
    return `${base} — ${targetRole.trim()}`;
  }
  if (clarity === 'few_ideas' && candidateIdeas.trim()) {
    return `${base} — ${candidateIdeas.trim()}`;
  }
  if (
    (clarity === 'explore_options' || clarity === 'completely_undecided') &&
    explorationFocus.trim()
  ) {
    return `${base} — ${explorationFocus.trim()}`;
  }
  return base;
}

export function formatDisciplineSummary(profile: StudentProfile): string {
  const { label, customInput } = profile.academicDiscipline;
  const trimmedCustom = customInput.trim();
  if (trimmedCustom && label && trimmedCustom.toLowerCase() !== label.toLowerCase()) {
    return `${label} — ${trimmedCustom}`;
  }
  return trimmedCustom || label || 'Not specified';
}

export function formatSkillsSummary(profile: StudentProfile): string {
  const parts: string[] = [];
  if (profile.skills.isBeginner) {
    parts.push('Complete beginner');
  } else if (profile.skills.selected.length > 0) {
    parts.push(profile.skills.selected.join(', '));
  }
  if (profile.skills.description.trim()) {
    parts.push(profile.skills.description.trim());
  }
  return parts.length > 0 ? parts.join(' · ') : 'Not specified';
}

export function OnboardingSummary({
  profile,
  storageAvailable,
  onEditStep,
  onBackToFinalQuestion,
  onComplete,
}: OnboardingSummaryProps) {
  const interests = getAllInterests(profile);
  const priorities = getAllPriorities(profile);

  const summaryRows: Array<{ stepIndex: number; label: string; value: string }> = [
    {
      stepIndex: 0,
      label: 'Education level',
      value: getEducationLabel(profile.educationLevel, profile.educationCustom),
    },
    {
      stepIndex: 1,
      label: 'Academic discipline',
      value: formatDisciplineSummary(profile),
    },
    {
      stepIndex: 2,
      label: 'Academic stage',
      value: profile.academicStage ?? 'Skipped',
    },
    {
      stepIndex: 3,
      label: 'Interests',
      value: interests.length > 0 ? interests.join(', ') : 'Not specified',
    },
    {
      stepIndex: 4,
      label: 'Existing skills',
      value: formatSkillsSummary(profile),
    },
    {
      stepIndex: 5,
      label: 'Career aspirations',
      value: formatAspirationSummary(profile),
    },
    {
      stepIndex: 6,
      label: 'Learning time',
      value: getLearningTimeLabel(profile.learningTime),
    },
    {
      stepIndex: 7,
      label: 'Career priorities',
      value: priorities.length > 0 ? priorities.join(', ') : 'Not specified',
    },
  ];

  return (
    <div className="summary-view">
      <div className="summary-view__header">
        <p className="onboarding-eyebrow">Profile review</p>
        <h1
          id="onboarding-question-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="q-title"
        >
          Review your profile before continuing.
        </h1>
        <p className="q-subtitle">
          {storageAvailable
            ? 'Confirm or refine any response below. Your answers are saved locally in this browser.'
            : 'Confirm or refine any response below. Browser storage is restricted, so your profile is held in this active session.'}
        </p>
      </div>

      <dl className="summary-list">
        {summaryRows.map((row) => (
          <div key={row.label} className="summary-list__row">
            <dt className="summary-list__label">{row.label}</dt>
            <dd className="summary-list__detail">
              <span className="summary-list__value">{row.value}</span>
              <button
                type="button"
                className="summary-edit-button"
                onClick={() => onEditStep(row.stepIndex)}
                aria-label={`Edit ${row.label}`}
              >
                Edit
              </button>
            </dd>
          </div>
        ))}
      </dl>

      <div className="onboarding-actions">
        <button
          type="button"
          className="nav-ghost-button"
          onClick={onBackToFinalQuestion}
        >
          Back
        </button>

        <button
          type="button"
          className="cta-button cta-button--primary"
          onClick={onComplete}
        >
          <span>Discover My Career Path</span>
          <span className="cta-button__arrow">
            <ArrowRightIcon />
          </span>
        </button>
      </div>
    </div>
  );
}
