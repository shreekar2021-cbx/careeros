import { describe, expect, test } from 'vitest';
import { createEmptyPersonalProfile } from '../../../src/storage/profileStorage';
import { addCanonicalCombinedTag, addCanonicalSplitTag, applyEducationLevelChange, toggleTagCaseInsensitive } from '../../../src/utils/profileTransitions';
import { findFirstInvalidStep, getAllInterests, getAllPriorities, validateStep } from '../../../src/utils/profileValidation';
import type { StudentProfile } from '../../../src/types/studentProfile';
import { personalProfile } from './fixtures';

describe('onboarding requirements', () => {
  const invalidAnswers: Array<[number, (profile: StudentProfile) => StudentProfile, RegExp]> = [
    [0, (p) => ({ ...p, educationLevel: null }), /education level/],
    [1, (p) => ({ ...p, academicDiscipline: { category: null, label: '', customInput: ' ' } }), /academic discipline/],
    [2, (p) => ({ ...p, academicStage: 'Class 9' }), /academic journey/],
    [3, (p) => ({ ...p, interests: { selected: [], custom: [' '] } }), /at least one interest/],
    [4, (p) => ({ ...p, skills: { isBeginner: false, selected: [' '], description: '' } }), /existing skills/],
    [5, (p) => ({ ...p, careerAspirations: { ...p.careerAspirations, clarity: null } }), /career clarity/],
    [5, (p) => ({ ...p, careerAspirations: { ...p.careerAspirations, clarity: 'specific_goal', targetRole: ' ' } }), /specific career goal/],
    [5, (p) => ({ ...p, careerAspirations: { ...p.careerAspirations, clarity: 'few_ideas', candidateIdeas: '' } }), /career ideas/],
    [6, (p) => ({ ...p, learningTime: null }), /dedicate to learning/],
    [7, (p) => ({ ...p, careerPriorities: { selected: [], custom: [' '] } }), /career priority/],
  ];

  test.each(invalidAnswers)('rejects missing or incompatible answers at step %i', (step, withInvalidAnswer, message) => {
    const profile = withInvalidAnswer(personalProfile());
    expect(validateStep(step, profile)).toMatch(message);
    expect(findFirstInvalidStep(profile)).toBe(step);
  });

  test('accepts a complete profile and identifies the first missing answer on a new draft', () => {
    expect(findFirstInvalidStep(personalProfile())).toBeNull();
    expect(findFirstInvalidStep(createEmptyPersonalProfile())).toBe(0);
  });

  test('accepts a custom discipline, alternative education with no stage, and a beginner skill choice', () => {
    const profile = personalProfile();
    expect(findFirstInvalidStep({
      ...profile,
      educationLevel: 'other',
      academicStage: null,
      academicDiscipline: { category: null, label: '', customInput: ' Media Arts ' },
      skills: { isBeginner: true, selected: [], description: '' },
    })).toBeNull();
  });

  test('accepts written skills, open exploration and a free-form career idea', () => {
    const profile = personalProfile();
    const skills = { isBeginner: false, selected: [], description: 'Community reporting' };
    const aspirations = { ...profile.careerAspirations, clarity: 'few_ideas' as const, candidateIdeas: 'Journalism and design' };
    expect(validateStep(4, { ...profile, skills })).toBeNull();
    expect(validateStep(5, { ...profile, careerAspirations: aspirations })).toBeNull();
    expect(validateStep(5, { ...profile, careerAspirations: { ...aspirations, clarity: 'explore_options', candidateIdeas: '' } })).toBeNull();
  });

  test('trims meaningful custom topics before showing the profile', () => {
    const profile = personalProfile();
    expect(getAllInterests({ ...profile, interests: { selected: [' Robotics '], custom: [' ', ' Design '] } })).toEqual(['Robotics', 'Design']);
    expect(getAllPriorities({ ...profile, careerPriorities: { selected: [' Impact '], custom: [' ', ' Balance '] } })).toEqual(['Impact', 'Balance']);
  });
});

describe('onboarding transitions', () => {
  test('clears an invalid academic stage and updates the matching discipline when education changes', () => {
    const before = { ...personalProfile(), academicStage: '3rd Year', educationCustom: 'Old description' };
    const after = applyEducationLevelChange(before, 'school');
    expect(after.academicStage).toBeNull();
    expect(after.educationCustom).toBe('');
    expect(after.academicDiscipline).toMatchObject({ category: 'engineering', label: 'Technology & Computing' });
    expect(before.academicStage).toBe('3rd Year');
  });

  test('retains a compatible stage while letting the student describe an alternative education path', () => {
    const before = { ...personalProfile(), educationLevel: 'other' as const, educationCustom: 'Self-study', academicStage: 'Early exploration' };
    expect(applyEducationLevelChange(before, 'other')).toMatchObject({ educationCustom: 'Self-study', academicStage: 'Early exploration' });
  });

  test('adds and removes selected tags case-insensitively without accepting empty values', () => {
    expect(toggleTagCaseInsensitive(['Python'], ' PYTHON ')).toEqual([]);
    expect(toggleTagCaseInsensitive([], ' Python ')).toEqual(['Python']);
    expect(toggleTagCaseInsensitive(['Python'], ' ')).toEqual(['Python']);
  });

  test('normalizes suggested tags and preserves separate custom inputs without duplicate entries', () => {
    expect(addCanonicalSplitTag([], [], ['Data Science'], ' data science ')).toMatchObject({ selected: ['Data Science'], custom: [], changed: true });
    expect(addCanonicalSplitTag(['Data Science'], [], ['Data Science'], 'DATA SCIENCE')).toMatchObject({ changed: false });
    expect(addCanonicalSplitTag([], [], [], ' Robotics ')).toMatchObject({ selected: [], custom: ['Robotics'], changed: true });
    expect(addCanonicalSplitTag([], ['Robotics'], [], 'robotics')).toMatchObject({ changed: false });
    expect(addCanonicalSplitTag([], [], [], ' ')).toMatchObject({ changed: false });
  });

  test('canonicalizes combined skill tags and keeps case-insensitive duplicates out', () => {
    expect(addCanonicalCombinedTag([], ['SQL'], ' sql ')).toEqual({ selected: ['SQL'], changed: true });
    expect(addCanonicalCombinedTag(['SQL'], ['SQL'], 'sql')).toEqual({ selected: ['SQL'], changed: false });
    expect(addCanonicalCombinedTag([], [], '  ')).toEqual({ selected: [], changed: false });
    expect(addCanonicalCombinedTag(['SQL'], ['SQL'], ' Wireframes ')).toEqual({ selected: ['SQL', 'Wireframes'], changed: true });
  });
});
