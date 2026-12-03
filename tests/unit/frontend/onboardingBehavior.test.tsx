// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  OnboardingStepContent,
  type PendingCustomInputs,
} from '../../../src/components/onboarding/OnboardingStepContent';
import {
  commitPendingForStep,
  computeAdvanceDraft,
  computeBackDraft,
  computeSkipOptionalDraft,
} from '../../../src/components/onboarding/onboardingHelpers';
import { createEmptyPersonalProfile } from '../../../src/storage/profileStorage';
import type { StudentProfile } from '../../../src/types/studentProfile';
import { personalProfile } from './fixtures';

afterEach(cleanup);

function Questionnaire({ index, initial, advance, error = null }: {
  index: number;
  initial: StudentProfile;
  advance: () => void;
  error?: string | null;
}) {
  const [profile, setProfile] = useState(initial);
  const [pending, setPending] = useState<PendingCustomInputs>({ interest: '', skill: '', priority: '' });
  return <OnboardingStepContent
    stepIndex={index}
    profile={profile}
    pendingInputs={pending}
    validationError={error}
    onChangeProfile={setProfile}
    onChangePendingInput={(field, value) => setPending((current) => ({ ...current, [field]: value }))}
    onRequestAdvance={advance}
  />;
}

test('numeric shortcuts select education and Enter requests advancement from an option', () => {
  const advance = vi.fn();
  render(<Questionnaire index={0} initial={createEmptyPersonalProfile()} advance={advance} />);
  const options = screen.getByRole('group');
  const undergraduate = within(options).getByRole<HTMLInputElement>('radio', { name: /Undergraduate/ });
  fireEvent.keyDown(options, { key: '4' });
  expect(undergraduate.checked).toBe(true);
  fireEvent.keyDown(undergraduate, { key: 'Enter' });
  expect(advance).toHaveBeenCalledOnce();
});

test('custom interests can be added and removed without creating duplicate suggestion tags', () => {
  const initial = { ...personalProfile(), interests: { selected: [], custom: [] } };
  render(<Questionnaire index={3} initial={initial} advance={vi.fn()} />);
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: /custom interest/i });
  const add = screen.getByRole('button', { name: /^Add$/ });

  fireEvent.change(input, { target: { value: 'software & product engineering' } });
  fireEvent.click(add);
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Software & Product Engineering' }).checked).toBe(true);
  expect(screen.queryByRole('button', { name: /remove custom interest .*engineering/i })).toBeNull();

  fireEvent.change(input, { target: { value: ' Urban design ' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  const remove = screen.getByRole('button', { name: 'Remove custom interest Urban design' });
  expect(input.value).toBe('');
  fireEvent.click(remove);
  expect(screen.queryByRole('button', { name: 'Remove custom interest Urban design' })).toBeNull();
});

test('typing a number in a custom field preserves the selected option and reports validation accessibly', () => {
  const message = 'Select or enter an academic discipline.';
  render(<Questionnaire index={1} initial={personalProfile()} advance={vi.fn()} error={message} />);
  const input = screen.getByRole('textbox');
  fireEvent.keyDown(input, { key: '2' });
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /Engineering & Computer Science/ }).checked).toBe(true);
  expect(screen.getByRole('alert').textContent).toContain(message);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
});

test('skills beginner toggle is reversible and preserves previously selected skills', () => {
  const initial = {
    ...personalProfile(),
    skills: { isBeginner: false, selected: ['Git & Developer Tools'], description: '' },
  };
  render(<Questionnaire index={4} initial={initial} advance={vi.fn()} />);

  const beginnerCheckbox = screen.getByRole<HTMLInputElement>('checkbox', { name: /complete beginner/i });
  const gitCheckbox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Git & Developer Tools' });
  expect(gitCheckbox.checked).toBe(true);

  fireEvent.click(beginnerCheckbox);
  expect(beginnerCheckbox.checked).toBe(true);
  expect(gitCheckbox.checked).toBe(false);

  fireEvent.click(beginnerCheckbox);
  expect(beginnerCheckbox.checked).toBe(false);
  expect(gitCheckbox.checked).toBe(true);
});

test('career aspirations, learning time shortcuts, and priorities steps update profile cleanly', () => {
  const advance = vi.fn();
  const initial = createEmptyPersonalProfile();
  const { rerender } = render(<Questionnaire index={5} initial={initial} advance={advance} />);
  const group = screen.getByRole('group');
  fireEvent.keyDown(group, { key: '1' });
  const roleInput = screen.getByRole<HTMLInputElement>('textbox', { name: /career path are you aiming for/i });
  fireEvent.change(roleInput, { target: { value: 'Systems Engineer' } });
  fireEvent.keyDown(roleInput, { key: 'Enter' });
  expect(advance).toHaveBeenCalledTimes(1);

  rerender(<Questionnaire index={6} initial={initial} advance={advance} />);
  fireEvent.keyDown(screen.getByRole('group'), { key: '3' });
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /2–3 hours \/ day/i }).checked).toBe(true);

  rerender(<Questionnaire index={7} initial={initial} advance={advance} />);
  const priorityInput = screen.getByRole<HTMLInputElement>('textbox', { name: /custom career priority/i });
  fireEvent.change(priorityInput, { target: { value: 'Global mobility' } });
  fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));
  const removeBtn = screen.getByRole('button', { name: 'Remove custom priority Global mobility' });
  fireEvent.click(removeBtn);
  expect(screen.queryByRole('button', { name: 'Remove custom priority Global mobility' })).toBeNull();
});

test('onboarding draft helpers commit pending tags, advance, return to summary, and skip optional stage', () => {
  const profile = personalProfile();
  const committed = commitPendingForStep(3, profile, { interest: 'Bioinformatics', skill: '', priority: '' });
  expect(committed.clearedField).toBe('interest');
  expect(committed.profile.interests.custom).toContain('Bioinformatics');

  const editingDraft = {
    profile,
    currentStepIndex: 1,
    inSummary: false,
    editingFromSummary: true,
  };
  expect(computeAdvanceDraft(editingDraft, profile)).toMatchObject({
    inSummary: true,
    editingFromSummary: false,
  });
  expect(computeBackDraft(editingDraft).nextDraft).toMatchObject({
    inSummary: true,
    editingFromSummary: false,
  });

  const otherProfile = { ...profile, educationLevel: 'other' as const, academicStage: 'Early exploration' };
  const skipped = computeSkipOptionalDraft({
    profile: otherProfile,
    currentStepIndex: 2,
    inSummary: false,
    editingFromSummary: false,
  });
  expect(skipped).toMatchObject({ currentStepIndex: 3, inSummary: false });
  expect(skipped?.profile.academicStage).toBeNull();
});
