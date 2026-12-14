import { test, expect } from '@playwright/test';

test.describe('WTF LivePulse E2E Tests', () => {
  test('1. Dashboard loads and displays all 10 gyms without console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('WTF LIVEPULSE')).toBeVisible();
    await expect(page.getByTestId('ws-status-indicator')).toContainText('WS LIVE');

    const options = await page.getByTestId('gym-dropdown').locator('option').count();
    expect(options).toBe(10);
    expect(errors).toEqual([]);
  });

  test('2. Switching gym in dropdown updates occupancy count and percentage', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('occupancy-count')).toBeVisible();

    // Select Bandra West (276 / 300 = 92%)
    await page.getByTestId('gym-dropdown').selectOption('11111111-1111-1111-1111-111111111103');
    await expect(page.getByTestId('occupancy-pct')).toContainText('92%');

    // Select Velachery (0 / 110 = 0%)
    await page.getByTestId('gym-dropdown').selectOption('11111111-1111-1111-1111-111111111110');
    await expect(page.getByTestId('occupancy-pct')).toContainText('0%');
  });

  test('3. Triggering simulator check-in updates activity feed via WebSocket within 2 seconds', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('ws-status-indicator')).toContainText('WS LIVE');

    await page.getByTestId('sim-toggle-btn').click();
    await expect(page.getByTestId('activity-feed-list')).toContainText('Ananya Iyer', {
      timeout: 2000,
    });
  });

  test('4. Incoming ANOMALY_DETECTED WebSocket event increments anomaly badge count', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.getByTestId('ws-status-indicator')).toContainText('WS LIVE');

    const initialText = await page.getByTestId('anomaly-badge-count').innerText();
    const initialCount = Number(initialText);

    const mockPort = process.env.MOCK_PORT || '3002';
    await request.post(`http://localhost:${mockPort}/api/test/trigger-anomaly`);

    await expect(page.getByTestId('anomaly-badge-count')).toHaveText(String(initialCount + 1), {
      timeout: 3000,
    });
  });
});
