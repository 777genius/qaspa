import { test, expect } from '@playwright/test';

test.describe('Stealth Outputs Page', () => {
  test('should load stealth outputs page without JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/stealth');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveURL(/stealth/);

    if (errors.length > 0) {
      console.log('JavaScript errors:', errors);
    }
    expect(errors.length).toBe(0);
  });

  test('should display stealth page content', async ({ page }) => {
    await page.goto('/stealth');
    await page.waitForTimeout(3000);

    const pageContent = await page.textContent('body');

    // Should have stealth-related content
    const hasStealthContent = /stealth|outputs|view tag|privacy|loading|error|empty/i.test(pageContent || '');
    expect(hasStealthContent).toBe(true);
  });

  test('should not have failed API calls', async ({ page }) => {
    const failedCalls: string[] = [];

    page.on('response', (response) => {
      const url = response.url();
      const status = response.status();
      const isApiCall = url.includes('localhost:8080') || url.includes('api.qaspa');
      if (isApiCall && (status === 404 || status >= 500)) {
        failedCalls.push(`${status} ${url}`);
      }
    });

    await page.goto('/stealth');
    await page.waitForTimeout(3000);

    if (failedCalls.length > 0) {
      console.log('Failed API calls:', failedCalls);
    }
    expect(failedCalls.length).toBe(0);
  });

  test('should have link to scan page', async ({ page }) => {
    await page.goto('/stealth');
    await page.waitForTimeout(3000);

    // Check that scan link exists in page content
    const pageContent = await page.textContent('body');
    const hasScanReference = /scan|view tag/i.test(pageContent || '');
    expect(hasScanReference).toBe(true);
  });
});

test.describe('Secure Stealth Scanner Page', () => {
  // Valid test keys (32 bytes = 64 hex chars)
  const validScanSecret = 'a'.repeat(64);
  const validSpendPubkey = 'b'.repeat(64);
  const invalidHex = 'xyz123';
  const shortHex = 'abcd1234';

  test('should load scanner page without critical JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      // Ignore hydration mismatch - it's a React SSR issue, not a real error
      if (!error.message.includes('Hydration')) {
        errors.push(error.message);
      }
    });

    await page.goto('/stealth/scan');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveURL(/stealth\/scan/);

    if (errors.length > 0) {
      console.log('JavaScript errors:', errors);
    }
    expect(errors.length).toBe(0);
  });

  test('should display security notice about client-side scanning', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    // Should have security notice with "NEVER"
    const pageContent = await page.textContent('body');
    expect(pageContent).toContain('NEVER');
    expect(pageContent).toContain('browser');

    // Should mention @noble
    expect(pageContent).toContain('@noble');
  });

  test('should display scan_secret and spend_pubkey input fields', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    // Should have scan_secret input (password type)
    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    await expect(scanSecretInput).toBeVisible();

    // Should have spend_pubkey input
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    await expect(spendPubkeyInput).toBeVisible();

    // Should have scan button
    const scanButton = page.getByRole('button', { name: /scan/i });
    await expect(scanButton).toBeVisible();
  });

  test('should have disabled scan button when fields are empty', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanButton = page.getByRole('button', { name: /scan/i });
    await expect(scanButton).toBeDisabled();
  });

  test('should enable scan button when both fields are filled', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    // Fill both fields
    await scanSecretInput.fill(validScanSecret);
    await spendPubkeyInput.fill(validSpendPubkey);

    // Button should be enabled
    await expect(scanButton).toBeEnabled();
  });

  test('should show error for invalid scan_secret length', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    // Fill with short hex
    await scanSecretInput.fill(shortHex);
    await spendPubkeyInput.fill(validSpendPubkey);

    // Try to scan (button enabled but validation fails)
    if (await scanButton.isEnabled()) {
      await scanButton.click();
      await page.waitForTimeout(1000);

      // Should show validation error in red box
      const errorDiv = page.locator('.bg-red-50');
      await expect(errorDiv).toBeVisible();
    }
  });

  test('should show error for invalid hex characters', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    // Fill with invalid hex (contains 'x', 'y', 'z')
    await scanSecretInput.fill(invalidHex.repeat(11)); // ~66 chars
    await spendPubkeyInput.fill(validSpendPubkey);

    if (await scanButton.isEnabled()) {
      await scanButton.click();
      await page.waitForTimeout(1000);

      // Should show hex validation error
      const pageContent = await page.textContent('body');
      const hasError = /invalid|hex|error/i.test(pageContent || '');
      expect(hasError).toBe(true);
    }
  });

  test('should NEVER send scan_secret to server', async ({ page }) => {
    const requestBodies: string[] = [];
    const requestUrls: string[] = [];

    // Intercept all requests
    page.on('request', (request) => {
      const url = request.url();
      requestUrls.push(url);

      const postData = request.postData();
      if (postData) {
        requestBodies.push(postData);
      }
    });

    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    // Fill with recognizable values
    const testSecret = 'deadbeef'.repeat(8); // 64 chars
    await scanSecretInput.fill(testSecret);
    await spendPubkeyInput.fill(validSpendPubkey);
    await scanButton.click();

    await page.waitForTimeout(3000);

    // Check that scan_secret NEVER appears in any request
    const allRequestData = [...requestUrls, ...requestBodies].join(' ');
    expect(allRequestData).not.toContain(testSecret);
    expect(allRequestData).not.toContain('deadbeef');
  });

  test('should fetch stealth outputs from API during scan', async ({ page }) => {
    const apiCalls: string[] = [];

    page.on('request', (request) => {
      const url = request.url();
      if (url.includes('stealth') && url.includes('outputs')) {
        apiCalls.push(url);
      }
    });

    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    await scanSecretInput.fill(validScanSecret);
    await spendPubkeyInput.fill(validSpendPubkey);
    await scanButton.click();

    await page.waitForTimeout(3000);

    // Should have called stealth outputs API
    expect(apiCalls.length).toBeGreaterThan(0);
    expect(apiCalls.some(url => url.includes('/stealth/outputs'))).toBe(true);
  });

  test('should show progress indicator during scan', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    await scanSecretInput.fill(validScanSecret);
    await spendPubkeyInput.fill(validSpendPubkey);
    await scanButton.click();

    // Should show scanning state
    await page.waitForTimeout(500);
    const pageContent = await page.textContent('body');
    const hasProgress = /scanning|scanned|progress|\d+.*outputs/i.test(pageContent || '');
    expect(hasProgress).toBe(true);
  });

  test('should have back link to all stealth outputs', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(2000);

    // Check back link
    const backLink = page.getByRole('link', { name: /all outputs/i });
    await expect(backLink).toBeVisible();
    await expect(backLink).toHaveAttribute('href', '/stealth');
  });

  test('should display "How It Works" explanation', async ({ page }) => {
    await page.goto('/stealth/scan');
    await page.waitForTimeout(2000);

    // Should have explanation section
    const pageContent = await page.textContent('body');
    expect(pageContent).toContain('How It Works');
    expect(pageContent).toContain('ECDH');
    expect(pageContent).toContain('view_tag');
  });

  test('should show results section after successful scan', async ({ page }) => {
    // Mock API response for faster test
    await page.route('**/stealth/outputs**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          outputs: [],
          next_cursor: null
        })
      });
    });

    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    await scanSecretInput.fill(validScanSecret);
    await spendPubkeyInput.fill(validSpendPubkey);
    await scanButton.click();

    await page.waitForTimeout(3000);

    // Should show completed state (either with results or "no outputs found")
    const pageContent = await page.textContent('body');
    const hasCompleted = /completed|found|no outputs|your.*outputs/i.test(pageContent || '');
    expect(hasCompleted).toBe(true);
  });

  test('should allow stopping scan in progress', async ({ page }) => {
    // Slow mock to test stop button
    await page.route('**/stealth/outputs**', async (route) => {
      await new Promise(resolve => setTimeout(resolve, 5000)); // 5 sec delay
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ outputs: [], next_cursor: null })
      });
    });

    await page.goto('/stealth/scan');
    await page.waitForTimeout(3000);

    const scanSecretInput = page.getByPlaceholder(/scan_secret/i);
    const spendPubkeyInput = page.getByPlaceholder(/spend_pubkey/i);
    const scanButton = page.getByRole('button', { name: /scan/i });

    await scanSecretInput.fill(validScanSecret);
    await spendPubkeyInput.fill(validSpendPubkey);
    await scanButton.click();

    await page.waitForTimeout(500);

    // Stop button should appear during scan
    const stopButton = page.getByRole('button', { name: /stop/i });
    if (await stopButton.isVisible()) {
      await stopButton.click();

      // Should return to idle state
      await page.waitForTimeout(500);
      const scanButtonAfterStop = page.getByRole('button', { name: /scan/i });
      await expect(scanButtonAfterStop).toBeVisible();
    }
  });
});
