import { ArrowRightIcon } from '../BrandMark';
import { TOTAL_ONBOARDING_STEPS } from '../../utils/profileValidation';

interface OnboardingProgressHeaderProps {
  userName: string | null;
  currentStepIndex: number;
  inSummary: boolean;
  wasResumedOnEntry: boolean;
  canRestart: boolean;
  onRestart: () => void;
}

export function OnboardingProgressHeader({
  userName,
  currentStepIndex,
  inSummary,
  wasResumedOnEntry,
  canRestart,
  onRestart,
}: OnboardingProgressHeaderProps) {
  const progressRatio = inSummary
    ? 1
    : (currentStepIndex + 1) / TOTAL_ONBOARDING_STEPS;
  const formattedStep = String(currentStepIndex + 1).padStart(2, '0');
  const formattedTotal = String(TOTAL_ONBOARDING_STEPS).padStart(2, '0');

  return (
    <div className="onboarding-progress">
      <div className="onboarding-progress__meta">
        <span className="onboarding-progress__count">
          {userName ? `Account · ${userName}` : 'Guest Mode'} ·{' '}
          {inSummary ? 'Review' : `${formattedStep} / ${formattedTotal}`}
        </span>

        <div className="onboarding-progress__controls">
          {wasResumedOnEntry && !inSummary && (
            <span className="onboarding-progress__status">Progress restored</span>
          )}
          {canRestart && (
            <button
              type="button"
              className="onboarding-reset-link"
              onClick={onRestart}
            >
              Start over
            </button>
          )}
        </div>
      </div>

      <div
        className="onboarding-progress__track"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={TOTAL_ONBOARDING_STEPS}
        aria-valuenow={inSummary ? TOTAL_ONBOARDING_STEPS : currentStepIndex + 1}
        aria-label="Onboarding progress"
      >
        <div
          className="onboarding-progress__fill"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>
    </div>
  );
}

interface OnboardingActionBarProps {
  editingFromSummary: boolean;
  currentStepIndex: number;
  isOptionalStep: boolean;
  onBack: () => void;
  onSkip: () => void;
  onAdvance: () => void;
}

export function OnboardingActionBar({
  editingFromSummary,
  currentStepIndex,
  isOptionalStep,
  onBack,
  onSkip,
  onAdvance,
}: OnboardingActionBarProps) {
  const backButtonLabel = editingFromSummary
    ? 'Return to review'
    : currentStepIndex === 0
      ? 'Home'
      : 'Back';

  const primaryActionLabel = editingFromSummary
    ? 'Save & Review'
    : currentStepIndex === TOTAL_ONBOARDING_STEPS - 1
      ? 'Review Answers'
      : 'Continue';

  return (
    <div className="onboarding-actions">
      <div className="onboarding-actions__left">
        <button
          type="button"
          className="nav-ghost-button"
          onClick={onBack}
        >
          {backButtonLabel}
        </button>

        {isOptionalStep && (
          <button
            type="button"
            className="nav-ghost-button nav-ghost-button--subtle"
            onClick={onSkip}
          >
            Skip
          </button>
        )}
      </div>

      <button
        type="button"
        className="cta-button cta-button--primary"
        onClick={onAdvance}
      >
        <span>{primaryActionLabel}</span>
        <span className="cta-button__arrow">
          <ArrowRightIcon />
        </span>
      </button>
    </div>
  );
}
