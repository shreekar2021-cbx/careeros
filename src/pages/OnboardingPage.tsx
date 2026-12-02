import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRightIcon } from '../components/BrandMark';
import {
  OnboardingStepContent,
  commitPendingInterest,
  commitPendingPriority,
  commitPendingSkill,
  type PendingCustomInputs,
} from '../components/onboarding/OnboardingStepContent';
import { OnboardingSummary } from '../components/onboarding/OnboardingSummary';
import { useAuth } from '../context/AuthContext';
import { syncRegisteredAccountPatch } from '../services/accountSync';
import { getPersonalStorageScope, subscribeActiveRegisteredUser } from '../storage/accountScope';
import {
  createInitialOnboardingDraft,
  hasResumableProgress,
  loadOnboardingDraft,
  saveCompletedPersonalProfile,
  saveOnboardingDraft,
} from '../storage/profileStorage';
import type { OnboardingDraftState, StudentProfile } from '../types/studentProfile';
import {
  TOTAL_ONBOARDING_STEPS,
  findFirstInvalidStep,
  validateStep,
} from '../utils/profileValidation';

const CINEMATIC_EASE = [0.22, 1, 0.36, 1] as const;

const EMPTY_PENDING_INPUTS: PendingCustomInputs = {
  interest: '',
  skill: '',
  priority: '',
};

export function OnboardingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const { user } = useAuth();

  const requestedSummary =
    new URLSearchParams(location.search).get('view') === 'summary';

  const [initialDraft] = useState<OnboardingDraftState>(() => {
    const loaded = loadOnboardingDraft();
    if (requestedSummary && findFirstInvalidStep(loaded.profile) === null) {
      return { ...loaded, inSummary: true, editingFromSummary: false };
    }
    return loaded;
  });

  const [draft, setDraft] = useState<OnboardingDraftState>(initialDraft);
  const [draftScope, setDraftScope] = useState(getPersonalStorageScope);
  const [summaryRequested, setSummaryRequested] = useState(requestedSummary);
  const [pendingInputs, setPendingInputs] =
    useState<PendingCustomInputs>(EMPTY_PENDING_INPUTS);
  const [wasResumedOnEntry, setWasResumedOnEntry] = useState<boolean>(
    () => hasResumableProgress(initialDraft) && !requestedSummary,
  );
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [validationError, setValidationError] = useState<string | null>(null);

  const stageRef = useRef<HTMLElement | null>(null);
  const hasInteractedStepRef = useRef(false);
  const visibleStep = draft.inSummary ? 'summary' : String(draft.currentStepIndex);

  if (summaryRequested !== requestedSummary) {
    setSummaryRequested(requestedSummary);
    if (requestedSummary && !draft.inSummary && findFirstInvalidStep(draft.profile) === null) {
      setDraft({ ...draft, inSummary: true, editingFromSummary: false });
    }
  }

  useEffect(() => {
    return subscribeActiveRegisteredUser(() => {
      const nextDraft = loadOnboardingDraft();
      hasInteractedStepRef.current = false;
      setDraftScope(getPersonalStorageScope());
      setDraft(nextDraft);
      setPendingInputs(EMPTY_PENDING_INPUTS);
      setValidationError(null);
      setWasResumedOnEntry(hasResumableProgress(nextDraft));
    });
  }, []);

  useEffect(() => {
    document.title = draft.inSummary
      ? 'Profile Review — CareerOS'
      : `Step ${draft.currentStepIndex + 1} of ${TOTAL_ONBOARDING_STEPS} — CareerOS`;
  }, [draft.currentStepIndex, draft.inSummary]);

  useEffect(() => {
    // Skip stale writes if the draft or its account scope changes during this commit.
    let obsolete = false;
    queueMicrotask(() => {
      if (obsolete || draftScope !== getPersonalStorageScope()) return;
      setStorageAvailable(saveOnboardingDraft(draft).persistedToStorage);
    });
    return () => { obsolete = true; };
  }, [draft, draftScope]);

  // Synchronous mount of incoming question ensures heading exists immediately for focus & scroll
  useEffect(() => {
    if (!hasInteractedStepRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      const stage = stageRef.current;
      if (stage?.dataset.onboardingStep !== visibleStep) return;
      const heading = stage.querySelector<HTMLElement>(
        '[data-route-heading="true"]',
      );
      if (heading) {
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({
          block: 'nearest',
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [visibleStep, prefersReducedMotion]);

  const updateProfile = useCallback(
    (updater: (prev: StudentProfile) => StudentProfile) => {
      setValidationError(null);
      setDraft((prev) => ({
        ...prev,
        profile: updater(prev.profile),
      }));
    },
    [],
  );

  const handleChangePendingInput = useCallback(
    (field: keyof PendingCustomInputs, value: string) => {
      setValidationError(null);
      setPendingInputs((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const commitPendingForCurrentStep = useCallback(
    (
      stepIndex: number,
      profile: StudentProfile,
    ): { profile: StudentProfile; clearedField: keyof PendingCustomInputs | null } => {
      if (stepIndex === 3 && pendingInputs.interest.trim()) {
        const res = commitPendingInterest(profile, pendingInputs.interest);
        return { profile: res.profile, clearedField: 'interest' };
      }
      if (stepIndex === 4 && pendingInputs.skill.trim()) {
        const res = commitPendingSkill(profile, pendingInputs.skill);
        return { profile: res.profile, clearedField: 'skill' };
      }
      if (stepIndex === 7 && pendingInputs.priority.trim()) {
        const res = commitPendingPriority(profile, pendingInputs.priority);
        return { profile: res.profile, clearedField: 'priority' };
      }
      return { profile, clearedField: null };
    },
    [pendingInputs],
  );

  const handleAdvance = useCallback(() => {
    const { profile: committedProfile, clearedField } =
      commitPendingForCurrentStep(draft.currentStepIndex, draft.profile);

    if (clearedField) {
      setPendingInputs((prev) => ({ ...prev, [clearedField]: '' }));
    }

    const error = validateStep(draft.currentStepIndex, committedProfile);
    if (error) {
      if (committedProfile !== draft.profile) {
        setDraft((prev) => ({ ...prev, profile: committedProfile }));
      }
      setValidationError(error);
      return;
    }

    hasInteractedStepRef.current = true;
    setWasResumedOnEntry(false);
    setValidationError(null);
    setDirection(1);

    if (draft.editingFromSummary) {
      const nextInvalid = findFirstInvalidStep(committedProfile);
      if (nextInvalid === null) {
        setDraft((prev) => ({
          ...prev,
          profile: committedProfile,
          inSummary: true,
          editingFromSummary: false,
        }));
        return;
      }
      setDraft((prev) => ({
        ...prev,
        profile: committedProfile,
        currentStepIndex: nextInvalid,
        inSummary: false,
      }));
      return;
    }

    if (draft.currentStepIndex >= TOTAL_ONBOARDING_STEPS - 1) {
      setDraft((prev) => ({
        ...prev,
        profile: committedProfile,
        inSummary: true,
        editingFromSummary: false,
      }));
      return;
    }

    setDraft((prev) => ({
      ...prev,
      profile: committedProfile,
      currentStepIndex: prev.currentStepIndex + 1,
    }));
  }, [
    commitPendingForCurrentStep,
    draft.currentStepIndex,
    draft.editingFromSummary,
    draft.profile,
  ]);

  const handleBack = useCallback(() => {
    hasInteractedStepRef.current = true;
    setWasResumedOnEntry(false);
    setValidationError(null);
    setDirection(-1);

    if (draft.editingFromSummary) {
      const nextInvalid = findFirstInvalidStep(draft.profile);
      if (nextInvalid === null) {
        setDraft((prev) => ({
          ...prev,
          inSummary: true,
          editingFromSummary: false,
        }));
        return;
      }
      setDraft((prev) => ({
        ...prev,
        currentStepIndex: nextInvalid,
        inSummary: false,
      }));
      return;
    }

    if (draft.currentStepIndex === 0) {
      navigate('/');
      return;
    }

    setDraft((prev) => ({
      ...prev,
      currentStepIndex: prev.currentStepIndex - 1,
      inSummary: false,
    }));
  }, [draft.currentStepIndex, draft.editingFromSummary, draft.profile, navigate]);

  const handleSkipOptionalStep = useCallback(() => {
    if (draft.currentStepIndex !== 2 || draft.profile.educationLevel !== 'other') {
      return;
    }
    hasInteractedStepRef.current = true;
    setWasResumedOnEntry(false);
    setValidationError(null);
    setDirection(1);
    const nextProfile: StudentProfile = {
      ...draft.profile,
      academicStage: null,
    };
    const returnToSummary =
      draft.editingFromSummary && findFirstInvalidStep(nextProfile) === null;

    setDraft((prev) => ({
      ...prev,
      profile: nextProfile,
      currentStepIndex: returnToSummary ? prev.currentStepIndex : 3,
      inSummary: returnToSummary,
      editingFromSummary: returnToSummary ? false : prev.editingFromSummary,
    }));
  }, [draft.currentStepIndex, draft.editingFromSummary, draft.profile]);

  const handleRestart = () => {
    hasInteractedStepRef.current = true;
    setValidationError(null);
    setPendingInputs(EMPTY_PENDING_INPUTS);
    setWasResumedOnEntry(false);
    setDirection(-1);
    setDraft(createInitialOnboardingDraft());
    if (requestedSummary) {
      navigate('/onboarding', { replace: true });
    }
  };

  const handleEditStep = (stepIndex: number) => {
    hasInteractedStepRef.current = true;
    setValidationError(null);
    setDirection(-1);
    setDraft((prev) => ({
      ...prev,
      currentStepIndex: stepIndex,
      inSummary: false,
      editingFromSummary: true,
    }));
  };

  const handleCompleteOnboarding = () => {
    if (draftScope !== getPersonalStorageScope()) return;
    const firstInvalid = findFirstInvalidStep(draft.profile);
    if (firstInvalid !== null) {
      hasInteractedStepRef.current = true;
      setDraft((prev) => ({
        ...prev,
        currentStepIndex: firstInvalid,
        inSummary: false,
        editingFromSummary: false,
      }));
      setValidationError(validateStep(firstInvalid, draft.profile));
      return;
    }

    const saved = saveCompletedPersonalProfile(draft.profile);
    if (user) {
      void syncRegisteredAccountPatch({ profile: saved.profile });
    }
    navigate('/dashboard');
  };

  const progressRatio = draft.inSummary
    ? 1
    : (draft.currentStepIndex + 1) / TOTAL_ONBOARDING_STEPS;

  const isOptionalStep =
    !draft.inSummary &&
    draft.currentStepIndex === 2 &&
    draft.profile.educationLevel === 'other';

  const formattedStep = String(draft.currentStepIndex + 1).padStart(2, '0');
  const formattedTotal = String(TOTAL_ONBOARDING_STEPS).padStart(2, '0');

  const backButtonLabel = draft.editingFromSummary
    ? 'Return to review'
    : draft.currentStepIndex === 0
      ? 'Home'
      : 'Back';

  return (
    <section
      ref={stageRef}
      data-onboarding-step={visibleStep}
      className="onboarding-shell"
      aria-labelledby="onboarding-question-heading"
    >
      <div className="onboarding-progress">
        <div className="onboarding-progress__meta">
          <span className="onboarding-progress__count">
            {user ? `Account · ${user.name}` : 'Guest Mode'} ·{' '}
            {draft.inSummary ? 'Review' : `${formattedStep} / ${formattedTotal}`}
          </span>

          <div className="onboarding-progress__controls">
            {wasResumedOnEntry && !draft.inSummary && (
              <span className="onboarding-progress__status">Progress restored</span>
            )}
            {hasResumableProgress(draft) && (
              <button
                type="button"
                className="onboarding-reset-link"
                onClick={handleRestart}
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
          aria-valuenow={
            draft.inSummary ? TOTAL_ONBOARDING_STEPS : draft.currentStepIndex + 1
          }
          aria-label="Onboarding progress"
        >
          <div
            className="onboarding-progress__fill"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
      </div>

      {!storageAvailable && (
        <p className="onboarding-storage-note" role="status">
          Browser storage is restricted. Your progress stays active in this session only.
        </p>
      )}

      {draft.inSummary ? (
        <motion.div
          key="summary"
          initial={prefersReducedMotion ? false : { opacity: 0.01, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: CINEMATIC_EASE }}
        >
          <OnboardingSummary
            profile={draft.profile}
            storageAvailable={storageAvailable}
            onEditStep={handleEditStep}
            onBackToFinalQuestion={() => {
              hasInteractedStepRef.current = true;
              setDirection(-1);
              setDraft((prev) => ({
                ...prev,
                currentStepIndex: TOTAL_ONBOARDING_STEPS - 1,
                inSummary: false,
                editingFromSummary: false,
              }));
            }}
            onComplete={handleCompleteOnboarding}
          />
        </motion.div>
      ) : (
        <motion.div
          key={`step-${draft.currentStepIndex}`}
          initial={
            prefersReducedMotion ? false : { opacity: 0.01, y: direction * 10 }
          }
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: CINEMATIC_EASE }}
        >
          <OnboardingStepContent
            stepIndex={draft.currentStepIndex}
            profile={draft.profile}
            pendingInputs={pendingInputs}
            validationError={validationError}
            onChangeProfile={updateProfile}
            onChangePendingInput={handleChangePendingInput}
            onRequestAdvance={handleAdvance}
          />

          <div className="onboarding-actions">
            <div className="onboarding-actions__left">
              <button
                type="button"
                className="nav-ghost-button"
                onClick={handleBack}
              >
                {backButtonLabel}
              </button>

              {isOptionalStep && (
                <button
                  type="button"
                  className="nav-ghost-button nav-ghost-button--subtle"
                  onClick={handleSkipOptionalStep}
                >
                  Skip
                </button>
              )}
            </div>

            <button
              type="button"
              className="cta-button cta-button--primary"
              onClick={handleAdvance}
            >
              <span>
                {draft.editingFromSummary
                  ? 'Save & Review'
                  : draft.currentStepIndex === TOTAL_ONBOARDING_STEPS - 1
                    ? 'Review Answers'
                    : 'Continue'}
              </span>
              <span className="cta-button__arrow">
                <ArrowRightIcon />
              </span>
            </button>
          </div>
        </motion.div>
      )}
    </section>
  );
}
