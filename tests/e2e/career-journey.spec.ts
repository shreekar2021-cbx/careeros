import { expect, test } from '@playwright/test';
import { getDemoProfileById } from '../../src/data/demoProfiles';
import { completeOnboarding, completeReadiness, installApiFixtures, loadEngineeringDemo } from './fixtures';

test('landing opens Guest onboarding and rejects an unanswered question', async ({ context, page }) => {
  await installApiFixtures(context);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/');
  await expect(page).toHaveTitle(/CareerOS/);
  await expect(page.getByRole('heading', { name: 'Your future. Reimagined.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore Demo', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Begin Your Journey', exact: true }).click();
  await expect(page).toHaveURL('/onboarding');
  const question = page.getByRole('heading', { name: 'What are you currently studying?' });
  await expect(question).toBeFocused();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Select your current education level');
  await expect(question).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('Guest answers drive recommendations, career switching, roadmap and learning progress', async ({ context, page }) => {
  const { planRequests } = await installApiFixtures(context);
  await page.goto('/onboarding');
  await completeOnboarding(page);

  const primary = page.getByRole('tab', { name: /AI Systems Engineer/ });
  const alternate = page.getByRole('tab', { name: /Distributed Backend Engineer/ });
  await expect(primary).toHaveAttribute('aria-selected', 'true');
  expect(planRequests[0]?.profile).toMatchObject({
    educationLevel: 'undergraduate',
    academicStage: '3rd Year',
    academicDiscipline: { category: 'engineering' },
    interests: { selected: ['Software & Product Engineering'] },
  });
  await alternate.click();
  await expect(alternate).toHaveAttribute('aria-selected', 'true');
  expect(planRequests[1]).toMatchObject({ preferredCareerId: 'distributed-backend-engineer' });

  const workspace = page.getByRole('navigation', { name: 'CareerOS Workspace' });
  await workspace.getByRole('link', { name: 'Career Roadmap' }).click();
  await expect(page).toHaveURL('/roadmap');
  await expect(page.getByRole('heading', { name: 'Sequential Career Roadmap' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark milestone complete' }).first().click();
  await expect(page.getByText(/1 of \d+ milestones completed/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/1 of \d+ milestones completed/)).toBeVisible();

  await workspace.getByRole('link', { name: 'Learning Resources' }).click();
  await expect(page.getByRole('heading', { name: 'Free Learning Resources' })).toBeVisible();
  const featured = page.getByRole('article').first();
  await expect(featured.getByRole('link', { name: 'Start Learning' })).toHaveAttribute('href', /^https:/);
  await expect(featured.getByRole('link', { name: 'Start Learning' })).toHaveAttribute('rel', 'noopener noreferrer');
  await featured.getByRole('button', { name: 'Mark as Completed' }).click();
  await page.goto('/learn');
  await expect(featured.getByRole('button', { name: 'Completed ✓' })).toBeVisible();
  expect(planRequests).toHaveLength(2);

  await page.goto('/onboarding?view=summary');
  await page.getByRole('button', { name: 'Edit Learning time' }).click();
  await expect(page.getByRole('heading', { name: /How much time/ })).toBeVisible();
  await page.getByRole('button', { name: 'Save & Review' }).click();
  await expect(page.getByRole('heading', { name: 'Review your profile before continuing.' })).toBeVisible();
});

test('Dashboard career tabs support keyboard selection, panels and persistence', async ({ context, page }) => {
  let releaseSelection!: () => void;
  const holdSelection = new Promise<void>((resolve) => { releaseSelection = resolve; });
  const { planRequests } = await installApiFixtures(context, {
    async beforePlanResponse({ preferredCareerId }) {
      if (preferredCareerId === 'distributed-backend-engineer') await holdSelection;
    },
  });
  const engineering = getDemoProfileById('demo-engineering');
  if (!engineering) throw new Error('Engineering fixture is missing.');
  await page.addInitScript((profile) => {
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify(profile));
  }, { ...engineering.profile, mode: 'personal' });
  await page.goto('/dashboard');

  const selector = page.getByRole('tablist', { name: 'Career recommendations' });
  const primary = selector.getByRole('tab', { name: /AI Systems Engineer/ });
  const alternate = selector.getByRole('tab', { name: /Distributed Backend Engineer/ });
  const design = selector.getByRole('tab', { name: /Product & Design Systems Engineer/ });
  await expect(primary).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const beforeSelector = page.getByRole('navigation', { name: 'CareerOS Workspace' })
    .getByRole('link', { name: 'My Profile' });
  for (let step = 0; step < 10 && !(await beforeSelector.evaluate((link) => link === document.activeElement)); step++) {
    await page.keyboard.press('Tab');
  }
  await expect(beforeSelector).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(primary).toBeFocused();

  await page.keyboard.press('ArrowLeft');
  await expect(design).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(primary).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(alternate).toBeFocused();
  await expect(primary).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: /AI Systems Engineer/ })).toBeVisible();
  expect(planRequests).toHaveLength(1);

  const tabLinks = await selector.getByRole('tab').evaluateAll((tabs) => tabs.map((tab) => {
    const panelId = tab.getAttribute('aria-controls');
    const panel = panelId ? document.getElementById(panelId) : null;
    return Boolean(tab.id && panel?.getAttribute('role') === 'tabpanel' && panel.getAttribute('aria-labelledby') === tab.id);
  }));
  expect(tabLinks).toEqual([true, true, true]);
  await expect(page.getByRole('tabpanel')).toHaveCount(1);

  try {
    await page.keyboard.press('Enter');
    await expect(alternate).toHaveAttribute('aria-disabled', 'true');
    await expect(alternate).toBeFocused();
    await expect(primary).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
  } finally {
    releaseSelection();
  }

  await expect(alternate).toHaveAttribute('aria-selected', 'true');
  await expect(alternate).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(primary).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tabpanel', { name: /Distributed Backend Engineer/ })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(alternate).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(design).toBeFocused();
  await page.keyboard.press('Space');
  await expect(design).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: /Product & Design Systems Engineer/ })).toBeVisible();
  expect(planRequests.slice(1).map((request) => request.preferredCareerId))
    .toEqual(['distributed-backend-engineer', 'design-systems-product-engineer']);

  await page.reload();
  await expect(design).toHaveAttribute('aria-selected', 'true');
  expect(planRequests).toHaveLength(3);
});

test('Demo stays usable with all API requests blocked', async ({ context, page }) => {
  const careerCalls: string[] = [];
  const validatorRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/assets/readinessResponseValidation-')) validatorRequests.push(path);
  });
  await context.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/career/')) careerCalls.push(path);
    await route.abort();
  });

  await loadEngineeringDemo(page);
  const workspace = page.getByRole('navigation', { name: 'CareerOS Workspace' });
  await workspace.getByRole('link', { name: 'Career Roadmap' }).click();
  await expect(page.getByRole('heading', { name: 'Sequential Career Roadmap' })).toBeVisible();
  await workspace.getByRole('link', { name: 'Learning Resources' }).click();
  await expect(page.getByRole('heading', { name: 'Free Learning Resources' })).toBeVisible();
  await workspace.getByRole('link', { name: 'Internships & Jobs' }).click();
  await completeReadiness(page);
  await expect(page.getByRole('region', { name: 'Readiness summary' })).toContainText(/sample offline/i);
  expect(careerCalls).toEqual([]);
  expect(validatorRequests).toEqual([]);
});

test('Guest readiness sends all selected answers and restores the result on refresh', async ({ context, page }) => {
  const { readinessRequests } = await installApiFixtures(context);
  const validatorRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/assets/readinessResponseValidation-')) validatorRequests.push(path);
  });
  const engineering = getDemoProfileById('demo-engineering');
  if (!engineering) throw new Error('Engineering fixture is missing.');
  await page.addInitScript((profile) => {
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify(profile));
  }, { ...engineering.profile, mode: 'personal' });
  await page.goto('/jobs');
  expect(validatorRequests).toEqual([]);
  await completeReadiness(page);
  expect(validatorRequests).toHaveLength(1);
  expect(readinessRequests.map((request) => request.action)).toEqual(['generate', 'evaluate']);
  expect(readinessRequests[1]?.answers?.length).toBeGreaterThanOrEqual(4);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Actionable Preparation Plan' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Discovery portals' })).toBeVisible();
  expect(readinessRequests).toHaveLength(2);
  expect(validatorRequests).toHaveLength(1);
});

test('failed guidance preserves the Guest profile and offers a working retry', async ({ context, page }) => {
  const { planRequests } = await installApiFixtures(context, { failFirstPlan: true });
  const engineering = getDemoProfileById('demo-engineering');
  if (!engineering) throw new Error('Engineering fixture is missing.');
  await page.addInitScript((profile) => {
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify(profile));
  }, { ...engineering.profile, mode: 'personal' });
  await page.goto('/dashboard');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Career guidance is temporarily unavailable.');
  await alert.getByRole('button', { name: /retry/i }).click();
  await expect(page.getByRole('tab', { name: /AI Systems Engineer/ })).toHaveAttribute('aria-selected', 'true');
  expect(planRequests).toHaveLength(2);
  expect(planRequests[1]?.profile.id).toEqual(planRequests[0]?.profile.id);
});

test('mobile viewport exposes landing, demo and workspace navigation without horizontal overflow', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApiFixtures(context);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Explore Demo', exact: true })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('link', { name: 'Explore Demo', exact: true }).click();
  await page.getByRole('button', { name: /Commerce student/ }).click();
  await expect(page.getByText('Sample Offline Plan')).toBeVisible();
  await page.getByRole('navigation', { name: 'CareerOS Workspace' }).getByRole('link', { name: 'Career Roadmap' }).click();
  await expect(page.getByRole('heading', { name: 'Sequential Career Roadmap' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
