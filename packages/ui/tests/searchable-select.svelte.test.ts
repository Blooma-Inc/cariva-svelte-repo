import { expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Fixture from './searchable-select-fixture.svelte';

it('searches locally, skips disabled options, selects with keyboard and restores focus', async () => {
  const onValueChange = vi.fn();
  render(Fixture, { onValueChange });
  const trigger = page.getByRole('combobox', { name: 'Practitioner', exact: true });
  await trigger.click();
  const search = page.getByRole('combobox', { name: 'Search practitioner', exact: true });
  await expect.element(search).toHaveFocus();
  await search.fill('BOLA');
  await expect.element(page.getByRole('option', { name: 'Bola' })).toBeVisible();
  await expect.element(page.getByRole('option', { name: 'Ada' })).not.toBeInTheDocument();
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(onValueChange).toHaveBeenLastCalledWith('b');
  await expect.element(page.getByRole('dialog', { name: 'Practitioner' })).not.toBeInTheDocument();
  await expect.element(trigger).toHaveTextContent('Bola');
  await expect.element(trigger).toHaveFocus();
});

it('keeps the selected label after the remote options change and forwards searches without local filtering', async () => {
  const onSearchChange = vi.fn();
  const screen = render(Fixture, { filterMode: 'remote', onSearchChange });
  const trigger = page.getByRole('combobox', { name: 'Practitioner', exact: true });
  await trigger.click();
  await page.getByRole('option', { name: 'Ada', exact: true }).click();
  await screen.rerender({ options: [{ value: 'c', label: 'Chidi' }] });
  await expect.element(trigger).toHaveTextContent('Ada');
  await trigger.click();
  await page.getByRole('combobox', { name: 'Search practitioner', exact: true }).fill('unmatched');
  expect(onSearchChange).toHaveBeenLastCalledWith('unmatched');
  await expect.element(page.getByRole('option', { name: 'Chidi' })).toBeVisible();
  await userEvent.keyboard('{Escape}');
  await expect.element(trigger).toHaveTextContent('Ada');
});

it('shows loading, empty, no-result and error states, retry and load more within the panel', async () => {
  const onRetry = vi.fn();
  const onLoadMore = vi.fn();
  const screen = render(Fixture, { options: [], isLoading: true });
  await page.getByRole('combobox', { name: 'Practitioner', exact: true }).click();
  await expect.element(page.getByText('Loading options…', { exact: true })).toBeVisible();
  await screen.rerender({ isLoading: false });
  await expect.element(page.getByText('No options available.', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Search practitioner', exact: true }).fill('missing');
  await expect.element(page.getByText('No matching options.', { exact: true })).toBeVisible();
  await screen.rerender({ error: 'Request failed', onRetry });
  await page.getByRole('button', { name: 'Try again' }).click();
  expect(onRetry).toHaveBeenCalledOnce();
  await screen.rerender({
    error: '',
    search: '',
    options: [{ value: 'a', label: 'Ada' }],
    hasMore: true,
    onLoadMore
  });
  await page.getByRole('button', { name: 'Load more', exact: true }).click();
  expect(onLoadMore).toHaveBeenCalledOnce();
  await screen.rerender({ isLoadingMore: true });
  await expect.element(page.getByRole('button', { name: 'Loading more…' })).toBeDisabled();
});

it('preserves the portal theme and does not open when disabled', async () => {
  const screen = render(Fixture, { disabled: true });
  const trigger = page.getByRole('combobox', { name: 'Practitioner', exact: true });
  await expect.element(trigger).toBeDisabled();
  await screen.rerender({ disabled: false });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Practitioner' });
  await expect.element(dialog).toHaveClass(/dark/);
  await expect
    .element(dialog)
    .toHaveAttribute('style', expect.stringContaining('--primary: rgb(30, 120, 100)'));
});
