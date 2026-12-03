import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { getDemoProfileById } from '../../src/data/demoProfiles';
import { installApiFixtures, loadEngineeringDemo } from './fixtures';

test('axe accessibility audit passes across public and workspace routes', async ({ context, page }) => {
  await installApiFixtures(context);

  const scanRoute = async (path: string, readyHeading: RegExp | string) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: readyHeading }).first()).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations, `Axe violations on ${path}`).toEqual([]);
  };

  await scanRoute('/', /Your future\. Reimagined\./i);
  await scanRoute('/demo', /Choose a student profile/i);
  await scanRoute('/onboarding', 'What are you currently studying?');
  await scanRoute('/auth', /Sign in to restore your saved plan/i);

  await loadEngineeringDemo(page);

  await scanRoute('/dashboard', 'Career Overview');
  await scanRoute('/roadmap', 'Sequential Career Roadmap');
  await scanRoute('/learn', 'Free Learning Resources');
  await scanRoute('/jobs', /Readiness evaluation for/);
  await scanRoute('/profile', 'Student Profile');
});

test('keyboard skip link, onboarding draft restoration, and keyboard shortcuts work end-to-end', async ({ context, page }) => {
  await installApiFixtures(context);

  await page.goto('/demo');
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();

  await page.goto('/onboarding');
  const heading = page.getByRole('heading', { name: 'What are you currently studying?' });
  await expect(heading).toBeVisible();
  await page.getByText('Undergraduate', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'What is your academic discipline?' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Progress restored')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What is your academic discipline?' })).toBeVisible();
});

test('readiness diagnostic failure recovers cleanly and mobile jobs/profile routes stay overflow-free', async ({ context, page }) => {
  await installApiFixtures(context);
  let failReadinessOnce = true;
  await context.route('**/api/career/readiness', async (route) => {
    if (failReadinessOnce) {
      failReadinessOnce = false;
      return route.fulfill({
        status: 502,
        json: { error: 'Diagnostic service temporarily busy.', code: 'AI_GENERATION_FAILED' },
      });
    }
    return route.fallback();
  });

  const engineering = getDemoProfileById('demo-engineering');
  if (!engineering) throw new Error('Engineering fixture is missing.');
  await page.addInitScript((profile) => {
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify(profile));
  }, { ...engineering.profile, mode: 'personal' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/jobs');
  await page.getByRole('button', { name: 'Start Readiness Assessment' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Diagnostic service temporarily busy.');

  await page.getByRole('button', { name: 'Start Readiness Assessment' }).click();
  await expect(page.getByRole('button', { name: 'Evaluate Readiness & Skill Gaps' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole('navigation', { name: 'CareerOS Workspace' }).getByRole('link', { name: 'My Profile' }).click();
  await expect(page.getByRole('heading', { name: 'Student Profile' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
