import { test, expect, type Page } from '@playwright/test';
import { createNoteStore, makeNotes } from '../../server/mockApi';

interface FixtureOptions {
  count?: number;
  listFailure?: boolean;
  createFailure?: boolean;
  deleteFailure?: boolean;
  slowSearch?: boolean;
  mutationDelay?: number;
}
async function fixtures(page: Page, options: FixtureOptions = {}) {
  const store = createNoteStore(makeNotes(options.count ?? 40));
  const requests: {
    method: string;
    search: string;
    page: string | null;
    perPage: string | null;
  }[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    expect(request.headers().authorization).toBe('Bearer local-review-only');
    requests.push({
      method: request.method(),
      search: url.searchParams.get('search') ?? '',
      page: url.searchParams.get('page'),
      perPage: url.searchParams.get('perPage'),
    });
    if (request.method() === 'GET') {
      if (options.listFailure)
        return route.fulfill({
          status: 500,
          json: { message: 'Fixture failure' },
        });
      if (
        options.slowSearch &&
        url.searchParams.get('search') === 'Demo note 01'
      )
        await new Promise((resolve) => setTimeout(resolve, 900));
      return route
        .fulfill({
          json: store.list(
            Number(url.searchParams.get('page')),
            Number(url.searchParams.get('perPage')),
            url.searchParams.get('search') ?? '',
          ),
        })
        .catch(() => {});
    }
    if (options.mutationDelay)
      await new Promise((resolve) =>
        setTimeout(resolve, options.mutationDelay),
      );
    if (request.method() === 'POST') {
      if (options.createFailure)
        return route.fulfill({
          status: 500,
          json: { message: 'Fixture failure' },
        });
      return route.fulfill({
        status: 201,
        json: store.create(request.postDataJSON()),
      });
    }
    if (options.deleteFailure)
      return route.fulfill({
        status: 500,
        json: { message: 'Fixture failure' },
      });
    return route.fulfill({
      json: store.delete(url.pathname.split('/').at(-1)!),
    });
  });
  return { requests, options };
}
const cards = (page: Page) =>
  page.getByRole('list', { name: 'Notes', exact: true }).locator(':scope > li');

test('built entry point uses the real local fixture server, with no console errors or external traffic', async ({
  page,
}) => {
  const errors: string[] = [];
  const external: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning')
      errors.push(message.text());
  });
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4175'))
      external.push(request.url());
  });
  await page.goto('/');
  await expect(cards(page)).toHaveCount(12);
  await expect(
    page.getByRole('navigation', { name: 'Notes pages' }),
  ).toBeVisible();
  await page.getByLabel('Page 2', { exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Demo note 13', exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: 'evidence/notehub-desktop.png',
    fullPage: true,
  });
  const unauthenticated = await page.request.get('/api/notes');
  expect(unauthenticated.status()).toBe(401);
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('debounced title/content search resets page and handles empty results', async ({
  page,
}) => {
  const { requests } = await fixtures(page);
  await page.goto('/');
  await expect(cards(page)).toHaveCount(12);
  await page.getByLabel('Page 2', { exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Demo note 13', exact: true }),
  ).toBeVisible();
  requests.length = 0;
  const search = page.getByRole('searchbox');
  await search.pressSequentially('Demo note 40', { delay: 15 });
  await expect(cards(page)).toHaveCount(1);
  expect(requests.filter((request) => request.method === 'GET')).toEqual([
    { method: 'GET', search: 'Demo note 40', page: '1', perPage: '12' },
  ]);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await search.fill('meeting');
  await expect(cards(page)).toHaveCount(12);
  await search.fill('does not exist');
  await expect(page.getByText('No notes found.')).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Notes', exact: true }),
  ).toHaveCount(0);
  await search.fill('');
  await expect(cards(page)).toHaveCount(12);
});

test('late search response cannot replace newer results', async ({ page }) => {
  const { requests } = await fixtures(page, { slowSearch: true });
  await page.goto('/');
  await expect(cards(page)).toHaveCount(12);
  await page.getByRole('searchbox').fill('Demo note 01');
  await expect
    .poll(() => requests.some((request) => request.search === 'Demo note 01'))
    .toBe(true);
  await page.getByRole('searchbox').fill('Demo note 40');
  await expect(
    page.getByRole('heading', { name: 'Demo note 40', exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(
    page.getByRole('heading', { name: 'Demo note 01', exact: true }),
  ).toHaveCount(0);
  await expect(cards(page)).toHaveCount(1);
});

test('modal supports portal, focus trap, backdrop, Escape, Cancel, and scroll restoration', async ({
  page,
}) => {
  await fixtures(page);
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Create note +' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Create note', exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toBeFocused();
  expect(
    await dialog.evaluate(
      (element) => !document.getElementById('root')?.contains(element),
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe(
    'hidden',
  );
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('button', { name: 'Create note', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Title', { exact: true })).toBeFocused();
  await dialog.locator('div[tabindex="-1"]').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  await trigger.click();
  await page.getByTestId('modal-backdrop').click({ position: { x: 3, y: 3 } });
  await expect(dialog).toHaveCount(0);
  await trigger.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
});

test('validates fields, submits once while pending, closes and refreshes with the new note', async ({
  page,
}) => {
  const { requests } = await fixtures(page, { mutationDelay: 600 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create note +' }).click();
  const submit = page.getByRole('button', { name: 'Create note', exact: true });
  await submit.click();
  await expect(
    page.getByText('Title is required', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('ab');
  await submit.click();
  await expect(
    page.getByText('Title must be at least 3 characters'),
  ).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('x'.repeat(51));
  await submit.click();
  await expect(
    page.getByText('Title must be at most 50 characters'),
  ).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('Review sample');
  await page.getByLabel('Content', { exact: true }).fill('x'.repeat(501));
  await submit.click();
  await expect(
    page.getByText('Content must be at most 500 characters'),
  ).toBeVisible();
  expect(requests.filter((request) => request.method === 'POST')).toHaveLength(
    0,
  );
  await page
    .getByLabel('Content', { exact: true })
    .fill('Synthetic content for a browser test.');
  await page.getByLabel('Tag', { exact: true }).selectOption('Work');
  await submit.click();
  await expect(page.getByRole('button', { name: 'Creating…' })).toBeDisabled();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Review sample' }),
  ).toBeVisible();
  expect(requests.filter((request) => request.method === 'POST')).toHaveLength(
    1,
  );
});

test('keeps entered values on failed create and allows retry', async ({
  page,
}) => {
  const { options } = await fixtures(page, { createFailure: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create note +' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Retry sample');
  await page.getByRole('button', { name: 'Create note', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'Retry sample',
  );
  options.createFailure = false;
  await page.getByRole('button', { name: 'Create note', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Retry sample' }),
  ).toBeVisible();
});

test('delete failure preserves the note, retry refreshes, and last-page deletion returns to page one', async ({
  page,
}) => {
  const { options } = await fixtures(page, { count: 13, deleteFailure: true });
  await page.goto('/');
  await page.getByLabel('Page 2', { exact: true }).click();
  const remove = page.getByRole('button', { name: 'Delete Demo note 13' });
  await remove.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(remove).toBeVisible();
  options.deleteFailure = false;
  await remove.click();
  await expect(
    page.getByRole('heading', { name: 'Demo note 01', exact: true }),
  ).toBeVisible();
  await expect(cards(page)).toHaveCount(12);
  await expect(page.getByRole('navigation')).toHaveCount(0);
});

test('deleting the only note produces an empty state', async ({ page }) => {
  await fixtures(page, { count: 1 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Delete Demo note 01' }).click();
  await expect(page.getByText('No notes found.')).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Notes', exact: true }),
  ).toHaveCount(0);
});

test('list failure has a working retry', async ({ page }) => {
  const { options } = await fixtures(page, { listFailure: true });
  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();
  options.listFailure = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(cards(page)).toHaveCount(12);
});

test('mobile layout and form remain within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await fixtures(page);
  await page.goto('/');
  await expect(cards(page)).toHaveCount(12);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole('button', { name: 'Create note +' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const bounds = await page.getByRole('dialog').boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375);
  await page.screenshot({
    path: 'evidence/notehub-mobile-modal.png',
    fullPage: false,
  });
});

test('completion of a dismissed form does not close a newly opened form', async ({
  page,
}) => {
  await fixtures(page, { mutationDelay: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create note +' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Previous request');
  await page.getByRole('button', { name: 'Create note', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Creating…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Create note +' }).click();
  await page.getByLabel('Title', { exact: true }).fill('New unsaved draft');
  await page.waitForTimeout(1100);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'New unsaved draft',
  );
});

test('successful create clears a pending search and resets pagination', async ({
  page,
}) => {
  await fixtures(page);
  await page.goto('/');
  await expect(cards(page)).toHaveCount(12);
  await page.getByLabel('Page 2', { exact: true }).click();
  await page.getByRole('searchbox').fill('Demo');
  await page.getByRole('button', { name: 'Create note +' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Fresh sample');
  await page.getByRole('button', { name: 'Create note', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Fresh sample' }),
  ).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.getByLabel('Page 1 is your current page')).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('confirmed deletion survives failed refresh across cached searches and a late GET', async ({
  page,
}) => {
  const store = createNoteStore();
  let failDelete = true;
  let deleted = false;
  let holdNextList = false;
  let staleGetStarted = false;
  let failedRefreshes = 0;
  let deleteAttempts = 0;
  let releaseStaleGet!: () => void;
  const staleGate = new Promise<void>((resolve) => {
    releaseStaleGet = resolve;
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'DELETE') {
      deleteAttempts += 1;
      if (failDelete)
        return route.fulfill({
          status: 503,
          json: { message: 'Delete unavailable' },
        });
      const note = store.delete(url.pathname.split('/').at(-1)!);
      deleted = true;
      return route.fulfill({
        status: note ? 200 : 404,
        json: note ?? { message: 'Note not found' },
      });
    }
    if (deleted) {
      failedRefreshes += 1;
      return route.fulfill({
        status: 503,
        json: { message: 'Refresh unavailable' },
      });
    }
    const snapshot = store.list(
      Number(url.searchParams.get('page')),
      Number(url.searchParams.get('perPage')),
      url.searchParams.get('search') ?? '',
    );
    if (holdNextList && !url.searchParams.get('search')) {
      holdNextList = false;
      staleGetStarted = true;
      await staleGate;
    }
    await route.fulfill({ json: snapshot }).catch(() => {});
  });
  try {
    await page.goto('/');
    await expect(cards(page)).toHaveCount(12);
    // Cache the same note in a second query, then start an old background GET.
    await page.getByRole('searchbox').fill('Demo');
    await expect
      .poll(() => page.getByRole('searchbox').inputValue())
      .toBe('Demo');
    await page.waitForResponse((response) =>
      response.url().includes('search=Demo'),
    );
    holdNextList = true;
    await page.getByRole('searchbox').fill('');
    await expect.poll(() => staleGetStarted).toBe(true);
    const remove = page.getByRole('button', {
      name: 'Delete Demo note 01',
      exact: true,
    });
    await remove.click();
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(remove).toBeEnabled();
    await expect(cards(page)).toHaveCount(12);
    failDelete = false;
    await remove.click();
    await expect.poll(() => failedRefreshes).toBeGreaterThan(0);
    releaseStaleGet();
    await expect(remove).toHaveCount(0);
    await expect(cards(page)).toHaveCount(11);
    await expect(page.getByRole('alert')).toHaveCount(1);
    // Keep server-owned totalPages until a successful server response replaces it.
    await expect(page.getByLabel('Page 4', { exact: true })).toBeVisible();
    await page.getByRole('searchbox').fill('Demo');
    await expect.poll(() => failedRefreshes).toBeGreaterThan(1);
    await expect(remove).toHaveCount(0);
    await expect(cards(page)).toHaveCount(11);
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(page.getByLabel('Page 4', { exact: true })).toBeVisible();
    expect(deleteAttempts).toBe(2);
  } finally {
    releaseStaleGet();
  }
});
