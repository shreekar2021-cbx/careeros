import type { ComponentType } from 'react';
import type { OnboardingStepProps } from './onboardingHelpers';
import {
  AcademicDisciplineStep,
  AcademicStageStep,
  EducationLevelStep,
} from './steps/AcademicBackgroundSteps';
import {
  CareerAspirationsStep,
  CareerPrioritiesStep,
  LearningTimeStep,
} from './steps/AspirationsPaceSteps';
import { InterestsStep, SkillsStep } from './steps/InterestsSkillsSteps';

export {
  commitPendingInterest,
  commitPendingPriority,
  commitPendingSkill,
  type PendingCustomInputs,
} from './onboardingHelpers';

const ONBOARDING_STEP_COMPONENTS: readonly ComponentType<OnboardingStepProps>[] = [
  EducationLevelStep,
  AcademicDisciplineStep,
  AcademicStageStep,
  InterestsStep,
  SkillsStep,
  CareerAspirationsStep,
  LearningTimeStep,
  CareerPrioritiesStep,
];

export function OnboardingStepContent(props: OnboardingStepProps) {
  const safeIndex = Math.min(
    Math.max(props.stepIndex, 0),
    ONBOARDING_STEP_COMPONENTS.length - 1,
  );
  const StepComponent = ONBOARDING_STEP_COMPONENTS[safeIndex];
  return <StepComponent {...props} />;
}
