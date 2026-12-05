import { test, expect } from '@playwright/test';

test.describe('Home Page', () => {
  test('loads the homepage without JavaScript errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveTitle(/Qaspa|Explorer/i);
    expect(errors).toEqual([]);
  });

  test('displays navigation links', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const analyticsLink = page.getByRole('link', { name: /analytics/i }).first();
    await expect(analyticsLink).toBeVisible({ timeout: 10000 });
  });

  test('displays meaningful content after loading', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const body = await page.textContent('body');
    expect(body?.length).toBeGreaterThan(100);
  });

  test('has a working blocks navigation link', async ({ page }) => {
    await page.goto('/');
    await page.getByText('Explore', { exact: true }).hover();
    const blocksLink = page.getByRole('link', { name: /blocks/i }).first();

    await expect(blocksLink).toBeVisible();
    await expect(blocksLink).toHaveAttribute('href', /blocks/);
  });

  test('does not return 404 for API requests', async ({ page }) => {
    const failedRequests: string[] = [];
    page.on('response', (response) => {
      const url = response.url();
      const isApiCall = url.includes('localhost:8080');
      if (isApiCall && response.status() === 404) {
        failedRequests.push(`${response.status()} ${url}`);
      }
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    expect(failedRequests).toEqual([]);
  });

  test('renders live indexed blocks from the REST API', async ({ page }) => {
    const blocksResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname.endsWith('/blocks') && url.searchParams.get('limit') === '20';
    });

    await page.goto('/blocks');

    const response = await blocksResponse;
    expect(response.ok()).toBeTruthy();
    const blocks = await response.json();
    expect(Array.isArray(blocks)).toBeTruthy();
    expect(blocks.length).toBeGreaterThan(0);

    // The page must render at least one navigable row from the live indexed data.
    await expect(page.locator('tbody a[href^="/blocks/"]').first()).toBeVisible();
  });

  test('does not expose an unverified legacy donation address', async ({ page }) => {
    await page.goto('/donate');

    await expect(page.getByText(/donation details are not available yet/i)).toBeVisible();
    await expect(page.getByText(/do not send funds to addresses copied from Kaspa/i)).toBeVisible();
    await expect(page.locator('section a')).toHaveCount(0);
  });


  test('renders a live block delivered by the Socket.IO feed', async ({ page }) => {
    let receivedBlockHash: string | null = null;

    page.on('websocket', (socket) => {
      if (!socket.url().includes(':8082/ws/socket.io')) return;

      socket.on('framereceived', (frame) => {
        const raw = String(frame);
        const eventIndex = raw.indexOf('["new-block",');
        if (eventIndex < 0) return;

        try {
          const event = JSON.parse(raw.slice(eventIndex));
          if (event[0] === 'new-block' && typeof event[1]?.block_hash === 'string') {
            receivedBlockHash = event[1].block_hash;
          }
        } catch {
          // Ignore non-JSON Socket.IO frames (e.g. heartbeat packets).
        }
      });
    });

    await page.goto('/blocks');
    await expect.poll(() => receivedBlockHash, { timeout: 60000 }).toBeTruthy();
    await expect(page.locator(`a[href="/blocks/${receivedBlockHash}"]`)).toBeVisible();
    await expect(page.locator('tr.block-new')).toBeVisible();
  });


  test('navigates from an indexed block to its coinbase transaction and payout address', async ({ page }) => {
    const response = await page.request.get('http://localhost:8080/blocks?limit=1');
    expect(response.ok()).toBeTruthy();
    const blocks = await response.json();
    const blockHash = blocks[0]?.hash as string | undefined;
    expect(blockHash).toBeTruthy();

    await page.goto(`/blocks/${blockHash}`);
    await expect(page.getByText('Blocks details', { exact: true })).toBeVisible();

    const transactionLink = page.locator('a[href^="/transactions/"]').first();
    await expect(transactionLink).toBeVisible({ timeout: 30000 });
    await transactionLink.click();
    await expect(page.getByText('Transaction details', { exact: true })).toBeVisible();

    const payoutAddressLink = page.locator('a[href^="/addresses/"]').first();
    await expect(payoutAddressLink).toBeVisible({ timeout: 30000 });
    await payoutAddressLink.click();
    await expect(page.getByText('Address details', { exact: true })).toBeVisible();
    await expect(page.getByText('Balance', { exact: true })).toBeVisible();
    await expect(page.getByText('UTXOs', { exact: true })).toBeVisible();
  });
});
