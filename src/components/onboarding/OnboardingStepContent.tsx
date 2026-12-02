import { useRef, type KeyboardEvent } from 'react';
import {
  CAREER_CLARITY_OPTIONS,
  CAREER_PRIORITY_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  INTEREST_SUGGESTIONS,
  LEARNING_TIME_OPTIONS,
  getAcademicStageOptions,
  getDisciplineChoices,
  getSkillSuggestions,
} from '../../data/onboardingConfig';
import type {
  CareerClarity,
  DisciplineCategory,
  LearningTimeOption,
  StudentProfile,
} from '../../types/studentProfile';
import {
  addCanonicalCombinedTag,
  addCanonicalSplitTag,
  applyEducationLevelChange,
  toggleTagCaseInsensitive,
} from '../../utils/profileTransitions';

export interface PendingCustomInputs {
  interest: string;
  skill: string;
  priority: string;
}

interface OnboardingStepContentProps {
  stepIndex: number;
  profile: StudentProfile;
  pendingInputs: PendingCustomInputs;
  validationError: string | null;
  onChangeProfile: (updater: (prev: StudentProfile) => StudentProfile) => void;
  onChangePendingInput: (field: keyof PendingCustomInputs, value: string) => void;
  onRequestAdvance: () => void;
}

export function commitPendingInterest(
  prev: StudentProfile,
  rawValue: string,
): { profile: StudentProfile; committed: boolean } {
  const result = addCanonicalSplitTag(
    prev.interests.selected,
    prev.interests.custom,
    INTEREST_SUGGESTIONS,
    rawValue,
  );
  if (!result.changed) return { profile: prev, committed: false };
  return {
    profile: {
      ...prev,
      interests: {
        selected: result.selected,
        custom: result.custom,
      },
    },
    committed: true,
  };
}

export function commitPendingSkill(
  prev: StudentProfile,
  rawValue: string,
): { profile: StudentProfile; committed: boolean } {
  const suggestions = getSkillSuggestions(prev.academicDiscipline.category);
  const result = addCanonicalCombinedTag(prev.skills.selected, suggestions, rawValue);
  if (!result.changed && !rawValue.trim()) {
    return { profile: prev, committed: false };
  }
  return {
    profile: {
      ...prev,
      skills: {
        ...prev.skills,
        isBeginner: false,
        selected: result.selected,
      },
    },
    committed: true,
  };
}

export function commitPendingPriority(
  prev: StudentProfile,
  rawValue: string,
): { profile: StudentProfile; committed: boolean } {
  const result = addCanonicalSplitTag(
    prev.careerPriorities.selected,
    prev.careerPriorities.custom,
    CAREER_PRIORITY_OPTIONS,
    rawValue,
  );
  if (!result.changed) return { profile: prev, committed: false };
  return {
    profile: {
      ...prev,
      careerPriorities: {
        selected: result.selected,
        custom: result.custom,
      },
    },
    committed: true,
  };
}

export function OnboardingStepContent({
  stepIndex,
  profile,
  pendingInputs,
  validationError,
  onChangeProfile,
  onChangePendingInput,
  onRequestAdvance,
}: OnboardingStepContentProps) {
  const customInterestInputRef = useRef<HTMLInputElement | null>(null);
  const customSkillInputRef = useRef<HTMLInputElement | null>(null);
  const customPriorityInputRef = useRef<HTMLInputElement | null>(null);

  const errorId = `onboarding-step-${stepIndex}-error`;
  const subtitleId = `onboarding-step-${stepIndex}-subtitle`;

  const handleSingleKeyAdvance = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      onRequestAdvance();
    }
  };

  const handleFieldsetKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    // Restrict 1-9 numeric shortcuts strictly to single-select questions when not typing in text fields
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') {
      const inputType = (target as HTMLInputElement).type;
      if (inputType !== 'radio' && inputType !== 'checkbox') {
        return;
      }
    }

    const num = Number.parseInt(event.key, 10);
    if (Number.isNaN(num) || num < 1 || num > 9) return;
    const optionIndex = num - 1;

    if (stepIndex === 0) {
      const opt = EDUCATION_LEVEL_OPTIONS[optionIndex];
      if (opt) {
        event.preventDefault();
        onChangeProfile((prev) => applyEducationLevelChange(prev, opt.value));
      }
    } else if (stepIndex === 1) {
      const choices = getDisciplineChoices(profile.educationLevel);
      const choice = choices[optionIndex];
      if (choice) {
        event.preventDefault();
        onChangeProfile((prev) => ({
          ...prev,
          academicDiscipline: {
            ...prev.academicDiscipline,
            category: choice.category,
            label: choice.label,
          },
        }));
      }
    } else if (stepIndex === 2) {
      const stages = getAcademicStageOptions(profile.educationLevel);
      const stage = stages[optionIndex];
      if (stage) {
        event.preventDefault();
        onChangeProfile((prev) => ({
          ...prev,
          academicStage: stage.value,
        }));
      }
    } else if (stepIndex === 5) {
      const opt = CAREER_CLARITY_OPTIONS[optionIndex];
      if (opt) {
        event.preventDefault();
        onChangeProfile((prev) => ({
          ...prev,
          careerAspirations: {
            ...prev.careerAspirations,
            clarity: opt.value,
          },
        }));
      }
    } else if (stepIndex === 6) {
      const opt = LEARNING_TIME_OPTIONS[optionIndex];
      if (opt) {
        event.preventDefault();
        onChangeProfile((prev) => ({
          ...prev,
          learningTime: opt.value,
        }));
      }
    }
  };

  const handleDisciplineSelect = (category: DisciplineCategory, label: string) => {
    onChangeProfile((prev) => ({
      ...prev,
      academicDiscipline: {
        ...prev.academicDiscipline,
        category,
        label,
      },
    }));
  };

  const handleAddInterest = () => {
    onChangeProfile((prev) => commitPendingInterest(prev, pendingInputs.interest).profile);
    onChangePendingInput('interest', '');
  };

  const handleAddCustomSkill = () => {
    onChangeProfile((prev) => commitPendingSkill(prev, pendingInputs.skill).profile);
    onChangePendingInput('skill', '');
  };

  const handleAddPriority = () => {
    onChangeProfile((prev) => commitPendingPriority(prev, pendingInputs.priority).profile);
    onChangePendingInput('priority', '');
  };

  const describedBy = validationError ? `${subtitleId} ${errorId}` : subtitleId;

  if (stepIndex === 0) {
    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
        onKeyDown={handleFieldsetKeyDown}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            What are you currently studying?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          Select the stage that best describes your current education level.
        </p>

        <div className="q-option-list">
          {EDUCATION_LEVEL_OPTIONS.map((option, index) => {
            const checked = profile.educationLevel === option.value;
            return (
              <label
                key={option.value}
                className={`q-row q-row--compact${checked ? ' q-row--selected' : ''}`}
              >
                <input
                  type="radio"
                  name="educationLevel"
                  value={option.value}
                  checked={checked}
                  onChange={() =>
                    onChangeProfile((prev) => applyEducationLevelChange(prev, option.value))
                  }
                  onKeyDown={handleSingleKeyAdvance}
                  className="sr-only"
                />
                <span className="q-row__index">{index + 1}</span>
                <span className="q-row__body q-row__body--inline">
                  <span className="q-row__label">{option.label}</span>
                  {option.hint && <span className="q-row__hint">{option.hint}</span>}
                </span>
                <span className="q-row__indicator" aria-hidden="true" />
              </label>
            );
          })}
        </div>

        {profile.educationLevel === 'other' && (
          <div className="q-followup">
            <label htmlFor="education-custom-input" className="q-input-label">
              Describe your current learning path{' '}
              <span className="q-optional-tag">Optional</span>
            </label>
            <input
              id="education-custom-input"
              type="text"
              className="q-input"
              value={profile.educationCustom}
              onChange={(event) =>
                onChangeProfile((prev) => ({
                  ...prev,
                  educationCustom: event.target.value,
                }))
              }
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                  event.preventDefault();
                  onRequestAdvance();
                }
              }}
              placeholder="e.g., Self-taught curriculum, bootcamp, gap year research"
              maxLength={100}
            />
          </div>
        )}

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  if (stepIndex === 1) {
    const disciplineChoices = getDisciplineChoices(profile.educationLevel);
    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
        onKeyDown={handleFieldsetKeyDown}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            What is your academic discipline?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          Choose your broad field, or enter your exact major or custom discipline below.
        </p>

        <div className="q-option-grid">
          {disciplineChoices.map((choice, index) => {
            const checked = profile.academicDiscipline.category === choice.category;
            return (
              <label
                key={choice.category}
                className={`q-row q-row--compact${checked ? ' q-row--selected' : ''}`}
              >
                <input
                  type="radio"
                  name="academicDiscipline"
                  value={choice.category}
                  checked={checked}
                  onChange={() => handleDisciplineSelect(choice.category, choice.label)}
                  onKeyDown={handleSingleKeyAdvance}
                  className="sr-only"
                />
                <span className="q-row__index">{index + 1}</span>
                <span className="q-row__body">
                  <span className="q-row__label">{choice.label}</span>
                </span>
                <span className="q-row__indicator" aria-hidden="true" />
              </label>
            );
          })}
        </div>

        <div className="q-followup">
          <label htmlFor="discipline-custom-input" className="q-input-label">
            Specific specialization or custom discipline{' '}
            <span className="q-optional-tag">Optional if a field is selected</span>
          </label>
          <input
            id="discipline-custom-input"
            type="text"
            className="q-input"
            value={profile.academicDiscipline.customInput}
            aria-describedby={validationError ? errorId : undefined}
            aria-invalid={Boolean(validationError)}
            onChange={(event) => {
              const value = event.target.value;
              onChangeProfile((prev) => ({
                ...prev,
                academicDiscipline: {
                  ...prev.academicDiscipline,
                  customInput: value,
                },
              }));
            }}
            onKeyDown={(event) => {
              if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                event.preventDefault();
                onRequestAdvance();
              }
            }}
            placeholder="e.g., Aerospace Engineering, Behavioral Economics, Biotechnology"
            maxLength={100}
          />
        </div>

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  if (stepIndex === 2) {
    const stageOptions = getAcademicStageOptions(profile.educationLevel);
    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
        onKeyDown={handleFieldsetKeyDown}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            Where are you in your academic journey?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          {profile.educationLevel === 'other'
            ? 'Pick the stage that feels closest, or skip if it does not apply.'
            : 'This helps pace guidance around your upcoming academic milestones.'}
        </p>

        <div className="q-option-list">
          {stageOptions.map((option, index) => {
            const checked = profile.academicStage === option.value;
            return (
              <label
                key={option.value}
                className={`q-row${checked ? ' q-row--selected' : ''}`}
              >
                <input
                  type="radio"
                  name="academicStage"
                  value={option.value}
                  checked={checked}
                  onChange={() =>
                    onChangeProfile((prev) => ({
                      ...prev,
                      academicStage: option.value,
                    }))
                  }
                  onKeyDown={handleSingleKeyAdvance}
                  className="sr-only"
                />
                <span className="q-row__index">{index + 1}</span>
                <span className="q-row__body">
                  <span className="q-row__label">{option.label}</span>
                </span>
                <span className="q-row__indicator" aria-hidden="true" />
              </label>
            );
          })}
        </div>

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  if (stepIndex === 3) {
    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            What interests you most?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          Select everything that sparks curiosity — across any field, beyond your current major.
        </p>

        <div className="q-tag-grid">
          {INTEREST_SUGGESTIONS.map((interest) => {
            const checked = profile.interests.selected.includes(interest);
            return (
              <label
                key={interest}
                className={`q-tag${checked ? ' q-tag--selected' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChangeProfile((prev) => ({
                      ...prev,
                      interests: {
                        ...prev.interests,
                        selected: toggleTagCaseInsensitive(
                          prev.interests.selected,
                          interest,
                        ),
                      },
                    }))
                  }
                  className="sr-only"
                />
                <span className="q-tag__check" aria-hidden="true" />
                <span className="q-tag__text">{interest}</span>
              </label>
            );
          })}

          {profile.interests.custom.map((customItem) => (
            <button
              key={customItem}
              type="button"
              className="q-tag q-tag--selected q-tag--custom"
              onClick={() => {
                onChangeProfile((prev) => ({
                  ...prev,
                  interests: {
                    ...prev.interests,
                    custom: prev.interests.custom.filter((item) => item !== customItem),
                  },
                }));
                customInterestInputRef.current?.focus();
              }}
              aria-label={`Remove custom interest ${customItem}`}
            >
              <span className="q-tag__check" aria-hidden="true" />
              <span className="q-tag__text">{customItem}</span>
              <span className="q-tag__remove" aria-hidden="true">
                ×
              </span>
            </button>
          ))}
        </div>

        <div className="q-add-row">
          <label htmlFor="custom-interest-input" className="sr-only">
            Add custom interest
          </label>
          <input
            ref={customInterestInputRef}
            id="custom-interest-input"
            type="text"
            className="q-input"
            value={pendingInputs.interest}
            onChange={(event) => onChangePendingInput('interest', event.target.value)}
            onKeyDown={(event) => {
              if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                event.preventDefault();
                handleAddInterest();
              }
            }}
            placeholder="Add a custom interest (e.g., Robotics, Film Sound, Neuroethics)"
            maxLength={60}
          />
          <button
            type="button"
            className="q-add-button"
            onClick={handleAddInterest}
            disabled={pendingInputs.interest.trim().length === 0}
          >
            Add
          </button>
        </div>

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  if (stepIndex === 4) {
    const suggestedSkills = getSkillSuggestions(profile.academicDiscipline.category);
    const customSkills = profile.skills.selected.filter(
      (item) => !suggestedSkills.includes(item),
    );

    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            What are your existing skills?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          Select skills you already feel comfortable with, describe your experience, or mark yourself as a complete beginner.
        </p>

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

        <div className="q-tag-grid">
          {suggestedSkills.map((skill) => {
            const checked =
              !profile.skills.isBeginner && profile.skills.selected.includes(skill);
            return (
              <label
                key={skill}
                className={`q-tag${checked ? ' q-tag--selected' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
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
                  className="sr-only"
                />
                <span className="q-tag__check" aria-hidden="true" />
                <span className="q-tag__text">{skill}</span>
              </label>
            );
          })}

          {!profile.skills.isBeginner &&
            customSkills.map((customSkill) => (
              <button
                key={customSkill}
                type="button"
                className="q-tag q-tag--selected q-tag--custom"
                onClick={() => {
                  onChangeProfile((prev) => ({
                    ...prev,
                    skills: {
                      ...prev.skills,
                      selected: prev.skills.selected.filter((item) => item !== customSkill),
                    },
                  }));
                  customSkillInputRef.current?.focus();
                }}
                aria-label={`Remove skill ${customSkill}`}
              >
                <span className="q-tag__check" aria-hidden="true" />
                <span className="q-tag__text">{customSkill}</span>
                <span className="q-tag__remove" aria-hidden="true">
                  ×
                </span>
              </button>
            ))}
        </div>

        <div className="q-add-row">
          <label htmlFor="custom-skill-input" className="sr-only">
            Add another skill
          </label>
          <input
            ref={customSkillInputRef}
            id="custom-skill-input"
            type="text"
            className="q-input"
            value={pendingInputs.skill}
            onChange={(event) => onChangePendingInput('skill', event.target.value)}
            onKeyDown={(event) => {
              if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                event.preventDefault();
                handleAddCustomSkill();
              }
            }}
            placeholder="Add another skill or tool (e.g., Figma, SQL, Lab Microscopy)"
            maxLength={60}
          />
          <button
            type="button"
            className="q-add-button"
            onClick={handleAddCustomSkill}
            disabled={pendingInputs.skill.trim().length === 0}
          >
            Add
          </button>
        </div>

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
            maxLength={280}
          />
        </div>

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  if (stepIndex === 5) {
    const clarity = profile.careerAspirations.clarity;

    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
        onKeyDown={handleFieldsetKeyDown}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            Do you have a career in mind?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          Be as specific or open-ended as you feel right now.
        </p>

        <div className="q-option-list">
          {CAREER_CLARITY_OPTIONS.map((option, index) => {
            const checked = clarity === option.value;
            return (
              <label
                key={option.value}
                className={`q-row${checked ? ' q-row--selected' : ''}`}
              >
                <input
                  type="radio"
                  name="careerClarity"
                  value={option.value}
                  checked={checked}
                  onChange={() =>
                    onChangeProfile((prev) => ({
                      ...prev,
                      careerAspirations: {
                        ...prev.careerAspirations,
                        clarity: option.value as CareerClarity,
                      },
                    }))
                  }
                  onKeyDown={handleSingleKeyAdvance}
                  className="sr-only"
                />
                <span className="q-row__index">{index + 1}</span>
                <span className="q-row__body">
                  <span className="q-row__label">{option.label}</span>
                  {option.hint && <span className="q-row__hint">{option.hint}</span>}
                </span>
                <span className="q-row__indicator" aria-hidden="true" />
              </label>
            );
          })}
        </div>

        {clarity === 'specific_goal' && (
          <div className="q-followup">
            <label htmlFor="career-target-role" className="q-input-label">
              Which role or career path are you aiming for?
            </label>
            <input
              id="career-target-role"
              type="text"
              className="q-input"
              value={profile.careerAspirations.targetRole}
              aria-describedby={validationError ? errorId : undefined}
              aria-invalid={Boolean(validationError)}
              onChange={(event) =>
                onChangeProfile((prev) => ({
                  ...prev,
                  careerAspirations: {
                    ...prev.careerAspirations,
                    targetRole: event.target.value,
                  },
                }))
              }
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                  event.preventDefault();
                  onRequestAdvance();
                }
              }}
              placeholder="e.g., Machine Learning Engineer, Clinical Neurologist, Product Designer"
              maxLength={120}
            />
          </div>
        )}

        {clarity === 'few_ideas' && (
          <div className="q-followup">
            <label htmlFor="career-ideas-input" className="q-input-label">
              Which 2–3 career directions are you considering?
            </label>
            <input
              id="career-ideas-input"
              type="text"
              className="q-input"
              value={profile.careerAspirations.candidateIdeas}
              aria-describedby={validationError ? errorId : undefined}
              aria-invalid={Boolean(validationError)}
              onChange={(event) =>
                onChangeProfile((prev) => ({
                  ...prev,
                  careerAspirations: {
                    ...prev.careerAspirations,
                    candidateIdeas: event.target.value,
                  },
                }))
              }
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                  event.preventDefault();
                  onRequestAdvance();
                }
              }}
              placeholder="e.g., Product Management, Quantitative Finance, UX Research"
              maxLength={160}
            />
          </div>
        )}

        {(clarity === 'explore_options' || clarity === 'completely_undecided') && (
          <div className="q-followup">
            <label htmlFor="career-explore-input" className="q-input-label">
              {clarity === 'explore_options'
                ? 'Any industries, environments, or work styles you want to look into?'
                : 'Anything you definitely want to lean toward or rule out?'}{' '}
              <span className="q-optional-tag">Optional</span>
            </label>
            <input
              id="career-explore-input"
              type="text"
              className="q-input"
              value={profile.careerAspirations.explorationFocus}
              onChange={(event) =>
                onChangeProfile((prev) => ({
                  ...prev,
                  careerAspirations: {
                    ...prev.careerAspirations,
                    explorationFocus: event.target.value,
                  },
                }))
              }
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && event.key === 'Enter') {
                  event.preventDefault();
                  onRequestAdvance();
                }
              }}
              placeholder="e.g., Research-heavy environments, remote product teams, public impact"
              maxLength={160}
            />
          </div>
        )}

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  if (stepIndex === 6) {
    return (
      <fieldset
        className="q-fieldset"
        aria-describedby={describedBy}
        aria-invalid={Boolean(validationError)}
        onKeyDown={handleFieldsetKeyDown}
      >
        <legend className="q-legend">
          <h1
            id="onboarding-question-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="q-title"
          >
            How much time can you dedicate to learning?
          </h1>
        </legend>
        <p id={subtitleId} className="q-subtitle">
          Choose a realistic pace you can sustain alongside your existing schedule.
        </p>

        <div className="q-option-list">
          {LEARNING_TIME_OPTIONS.map((option, index) => {
            const checked = profile.learningTime === option.value;
            return (
              <label
                key={option.value}
                className={`q-row${checked ? ' q-row--selected' : ''}`}
              >
                <input
                  type="radio"
                  name="learningTime"
                  value={option.value}
                  checked={checked}
                  onChange={() =>
                    onChangeProfile((prev) => ({
                      ...prev,
                      learningTime: option.value as LearningTimeOption,
                    }))
                  }
                  onKeyDown={handleSingleKeyAdvance}
                  className="sr-only"
                />
                <span className="q-row__index">{index + 1}</span>
                <span className="q-row__body">
                  <span className="q-row__label">{option.label}</span>
                  {option.hint && <span className="q-row__hint">{option.hint}</span>}
                </span>
                <span className="q-row__indicator" aria-hidden="true" />
              </label>
            );
          })}
        </div>

        {validationError && (
          <p id={errorId} className="q-error" role="alert">
            {validationError}
          </p>
        )}
      </fieldset>
    );
  }

  return (
    <fieldset
      className="q-fieldset"
      aria-describedby={describedBy}
      aria-invalid={Boolean(validationError)}
    >
      <legend className="q-legend">
        <h1
          id="onboarding-question-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="q-title"
        >
          What matters most to you in your future career?
        </h1>
      </legend>
      <p id={subtitleId} className="q-subtitle">
        Select all the outcomes and values that matter most to you.
      </p>

      <div className="q-tag-grid">
        {CAREER_PRIORITY_OPTIONS.map((priority) => {
          const checked = profile.careerPriorities.selected.includes(priority);
          return (
            <label
              key={priority}
              className={`q-tag${checked ? ' q-tag--selected' : ''}`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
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
                className="sr-only"
              />
              <span className="q-tag__check" aria-hidden="true" />
              <span className="q-tag__text">{priority}</span>
            </label>
          );
        })}

        {profile.careerPriorities.custom.map((customPriority) => (
          <button
            key={customPriority}
            type="button"
            className="q-tag q-tag--selected q-tag--custom"
            onClick={() => {
              onChangeProfile((prev) => ({
                ...prev,
                careerPriorities: {
                  ...prev.careerPriorities,
                  custom: prev.careerPriorities.custom.filter(
                    (item) => item !== customPriority,
                  ),
                },
              }));
              customPriorityInputRef.current?.focus();
            }}
            aria-label={`Remove custom priority ${customPriority}`}
          >
            <span className="q-tag__check" aria-hidden="true" />
            <span className="q-tag__text">{customPriority}</span>
            <span className="q-tag__remove" aria-hidden="true">
              ×
            </span>
          </button>
        ))}
      </div>

      <div className="q-add-row">
        <label htmlFor="custom-priority-input" className="sr-only">
          Add custom career priority
        </label>
        <input
          ref={customPriorityInputRef}
          id="custom-priority-input"
          type="text"
          className="q-input"
          value={pendingInputs.priority}
          onChange={(event) => onChangePendingInput('priority', event.target.value)}
          onKeyDown={(event) => {
            if (!event.nativeEvent.isComposing && event.key === 'Enter') {
              event.preventDefault();
              handleAddPriority();
            }
          }}
          placeholder="Add a custom priority (e.g., Global mobility, Autonomy, Impact)"
          maxLength={60}
        />
        <button
          type="button"
          className="q-add-button"
          onClick={handleAddPriority}
          disabled={pendingInputs.priority.trim().length === 0}
        >
          Add
        </button>
      </div>

      {validationError && (
        <p id={errorId} className="q-error" role="alert">
          {validationError}
        </p>
      )}
    </fieldset>
  );
}
