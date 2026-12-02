// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { OnboardingStepContent, type PendingCustomInputs } from '../../../src/components/onboarding/OnboardingStepContent';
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
