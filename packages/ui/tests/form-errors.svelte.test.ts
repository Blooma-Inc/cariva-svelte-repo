import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Fixture from './form-errors-fixture.svelte';

it('renders repeated validation messages once without a duplicate-key exception', async () => {
  render(Fixture);
  await expect.element(page.getByText('Enter the clinical note.', { exact: true })).toBeVisible();
});
