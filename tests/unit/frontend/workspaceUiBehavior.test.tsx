// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { CareerSelectorSection } from '../../../src/components/dashboard/CareerSelectorSection';
import { WorkspaceShell } from '../../../src/components/workspace/WorkspaceShell';
import { JobsPage } from '../../../src/pages/JobsPage';
import type { generateCareerReadinessQuiz } from '../../../src/services/readinessClient';
import { computeClientProfileFingerprint } from '../../../src/storage/careerIntelligenceStorage';
import { activatePersonalSession, saveCompletedPersonalProfile } from '../../../src/storage/profileStorage';
import { personalProfile, planFor } from './fixtures';

type GenerateQuizParams = Parameters<typeof generateCareerReadinessQuiz>[0];

const authMock = vi.hoisted(() => ({
  user: null as { id: string; name: string; email: string } | null,
  signOutAccount: vi.fn(async () => {}),
}));

const readinessMock = vi.hoisted(() => ({
  generateQuiz: vi.fn<(input: GenerateQuizParams) => Promise<never>>(),
}));

vi.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: authMock.user,
    authChecked: true,
    authConfigured: true,
    databaseConfigured: true,
    signInWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    signOutAccount: authMock.signOutAccount,
    refreshAccountSession: vi.fn(),
  }),
}));

vi.mock('../../../src/services/readinessClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/services/readinessClient')>();
  return {
    ...actual,
    generateCareerReadinessQuiz: readinessMock.generateQuiz,
  };
});

beforeEach(() => {
  localStorage.clear();
  authMock.user = null;
  authMock.signOutAccount.mockReset();
  readinessMock.generateQuiz.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('CareerSelectorSection manages roving tabindex, wraps keyboard arrows, and guards selection while loading', () => {
  const profile = personalProfile();
  const plan = planFor(profile);
  const first = plan.recommendations[0];
  const last = plan.recommendations[plan.recommendations.length - 1];
  const onSelectCareer = vi.fn();

  const { rerender } = render(
    <CareerSelectorSection
      plan={plan}
      activeCareer={first}
      loading={false}
      onSelectCareer={onSelectCareer}
    />,
  );

  const tabs = screen.getAllByRole('tab');
  expect(tabs).toHaveLength(plan.recommendations.length);
  expect(tabs[0].getAttribute('aria-selected')).toBe('true');
  expect(tabs[0].tabIndex).toBe(0);
  expect(tabs[1].tabIndex).toBe(-1);

  fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
  expect(document.activeElement).toBe(tabs[1]);
  fireEvent.focus(tabs[1]);
  expect(tabs[1].tabIndex).toBe(0);

  fireEvent.keyDown(tabs[0], { key: 'ArrowLeft' });
  expect(document.activeElement).toBe(tabs[tabs.length - 1]);
  expect(last.title).toBeTruthy();

  fireEvent.keyDown(tabs[0], { key: 'ArrowRight', altKey: true });
  expect(document.activeElement).toBe(tabs[tabs.length - 1]);

  fireEvent.click(tabs[1]);
  expect(onSelectCareer).toHaveBeenCalledWith(plan.recommendations[1].id);

  rerender(
    <CareerSelectorSection
      plan={plan}
      activeCareer={first}
      loading
      onSelectCareer={onSelectCareer}
    />,
  );
  onSelectCareer.mockClear();
  fireEvent.click(screen.getAllByRole('tab')[1]);
  expect(onSelectCareer).not.toHaveBeenCalled();
  expect(screen.getByText('Updating roadmap…')).toBeTruthy();
});

test('WorkspaceShell formats Guest, Registered, and Demo badges and Groq/Sample labels', () => {
  const profile = personalProfile();
  const groqPlan = { ...planFor(profile), source: 'groq' as const, modelUsed: 'llama-3.3-70b' };
  const samplePlan = { ...planFor(profile), source: 'sample-fallback' as const, modelUsed: undefined };

  const { rerender } = render(
    <MemoryRouter>
      <WorkspaceShell
        session={{
          mode: 'personal',
          accessMode: 'guest',
          accountUserId: null,
          accountUserName: null,
          demoPersonaTitle: null,
          profile,
          hasPersonalProfile: true,
          storageAvailable: true,
        }}
        plan={groqPlan}
        loading={false}
        fallbackNotice={null}
        onRegenerate={vi.fn()}
        onSwitchToPersonal={vi.fn()}
      >
        <div>Body</div>
      </WorkspaceShell>
    </MemoryRouter>,
  );

  expect(screen.getByText('Guest Mode · Local Progress')).toBeTruthy();
  expect(screen.getByText('Groq · llama-3.3-70b')).toBeTruthy();
  expect(screen.getByText('Save to account')).toBeTruthy();

  authMock.user = { id: 'usr-1', name: 'Aarav', email: 'aarav@example.test' };
  rerender(
    <MemoryRouter>
      <WorkspaceShell
        session={{
          mode: 'demo',
          accessMode: 'registered',
          accountUserId: 'usr-1',
          accountUserName: 'Aarav',
          demoPersonaTitle: 'CS Sophomore',
          profile,
          hasPersonalProfile: true,
          storageAvailable: true,
        }}
        plan={samplePlan}
        loading={false}
        fallbackNotice="Showing offline fallback"
        onRegenerate={vi.fn()}
        onSwitchToPersonal={vi.fn()}
      >
        <div>Body</div>
      </WorkspaceShell>
    </MemoryRouter>,
  );

  expect(screen.getByText('Demo · CS Sophomore')).toBeTruthy();
  expect(screen.getByText('Sample Offline Plan')).toBeTruthy();
  expect(screen.getByText('Return to account')).toBeTruthy();
  expect(screen.getByText('Showing offline fallback')).toBeTruthy();

  authMock.user = { id: 'usr-1', name: '', email: 'aarav@example.test' };
  rerender(
    <MemoryRouter>
      <WorkspaceShell
        session={{
          mode: 'personal',
          accessMode: 'registered',
          accountUserId: 'usr-1',
          accountUserName: '',
          demoPersonaTitle: null,
          profile,
          hasPersonalProfile: true,
          storageAvailable: true,
        }}
        plan={groqPlan}
        loading={false}
        fallbackNotice={null}
        onRegenerate={vi.fn()}
        onSwitchToPersonal={vi.fn()}
      >
        <div>Body</div>
      </WorkspaceShell>
    </MemoryRouter>,
  );
  expect(screen.getByText('Registered')).toBeTruthy();
});

test('JobsPage aborts an in-flight readiness request when the active career changes', async () => {
  const profile = personalProfile();
  const firstPlan = { ...planFor(profile), source: 'groq' as const };
  const alternateId = firstPlan.recommendations[1].id;
  const secondPlan = { ...planFor(profile, alternateId), source: 'groq' as const };

  saveCompletedPersonalProfile(profile);
  localStorage.setItem(
    'careeros.v1.intelligence.personal',
    JSON.stringify({
      fingerprint: computeClientProfileFingerprint(profile),
      plansByCareerId: {
        [firstPlan.selectedCareerId]: firstPlan,
        [alternateId]: secondPlan,
      },
      activeCareerId: firstPlan.selectedCareerId,
    }),
  );
  activatePersonalSession();

  let capturedSignal: AbortSignal | undefined;
  readinessMock.generateQuiz.mockImplementation(
    ({ signal }) =>
      new Promise(() => {
        capturedSignal = signal;
      }),
  );

  render(
    <MemoryRouter>
      <JobsPage />
    </MemoryRouter>,
  );

  const startButton = await screen.findByRole('button', { name: /Start Readiness Assessment/i });
  fireEvent.click(startButton);

  await waitFor(() => expect(readinessMock.generateQuiz).toHaveBeenCalledTimes(1));
  expect(capturedSignal?.aborted).toBe(false);

  const alternateTab = screen.getAllByRole('tab')[1];
  await act(async () => {
    fireEvent.click(alternateTab);
  });

  await waitFor(() => expect(capturedSignal?.aborted).toBe(true));
  expect(screen.queryByText(/Drafting career-specific scenarios/i)).toBeNull();
});
