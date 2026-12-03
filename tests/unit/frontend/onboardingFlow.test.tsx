// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AuthProvider } from '../../../src/context/AuthContext';
import { OnboardingPage } from '../../../src/pages/OnboardingPage';
import { saveCompletedPersonalProfile, saveOnboardingDraft, createEmptyPersonalProfile } from '../../../src/storage/profileStorage';
import { personalProfile } from './fixtures';

vi.mock('../../../src/lib/authClient', () => ({
  authClient: {
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: vi.fn(async () => {}),
  },
}));

function renderOnboarding(initialEntry = '/onboarding') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/dashboard" element={<div>Navigated to Dashboard</div>} />
          <Route path="/" element={<div>Home Route</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('scrollTo', vi.fn());
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/health')) {
        return Response.json({
          ok: true,
          aiConfigured: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          fallbackAvailable: false,
          authConfigured: true,
          databaseConfigured: true,
        });
      }
      return new Response(null, { status: 401 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('walks through all 8 onboarding steps with custom inputs, summary edit, restart, and completion', async () => {
  renderOnboarding();

  expect(await screen.findByRole('heading', { name: 'What are you currently studying?' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('alert').textContent).toBeTruthy();

  fireEvent.click(screen.getByText('Other'));
  const eduCustom = await screen.findByLabelText(/Describe your current learning path/i);
  fireEvent.change(eduCustom, { target: { value: 'Independent study' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(screen.getByRole('heading', { name: 'What is your academic discipline?' })).toBeTruthy();
  const discCustom = screen.getByLabelText(/Specific specialization or custom discipline/i);
  fireEvent.change(discCustom, { target: { value: 'Computational Biology' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(screen.getByRole('heading', { name: 'Where are you in your academic journey?' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));

  expect(screen.getByRole('heading', { name: 'What interests you most?' })).toBeTruthy();
  const customInterestInput = screen.getByRole('textbox');
  fireEvent.change(customInterestInput, { target: { value: 'Bioinformatics' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(screen.getByRole('heading', { name: 'What are your existing skills?' })).toBeTruthy();
  fireEvent.click(screen.getByText('I am a complete beginner'));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(screen.getByRole('heading', { name: 'Do you have a career in mind?' })).toBeTruthy();
  fireEvent.click(screen.getByText('I have a specific career goal.'));
  const goalInput = await screen.findByLabelText(/Which role or career path are you aiming for/i);
  fireEvent.change(goalInput, { target: { value: 'Biotech Data Engineer' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(screen.getByRole('heading', { name: 'How much time can you dedicate to learning?' })).toBeTruthy();
  fireEvent.click(screen.getByText('45–60 minutes / day'));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(screen.getByRole('heading', { name: 'What matters most to you in your future career?' })).toBeTruthy();
  const priorityInput = screen.getByRole('textbox');
  fireEvent.change(priorityInput, { target: { value: 'Scientific impact' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review Answers' }));

  expect(await screen.findByRole('heading', { name: 'Review your profile before continuing.' })).toBeTruthy();
  expect(screen.getByText('Other — Independent study')).toBeTruthy();
  expect(screen.getByText('Computational Biology')).toBeTruthy();
  expect(screen.getByText('Bioinformatics')).toBeTruthy();
  expect(screen.getByText('Scientific impact')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Edit Academic discipline' }));
  expect(screen.getByRole('heading', { name: 'What is your academic discipline?' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Return to review' }));
  expect(screen.getByRole('heading', { name: 'Review your profile before continuing.' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Discover My Career Path/i }));
  expect(screen.getByText('Navigated to Dashboard')).toBeTruthy();
});

test('shows Progress restored badge for saved drafts and allows Start over reset', async () => {
  const draftProfile = {
    ...createEmptyPersonalProfile(),
    educationLevel: 'undergraduate' as const,
    academicDiscipline: {
      category: 'engineering' as const,
      label: 'Engineering & Computer Science',
      customInput: '',
    },
  };
  saveOnboardingDraft({
    profile: draftProfile,
    currentStepIndex: 2,
    inSummary: false,
    editingFromSummary: false,
  });

  renderOnboarding();
  expect(await screen.findByText('Progress restored')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
  expect(screen.getByRole('heading', { name: 'What are you currently studying?' })).toBeTruthy();
  cleanup();

  const completed = personalProfile();
  saveCompletedPersonalProfile(completed);
  renderOnboarding('/onboarding?view=summary');
  expect(await screen.findByRole('heading', { name: 'Review your profile before continuing.' })).toBeTruthy();
});
