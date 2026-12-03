import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { completeOnboarding, installApiFixtures, mockAccountApi, realAuth } from './fixtures';

test(`Registered profile and milestone persist across browser contexts (${realAuth ? 'isolated Better Auth' : 'isolated fixture'})`, async ({ browser, context, page, baseURL }) => {
  const authNavigationTimeout = realAuth ? 20_000 : 5_000;
  if (realAuth) test.setTimeout(55_000);
  const account = realAuth ? 'real' : mockAccountApi();
  const { planRequests: initialPlanRequests } = await installApiFixtures(context, { account });
  await page.goto('/onboarding');
  await completeOnboarding(page);
  await expect(page.getByRole('tab', { name: /AI Systems Engineer/ })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('link', { name: 'Save to account', exact: true }).click();
  const migrate = page.getByRole('checkbox', { name: /Carry forward my current guest profile/ });
  await expect(migrate).toBeChecked();
  const email = `e2e-${randomUUID()}@example.test`;
  const password = 'Standalone-E2E-fixture-password-2026';
  await page.getByLabel('Full name').fill('CareerOS QA');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await expect(page).toHaveURL('/dashboard', { timeout: authNavigationTimeout });
  await expect(page.getByText('Registered · CareerOS QA', { exact: true })).toBeVisible();

  await page.getByRole('navigation', { name: 'CareerOS Workspace' }).getByRole('link', { name: 'Career Roadmap' }).click();
  const saved = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/api/account/state' &&
    response.request().method() === 'PUT' &&
    Boolean(response.request().postDataJSON()?.progressByCareerId),
  );
  await page.getByRole('button', { name: 'Mark milestone complete' }).first().click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText(/1 of \d+ milestones completed/)).toBeVisible();
  expect(initialPlanRequests).toHaveLength(1);
  await page.getByRole('main').getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByText('Guest Mode · Local Progress')).toBeVisible();
  await expect(page.getByText(/0 of \d+ milestones completed/)).toBeVisible();

  const returning = await browser.newContext({ baseURL, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const { planRequests } = await installApiFixtures(returning, { account });
    const secondPage = await returning.newPage();
    await secondPage.goto('/auth');
    await secondPage.getByLabel('Email address').fill(email);
    await secondPage.getByLabel('Password').fill(password);
    await secondPage.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(secondPage).toHaveURL('/dashboard', { timeout: authNavigationTimeout });
    await expect(secondPage.getByText('Registered · CareerOS QA', { exact: true })).toBeVisible();
    const workspace = secondPage.getByRole('navigation', { name: 'CareerOS Workspace' });
    await workspace.getByRole('link', { name: 'My Profile' }).click();
    await expect(secondPage.getByRole('heading', { name: 'Student Profile' })).toBeVisible();
    await expect(secondPage.getByText('Engineering & Computer Science', { exact: true })).toBeVisible();
    await workspace.getByRole('link', { name: 'Career Roadmap' }).click();
    await expect(secondPage.getByText(/1 of \d+ milestones completed/)).toBeVisible();
    expect(planRequests).toHaveLength(0);
  } finally {
    await returning.close();
  }
});
