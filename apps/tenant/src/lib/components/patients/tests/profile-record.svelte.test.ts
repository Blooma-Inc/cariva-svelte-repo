import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import RecordForm from '../profile-record-form.svelte';
import '../../../../routes/layout.css';

const props = (record: object | null, onSave = vi.fn()) => ({
	section: 'addresses' as const,
	record,
	busy: false,
	blocked: false,
	onSave,
	onBack: vi.fn()
});
it('does not ask for a postal code on a new address', async () => {
	render(RecordForm, props(null));
	await expect.element(page.getByLabelText('Street address')).toBeVisible();
	await expect.element(page.getByLabelText(/Postal code/)).not.toBeInTheDocument();
});
it('keeps showing and saving a postal code that is already recorded', async () => {
	const onSave = vi.fn();
	render(
		RecordForm,
		props(
			{ address: '12 Bode Thomas', state: 'Lagos', zip_code: '101241', is_current: true },
			onSave
		)
	);
	await expect.element(page.getByLabelText(/Postal code/)).toHaveValue('101241');
	await page.getByLabelText('Street address').fill('14 Bode Thomas');
	await page.getByRole('button', { name: /save|review|update/i }).click();
	await expect.poll(() => onSave.mock.calls.length).toBe(1);
	expect(onSave.mock.calls[0][0]).toMatchObject({ address: '14 Bode Thomas', zip_code: '101241' });
});
