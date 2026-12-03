import {
  CAREER_CLARITY_OPTIONS,
  CAREER_PRIORITY_OPTIONS,
  LEARNING_TIME_OPTIONS,
} from '../../../data/onboardingConfig';
import { toggleTagCaseInsensitive } from '../../../utils/profileTransitions';
import {
  MAX_ASPIRATION_TEXT_LENGTH,
  MAX_TARGET_ROLE_LENGTH,
  commitPendingPriority,
  type OnboardingStepProps,
} from '../onboardingHelpers';
import {
  FollowupTextField,
  SingleChoiceOptionList,
  StepFieldset,
  TagSelectionGrid,
  getStepAriaIds,
} from '../onboardingPrimitives';

export function CareerAspirationsStep({
  stepIndex,
  profile,
  validationError,
  onChangeProfile,
  onRequestAdvance,
}: OnboardingStepProps) {
  const { clarity, targetRole, candidateIdeas, explorationFocus } =
    profile.careerAspirations;
  const { errorId } = getStepAriaIds(stepIndex, validationError);

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="Do you have a career in mind?"
      subtitle="Be as specific or open-ended as you feel right now."
      validationError={validationError}
      onNumericShortcut={(optionIndex) => {
        const opt = CAREER_CLARITY_OPTIONS[optionIndex];
        if (opt) {
          onChangeProfile((prev) => ({
            ...prev,
            careerAspirations: { ...prev.careerAspirations, clarity: opt.value },
          }));
        }
      }}
    >
      <SingleChoiceOptionList
        name="careerClarity"
        options={CAREER_CLARITY_OPTIONS}
        selectedValue={clarity}
        onSelect={(option) =>
          onChangeProfile((prev) => ({
            ...prev,
            careerAspirations: {
              ...prev.careerAspirations,
              clarity: option.value,
            },
          }))
        }
        onRequestAdvance={onRequestAdvance}
      />

      {clarity === 'specific_goal' && (
        <FollowupTextField
          id="career-target-role"
          label="Which role or career path are you aiming for?"
          value={targetRole}
          errorId={errorId}
          hasValidationError={Boolean(validationError)}
          placeholder="e.g., Machine Learning Engineer, Clinical Neurologist, Product Designer"
          maxLength={MAX_TARGET_ROLE_LENGTH}
          onChange={(value) =>
            onChangeProfile((prev) => ({
              ...prev,
              careerAspirations: { ...prev.careerAspirations, targetRole: value },
            }))
          }
          onRequestAdvance={onRequestAdvance}
        />
      )}

      {clarity === 'few_ideas' && (
        <FollowupTextField
          id="career-ideas-input"
          label="Which 2–3 career directions are you considering?"
          value={candidateIdeas}
          errorId={errorId}
          hasValidationError={Boolean(validationError)}
          placeholder="e.g., Product Management, Quantitative Finance, UX Research"
          maxLength={MAX_ASPIRATION_TEXT_LENGTH}
          onChange={(value) =>
            onChangeProfile((prev) => ({
              ...prev,
              careerAspirations: { ...prev.careerAspirations, candidateIdeas: value },
            }))
          }
          onRequestAdvance={onRequestAdvance}
        />
      )}

      {(clarity === 'explore_options' || clarity === 'completely_undecided') && (
        <FollowupTextField
          id="career-explore-input"
          label={
            clarity === 'explore_options'
              ? 'Any industries, environments, or work styles you want to look into?'
              : 'Anything you definitely want to lean toward or rule out?'
          }
          optionalTag="Optional"
          value={explorationFocus}
          placeholder="e.g., Research-heavy environments, remote product teams, public impact"
          maxLength={MAX_ASPIRATION_TEXT_LENGTH}
          onChange={(value) =>
            onChangeProfile((prev) => ({
              ...prev,
              careerAspirations: { ...prev.careerAspirations, explorationFocus: value },
            }))
          }
          onRequestAdvance={onRequestAdvance}
        />
      )}
    </StepFieldset>
  );
}

export function LearningTimeStep({
  stepIndex,
  profile,
  validationError,
  onChangeProfile,
  onRequestAdvance,
}: OnboardingStepProps) {
  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="How much time can you dedicate to learning?"
      subtitle="Choose a realistic pace you can sustain alongside your existing schedule."
      validationError={validationError}
      onNumericShortcut={(optionIndex) => {
        const opt = LEARNING_TIME_OPTIONS[optionIndex];
        if (opt) {
          onChangeProfile((prev) => ({ ...prev, learningTime: opt.value }));
        }
      }}
    >
      <SingleChoiceOptionList
        name="learningTime"
        options={LEARNING_TIME_OPTIONS}
        selectedValue={profile.learningTime}
        onSelect={(option) =>
          onChangeProfile((prev) => ({ ...prev, learningTime: option.value }))
        }
        onRequestAdvance={onRequestAdvance}
      />
    </StepFieldset>
  );
}

export function CareerPrioritiesStep({
  stepIndex,
  profile,
  pendingInputs,
  validationError,
  onChangeProfile,
  onChangePendingInput,
}: OnboardingStepProps) {
  const handleAddPriority = () => {
    onChangeProfile((prev) => commitPendingPriority(prev, pendingInputs.priority).profile);
    onChangePendingInput('priority', '');
  };

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="What matters most to you in your future career?"
      subtitle="Select all the outcomes and values that matter most to you."
      validationError={validationError}
    >
      <TagSelectionGrid
        suggestions={CAREER_PRIORITY_OPTIONS}
        isSuggestionSelected={(priority) =>
          profile.careerPriorities.selected.includes(priority)
        }
        onToggleSuggestion={(priority) =>
          onChangeProfile((prev) => ({
            ...prev,
            careerPriorities: {
              ...prev.careerPriorities,
              selected: toggleTagCaseInsensitive(
                prev.careerPriorities.selected,
                priority,
              ),
            },
          }))
        }
        customItems={profile.careerPriorities.custom}
        getRemoveLabel={(item) => `Remove custom priority ${item}`}
        onRemoveCustom={(customPriority) =>
          onChangeProfile((prev) => ({
            ...prev,
            careerPriorities: {
              ...prev.careerPriorities,
              custom: prev.careerPriorities.custom.filter(
                (item) => item !== customPriority,
              ),
            },
          }))
        }
        inputId="custom-priority-input"
        inputSrLabel="Add custom career priority"
        pendingValue={pendingInputs.priority}
        placeholder="Add a custom priority (e.g., Global mobility, Autonomy, Impact)"
        onChangePending={(value) => onChangePendingInput('priority', value)}
        onAddPending={handleAddPriority}
      />
    </StepFieldset>
  );
}
