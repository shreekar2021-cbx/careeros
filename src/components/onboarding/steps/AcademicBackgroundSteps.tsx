import {
  EDUCATION_LEVEL_OPTIONS,
  getAcademicStageOptions,
  getDisciplineChoices,
} from '../../../data/onboardingConfig';
import { applyEducationLevelChange } from '../../../utils/profileTransitions';
import {
  MAX_FOLLOWUP_TEXT_LENGTH,
  type OnboardingStepProps,
} from '../onboardingHelpers';
import {
  FollowupTextField,
  SingleChoiceOptionList,
  StepFieldset,
  getStepAriaIds,
} from '../onboardingPrimitives';

export function EducationLevelStep({
  stepIndex,
  profile,
  validationError,
  onChangeProfile,
  onRequestAdvance,
}: OnboardingStepProps) {
  const selectEducationAt = (optionIndex: number) => {
    const opt = EDUCATION_LEVEL_OPTIONS[optionIndex];
    if (opt) {
      onChangeProfile((prev) => applyEducationLevelChange(prev, opt.value));
    }
  };

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="What are you currently studying?"
      subtitle="Select the stage that best describes your current education level."
      validationError={validationError}
      onNumericShortcut={selectEducationAt}
    >
      <SingleChoiceOptionList
        name="educationLevel"
        options={EDUCATION_LEVEL_OPTIONS}
        selectedValue={profile.educationLevel}
        compact
        inlineBody
        onSelect={(option) =>
          onChangeProfile((prev) => applyEducationLevelChange(prev, option.value))
        }
        onRequestAdvance={onRequestAdvance}
      />

      {profile.educationLevel === 'other' && (
        <FollowupTextField
          id="education-custom-input"
          label="Describe your current learning path"
          optionalTag="Optional"
          value={profile.educationCustom}
          placeholder="e.g., Self-taught curriculum, bootcamp, gap year research"
          maxLength={MAX_FOLLOWUP_TEXT_LENGTH}
          onChange={(value) =>
            onChangeProfile((prev) => ({
              ...prev,
              educationCustom: value,
            }))
          }
          onRequestAdvance={onRequestAdvance}
        />
      )}
    </StepFieldset>
  );
}

export function AcademicDisciplineStep({
  stepIndex,
  profile,
  validationError,
  onChangeProfile,
  onRequestAdvance,
}: OnboardingStepProps) {
  const disciplineChoices = getDisciplineChoices(profile.educationLevel);
  const { errorId } = getStepAriaIds(stepIndex, validationError);
  const radioOptions = disciplineChoices.map((choice) => ({
    value: choice.category,
    label: choice.label,
    hint: choice.hint,
  }));

  const selectDiscipline = (category: typeof profile.academicDiscipline.category, label: string) => {
    onChangeProfile((prev) => ({
      ...prev,
      academicDiscipline: {
        ...prev.academicDiscipline,
        category,
        label,
      },
    }));
  };

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="What is your academic discipline?"
      subtitle="Choose your broad field, or enter your exact major or custom discipline below."
      validationError={validationError}
      onNumericShortcut={(optionIndex) => {
        const choice = disciplineChoices[optionIndex];
        if (choice) selectDiscipline(choice.category, choice.label);
      }}
    >
      <SingleChoiceOptionList
        name="academicDiscipline"
        options={radioOptions}
        selectedValue={profile.academicDiscipline.category}
        layout="grid"
        compact
        onSelect={(option) => selectDiscipline(option.value, option.label)}
        onRequestAdvance={onRequestAdvance}
      />

      <FollowupTextField
        id="discipline-custom-input"
        label="Specific specialization or custom discipline"
        optionalTag="Optional if a field is selected"
        value={profile.academicDiscipline.customInput}
        errorId={errorId}
        hasValidationError={Boolean(validationError)}
        placeholder="e.g., Aerospace Engineering, Behavioral Economics, Biotechnology"
        maxLength={MAX_FOLLOWUP_TEXT_LENGTH}
        onChange={(value) =>
          onChangeProfile((prev) => ({
            ...prev,
            academicDiscipline: {
              ...prev.academicDiscipline,
              customInput: value,
            },
          }))
        }
        onRequestAdvance={onRequestAdvance}
      />
    </StepFieldset>
  );
}

export function AcademicStageStep({
  stepIndex,
  profile,
  validationError,
  onChangeProfile,
  onRequestAdvance,
}: OnboardingStepProps) {
  const stageOptions = getAcademicStageOptions(profile.educationLevel);
  const subtitle =
    profile.educationLevel === 'other'
      ? 'Pick the stage that feels closest, or skip if it does not apply.'
      : 'This helps pace guidance around your upcoming academic milestones.';

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="Where are you in your academic journey?"
      subtitle={subtitle}
      validationError={validationError}
      onNumericShortcut={(optionIndex) => {
        const stage = stageOptions[optionIndex];
        if (stage) {
          onChangeProfile((prev) => ({ ...prev, academicStage: stage.value }));
        }
      }}
    >
      <SingleChoiceOptionList
        name="academicStage"
        options={stageOptions}
        selectedValue={profile.academicStage}
        onSelect={(option) =>
          onChangeProfile((prev) => ({ ...prev, academicStage: option.value }))
        }
        onRequestAdvance={onRequestAdvance}
      />
    </StepFieldset>
  );
}
