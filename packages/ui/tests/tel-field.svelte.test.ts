import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Fixture from './tel-field-fixture.svelte';

it('loads local Nigerian numbers, normalizes the bound value and initializes validity', async () => {
  render(Fixture, { value: '08031234567', initialFormat: 'national' });
  await expect
    .element(page.getByRole('textbox', { name: 'Phone number' }))
    .toHaveValue('0803 123 4567');
  await expect
    .element(page.getByRole('status', { name: 'Bound phone' }))
    .toHaveTextContent('+2348031234567');
  await expect
    .element(page.getByRole('status', { name: 'Phone validity' }))
    .toHaveTextContent('true');
});
it('updates and clears displayed text when the incoming value changes', async () => {
  const screen = render(Fixture, { value: '+2348031234567' });
  const input = page.getByRole('textbox', { name: 'Phone number' });
  await expect.element(input).toHaveValue('+234 803 123 4567');
  await screen.rerender({ value: '+447911123456' });
  await expect.element(input).toHaveValue('+44 7911 123456');
  await screen.rerender({ value: '' });
  await expect.element(input).toHaveValue('');
  await expect
    .element(page.getByRole('status', { name: 'Phone validity' }))
    .toHaveTextContent('false');
});
it('keeps partial input editable while publishing valid numbers in E.164', async () => {
  render(Fixture);
  const input = page.getByRole('textbox', { name: 'Phone number' });
  await input.fill('0');
  await expect.element(input).toHaveValue('0');
  await input.fill('08031234567');
  await expect
    .element(page.getByRole('status', { name: 'Bound phone' }))
    .toHaveTextContent('+2348031234567');
  await expect
    .element(page.getByRole('status', { name: 'Phone validity' }))
    .toHaveTextContent('true');
  await input.clear();
  await expect.element(page.getByRole('status', { name: 'Bound phone' })).toHaveTextContent('');
});
it('disables country editing for a readonly number', async () => {
  render(Fixture, { value: '+2348031234567', readonly: true });
  await expect
    .element(page.getByRole('textbox', { name: 'Phone number' }))
    .toHaveAttribute('readonly');
  await expect.element(page.getByRole('button')).toBeDisabled();
});
