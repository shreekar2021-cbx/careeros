import {
  INTEREST_SUGGESTIONS,
  getSkillSuggestions,
} from '../../../data/onboardingConfig';
import { toggleTagCaseInsensitive } from '../../../utils/profileTransitions';
import {
  MAX_SKILLS_DESCRIPTION_LENGTH,
  commitPendingInterest,
  commitPendingSkill,
  type OnboardingStepProps,
} from '../onboardingHelpers';
import { StepFieldset, TagSelectionGrid } from '../onboardingPrimitives';

export function InterestsStep({
  stepIndex,
  profile,
  pendingInputs,
  validationError,
  onChangeProfile,
  onChangePendingInput,
}: OnboardingStepProps) {
  const handleAddInterest = () => {
    onChangeProfile((prev) => commitPendingInterest(prev, pendingInputs.interest).profile);
    onChangePendingInput('interest', '');
  };

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="What interests you most?"
      subtitle="Select everything that sparks curiosity — across any field, beyond your current major."
      validationError={validationError}
    >
      <TagSelectionGrid
        suggestions={INTEREST_SUGGESTIONS}
        isSuggestionSelected={(interest) => profile.interests.selected.includes(interest)}
        onToggleSuggestion={(interest) =>
          onChangeProfile((prev) => ({
            ...prev,
            interests: {
              ...prev.interests,
              selected: toggleTagCaseInsensitive(prev.interests.selected, interest),
            },
          }))
        }
        customItems={profile.interests.custom}
        getRemoveLabel={(item) => `Remove custom interest ${item}`}
        onRemoveCustom={(customItem) =>
          onChangeProfile((prev) => ({
            ...prev,
            interests: {
              ...prev.interests,
              custom: prev.interests.custom.filter((item) => item !== customItem),
            },
          }))
        }
        inputId="custom-interest-input"
        inputSrLabel="Add custom interest"
        pendingValue={pendingInputs.interest}
        placeholder="Add a custom interest (e.g., Robotics, Film Sound, Neuroethics)"
        onChangePending={(value) => onChangePendingInput('interest', value)}
        onAddPending={handleAddInterest}
      />
    </StepFieldset>
  );
}

export function SkillsStep({
  stepIndex,
  profile,
  pendingInputs,
  validationError,
  onChangeProfile,
  onChangePendingInput,
}: OnboardingStepProps) {
  const suggestedSkills = getSkillSuggestions(profile.academicDiscipline.category);
  const customSkills = profile.skills.selected.filter(
    (item) => !suggestedSkills.includes(item),
  );

  const handleAddCustomSkill = () => {
    onChangeProfile((prev) => commitPendingSkill(prev, pendingInputs.skill).profile);
    onChangePendingInput('skill', '');
  };

  return (
    <StepFieldset
      stepIndex={stepIndex}
      title="What are your existing skills?"
      subtitle="Select skills you already feel comfortable with, describe your experience, or mark yourself as a complete beginner."
      validationError={validationError}
    >
      <label
        className={`q-row q-row--beginner${
          profile.skills.isBeginner ? ' q-row--selected' : ''
        }`}
      >
        <input
          type="checkbox"
          checked={profile.skills.isBeginner}
          onChange={(event) => {
            const nextBeginner = event.target.checked;
            onChangeProfile((prev) => ({
              ...prev,
              skills: {
                ...prev.skills,
                // Reversible toggle: preserve prior selected skills in case user unchecks
                isBeginner: nextBeginner,
              },
            }));
          }}
          className="sr-only"
        />
        <span className="q-row__body">
          <span className="q-row__label">I am a complete beginner</span>
          <span className="q-row__hint">
            No prior specialized skills yet — starting from the fundamentals
          </span>
        </span>
        <span className="q-row__indicator q-row__indicator--box" aria-hidden="true" />
      </label>

      <TagSelectionGrid
        suggestions={suggestedSkills}
        isSuggestionSelected={(skill) =>
          !profile.skills.isBeginner && profile.skills.selected.includes(skill)
        }
        onToggleSuggestion={(skill) =>
          onChangeProfile((prev) => ({
            ...prev,
            skills: {
              ...prev.skills,
              isBeginner: false,
              selected: prev.skills.isBeginner
                ? prev.skills.selected.includes(skill)
                  ? prev.skills.selected
                  : [...prev.skills.selected, skill]
                : toggleTagCaseInsensitive(prev.skills.selected, skill),
            },
          }))
        }
        customItems={customSkills}
        showCustomItems={!profile.skills.isBeginner}
        getRemoveLabel={(item) => `Remove skill ${item}`}
        onRemoveCustom={(customSkill) =>
          onChangeProfile((prev) => ({
            ...prev,
            skills: {
              ...prev.skills,
              selected: prev.skills.selected.filter((item) => item !== customSkill),
            },
          }))
        }
        inputId="custom-skill-input"
        inputSrLabel="Add another skill"
        pendingValue={pendingInputs.skill}
        placeholder="Add another skill or tool (e.g., Figma, SQL, Lab Microscopy)"
        onChangePending={(value) => onChangePendingInput('skill', value)}
        onAddPending={handleAddCustomSkill}
      />

      <div className="q-followup">
        <label htmlFor="skills-description" className="q-input-label">
          Describe your abilities or projects in your own words{' '}
          <span className="q-optional-tag">Optional</span>
        </label>
        <textarea
          id="skills-description"
          className="q-textarea"
          rows={2}
          value={profile.skills.description}
          onChange={(event) =>
            onChangeProfile((prev) => ({
              ...prev,
              skills: {
                ...prev.skills,
                description: event.target.value,
              },
            }))
          }
          placeholder="e.g., Comfortable analyzing datasets, led a student publication, or starting fresh"
          maxLength={MAX_SKILLS_DESCRIPTION_LENGTH}
        />
      </div>
    </StepFieldset>
  );
}
