import { expect, test, type Page } from '@playwright/test';

/** Presses on-screen keys by their accessible name (click on desktop, tap on touch devices). */
async function press(page: Page, ...keys: string[]) {
  const isTouch = test.info().project.use.hasTouch === true;
  for (const name of keys) {
    const key = page.getByRole('button', { name, exact: true });
    if (isTouch) await key.tap();
    else await key.click();
  }
}

async function paste(page: Page, text: string) {
  await page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData('text', value);
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

const display = (page: Page) => page.getByTestId('display');
const expression = (page: Page) => page.getByTestId('expression');
const notice = (page: Page) => page.getByTestId('notice');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(display(page)).toHaveText('0');
});

test.describe('on-screen keys', () => {
  test('addition', async ({ page }) => {
    await press(page, '1', '2', 'Plus', '3', 'Equals');
    await expect(display(page)).toHaveText('15');
    await expect(expression(page)).toHaveText('12 + 3 =');
  });

  test('subtraction into negative', async ({ page }) => {
    await press(page, '3', 'Minus', '8', 'Equals');
    await expect(display(page)).toHaveText('-5');
  });

  test('multiplication with decimals', async ({ page }) => {
    await press(page, '2', 'Decimal point', '5', 'Multiply', '4', 'Equals');
    await expect(display(page)).toHaveText('10');
  });

  test('division', async ({ page }) => {
    await press(page, '1', 'Divide', '4', 'Equals');
    await expect(display(page)).toHaveText('0.25');
  });

  test('floating point noise is removed: 0.1 + 0.2 = 0.3', async ({ page }) => {
    await press(page, 'Decimal point', '1', 'Plus', 'Decimal point', '2', 'Equals');
    await expect(display(page)).toHaveText('0.3');
  });

  test('negative operand with toggle sign', async ({ page }) => {
    await press(page, '6', 'Toggle sign', 'Multiply', '7', 'Equals');
    await expect(display(page)).toHaveText('-42');
  });

  test('chained operations and pending operator highlight', async ({ page }) => {
    await press(page, '2', 'Plus', '3');
    await press(page, 'Multiply');
    await expect(expression(page)).toHaveText('5 ×');
    await expect(page.getByRole('button', { name: 'Multiply' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Plus' })).toHaveAttribute('aria-pressed', 'false');
    await press(page, '4', 'Equals');
    await expect(display(page)).toHaveText('20');
  });

  test('backspace and clear', async ({ page }) => {
    await press(page, '1', '2', '3', 'Backspace');
    await expect(display(page)).toHaveText('12');
    await press(page, 'Clear');
    await expect(display(page)).toHaveText('0');
    await expect(expression(page)).toHaveText('');
  });
});

test.describe('input validation in the UI', () => {
  test('a second decimal point is blocked with a notice', async ({ page }) => {
    await press(page, '3', 'Decimal point', '1', 'Decimal point', '4');
    await expect(display(page)).toHaveText('3.14');
    await press(page, 'Decimal point');
    await expect(notice(page)).toContainText('one decimal point');
  });

  test('the 16th digit is blocked with a notice', async ({ page }) => {
    await press(page, ...'1234567890123456'.split(''));
    await expect(display(page)).toHaveText('123456789012345');
    await expect(notice(page)).toContainText('15 digits');
  });

  test('leading zeros are not accepted', async ({ page }) => {
    await press(page, '0', '0', '7');
    await expect(display(page)).toHaveText('7');
  });

  test('the notice disappears after a moment', async ({ page }) => {
    await press(page, '1', 'Decimal point', 'Decimal point');
    await expect(notice(page)).not.toBeEmpty();
    await expect(notice(page)).toBeEmpty({ timeout: 5000 });
  });

  test('division by zero shows an error, the next digit recovers', async ({ page }) => {
    await press(page, '5', 'Divide', '0', 'Equals');
    await expect(display(page)).toHaveText('Cannot divide by zero.');
    await press(page, '8');
    await expect(display(page)).toHaveText('8');
  });

  test('overflow shows an error', async ({ page }) => {
    await press(page, ...'99999999'.split(''), 'Multiply', ...'99999999'.split(''), 'Equals');
    await expect(display(page)).toHaveText('Result is too large.');
  });
});

test.describe('paste', () => {
  test('a valid number is accepted and normalized', async ({ page }) => {
    await paste(page, '  -.75 ');
    await expect(display(page)).toHaveText('-0.75');
    await press(page, 'Multiply', '4', 'Equals');
    await expect(display(page)).toHaveText('-3');
  });

  for (const text of ['abc', '1e5', '3,14', '12+3']) {
    test(`invalid text ${JSON.stringify(text)} is rejected`, async ({ page }) => {
      await press(page, '7');
      await paste(page, text);
      await expect(display(page)).toHaveText('7');
      await expect(notice(page)).toContainText('Paste rejected');
    });
  }
});

test.describe('physical keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop only');

  test('typing an expression and Enter', async ({ page }) => {
    await page.keyboard.type('12.5*4');
    await page.keyboard.press('Enter');
    await expect(display(page)).toHaveText('50');
  });

  test('negative right operand: 5 * -3', async ({ page }) => {
    await page.keyboard.type('5*-3=');
    await expect(display(page)).toHaveText('-15');
  });

  test('Backspace, Escape', async ({ page }) => {
    await page.keyboard.type('987');
    await page.keyboard.press('Backspace');
    await expect(display(page)).toHaveText('98');
    await page.keyboard.press('Escape');
    await expect(display(page)).toHaveText('0');
  });

  test('letters and other keys are ignored', async ({ page }) => {
    await page.keyboard.type('4a b,e%');
    await expect(display(page)).toHaveText('4');
  });

  test('Enter does not double-trigger a focused key', async ({ page }) => {
    await press(page, '2', 'Plus', '3'); // "3" keeps focus after the click
    await page.keyboard.press('Enter');
    await expect(display(page)).toHaveText('5');
    await expect(expression(page)).toHaveText('2 + 3 =');
  });

  test('a pressed key is highlighted', async ({ page }) => {
    await page.keyboard.press('7');
    await expect(page.getByRole('button', { name: '7', exact: true })).toHaveClass(/is-pressed/);
  });
});

test.describe('theme', () => {
  test('toggles dark mode and remembers it after reload', async ({ page }) => {
    const html = page.locator('html');
    const before = await page.evaluate(() =>
      window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    );
    const after = before === 'dark' ? 'light' : 'dark';

    await press(page, 'Toggle dark mode');
    await expect(html).toHaveAttribute('data-theme', after);
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', after);
  });
});

test.describe('layout & accessibility', () => {
  test('every key has an accessible name', async ({ page }) => {
    const buttons = page.getByRole('button');
    const count = await buttons.count();
    expect(count).toBe(20); // 19 keys + theme toggle
    for (let i = 0; i < count; i++) {
      const name = (await buttons.nth(i).getAttribute('aria-label')) ?? (await buttons.nth(i).textContent());
      expect(name?.trim()).toBeTruthy();
    }
  });

  test('no horizontal scrolling and keys are comfortable touch targets', async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await page.getByRole('button', { name: '5', exact: true }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(48);
    expect(box?.height).toBeGreaterThanOrEqual(48);
  });

  test('the whole keypad is visible without scrolling', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Equals' })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Clear' })).toBeInViewport();
  });
});
