// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AppRoutes } from '../../../src/app/routes';
import { AuthProvider } from '../../../src/context/AuthContext';
import { evaluateDemoReadiness, generateDemoReadinessQuiz } from '../../../src/data/demoReadinessSamples';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { computeClientProfileFingerprint } from '../../../src/storage/careerIntelligenceStorage';
import {
  activatePersonalSession,
  saveCompletedPersonalProfile,
  selectDemoProfileSession,
} from '../../../src/storage/profileStorage';
import { personalProfile, planFor } from './fixtures';

vi.mock('../../../src/lib/authClient', () => ({
  authClient: {
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: vi.fn(async () => {}),
  },
}));

function installStubs() {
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
}

beforeEach(() => {
  localStorage.clear();
  setActiveRegisteredUser(null);
  installStubs();
});

afterEach(() => {
  cleanup();
  setActiveRegisteredUser(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test.each([
  ['/dashboard', 'No active profile loaded.'],
  ['/roadmap', 'No career roadmap yet.'],
  ['/learn', 'No learning resources loaded.'],
  ['/profile', 'No active profile loaded.'],
  ['/jobs', 'No active profile loaded.'],
] as const)('renders empty state cleanly on %s when no personal or demo profile is loaded', async (route, heading) => {
  localStorage.setItem('careeros.v1.activeMode', 'personal');
  render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
});

test('DashboardPage, RoadmapPage, LearnPage, and ProfilePage support progress toggles and profile inspection', async () => {
  const profile = personalProfile();
  saveCompletedPersonalProfile(profile);
  const cachedPlan = { ...planFor(profile), source: 'groq' as const };
  localStorage.setItem(
    'careeros.v1.intelligence.personal',
    JSON.stringify({
      fingerprint: computeClientProfileFingerprint(profile),
      plansByCareerId: { [cachedPlan.selectedCareerId]: cachedPlan },
      activeCareerId: cachedPlan.selectedCareerId,
    }),
  );
  activatePersonalSession();

  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Career Overview' })).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: /Start Learning/i }));
  expect(screen.getByText('In progress')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as Completed' }));
  expect(screen.getByText('Completed')).toBeTruthy();
  cleanup();

  render(
    <MemoryRouter initialEntries={['/roadmap']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Sequential Career Roadmap' })).toBeTruthy();
  const milestoneButtons = screen.getAllByRole('button', { name: 'Mark milestone complete' });
  fireEvent.click(milestoneButtons[0]);
  expect(screen.getByText(/1 of \d+ milestones completed/)).toBeTruthy();
  cleanup();

  render(
    <MemoryRouter initialEntries={['/learn']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Free Learning Resources' })).toBeTruthy();
  const completeButtons = screen.getAllByRole('button', { name: /Completed ✓|Mark as Completed/ });
  fireEvent.click(completeButtons[0]);
  cleanup();

  render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Student Profile' })).toBeTruthy();
  expect(screen.getByText('Guest Profile · Local Session')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Edit Answers' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Save to Account' })).toBeTruthy();
});

test('JobsPage completes full readiness quiz validation, evaluation report, and retake/cancel workflow', async () => {
  selectDemoProfileSession('demo-engineering');
  const plan = planFor(personalProfile());
  const quiz = generateDemoReadinessQuiz(personalProfile(), plan.recommendations[0]);
  const evaluated = evaluateDemoReadiness(
    personalProfile(),
    plan.recommendations[0],
    quiz.questions.map((q) => ({ questionId: q.id, selectedIndex: 0 })),
  );

  render(
    <MemoryRouter initialEntries={['/jobs']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  const startBtn = await screen.findByRole('button', { name: /Start Readiness Assessment/i });
  fireEvent.click(startBtn);

  const evalBtn = await screen.findByRole('button', { name: /Evaluate Readiness & Skill Gaps/i });
  fireEvent.click(evalBtn);
  expect(screen.getByRole('alert').textContent).toContain('Select an answer for each diagnostic question');

  const fieldsets = screen.getAllByRole('group');
  for (const group of fieldsets) {
    const firstOption = group.querySelector('button');
    if (firstOption) fireEvent.click(firstOption);
  }

  await act(async () => {
    fireEvent.click(evalBtn);
  });

  expect(await screen.findByText('Assessed standing')).toBeTruthy();
  expect(screen.getByText(evaluated.readinessBand)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Demonstrated Strengths' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Actionable Preparation Plan' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Retake Assessment/i }));
  expect(await screen.findByRole('button', { name: 'Cancel' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.getByText('Assessed standing')).toBeTruthy());
});

test('DashboardPage, RoadmapPage, and LearnPage surface and retry live API failures', async () => {
  const profile = personalProfile();
  saveCompletedPersonalProfile(profile);
  activatePersonalSession();

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('/api/health')) {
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
    if (url.startsWith('/api/career/intelligence')) {
      return Response.json({ error: 'Upstream down', code: 'UPSTREAM_ERR' }, { status: 502 });
    }
    return new Response(null, { status: 401 });
  });
  vi.stubGlobal('fetch', fetchMock);

  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Unable to load live career recommendations' })).toBeTruthy();
  const priorCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/career/intelligence')).length;
  fireEvent.click(screen.getByRole('button', { name: 'Retry Analysis' }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/career/intelligence')).length,
    ).toBeGreaterThan(priorCalls),
  );
  cleanup();

  render(
    <MemoryRouter initialEntries={['/roadmap']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByRole('button', { name: 'Retry Generation' })).toBeTruthy();
  cleanup();

  render(
    <MemoryRouter initialEntries={['/learn']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy();
});
