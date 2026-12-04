import { beforeEach, expect, it, vi } from 'vitest';
import { postChangePwd } from '$lib/requests/auth';
import { toast } from '@cariva/ui/components/toast/index.js';
import { ChangePasswordSchema } from '$routes/auth/validator';
import AuthStore from './index.svelte';
import type { RootStore } from '../index.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/configs/routes.svelte', () => ({ default: {} }));
vi.mock('$lib/requests/auth', () => ({ postChangePwd: vi.fn() }));
vi.mock('$lib/requests/user', () => ({ patchUpdateUser: vi.fn() }));
vi.mock('@cariva/ui/components/toast/index.js', () => ({
	toast: { success: vi.fn(), error: vi.fn() }
}));
vi.mock('jose', () => ({ decodeJwt: () => ({ user: { uid: 'actor' } }) }));

const payload = {
	old_password: ' Previous secret ',
	new_password: ' New secret ',
	confirm_password: ' New secret '
};
function setup() {
	const root = {
		AppStore: { toggleModals: vi.fn(), currentTenant: {} },
		PermissionStore: { clear: vi.fn() }
	};
	const store = new AuthStore(root as unknown as RootStore);
	store.accessToken = 'token';
	return store;
}
beforeEach(() => vi.resetAllMocks());
it('preserves password whitespace and requires matching, different passwords', () => {
	expect(ChangePasswordSchema.parse(payload)).toEqual(payload);
	expect(
		ChangePasswordSchema.safeParse({ ...payload, confirm_password: 'different' }).success
	).toBe(false);
	expect(
		ChangePasswordSchema.safeParse({
			...payload,
			new_password: payload.old_password,
			confirm_password: payload.old_password
		}).success
	).toBe(false);
});
it('rejects invalid form values before sending a request', async () => {
	const store = setup();
	expect(await store.changePassword({ ...payload, confirm_password: '' })).toBe(false);
	expect(postChangePwd).not.toHaveBeenCalled();
	expect(store.errors.isChangingPassword).toContain('confirm_password');
});
it('confirms success and releases the submission guard', async () => {
	vi.mocked(postChangePwd).mockResolvedValue({ data: { data: true } } as never);
	const store = setup();
	expect(await store.changePassword(payload)).toBe(true);
	expect(store.loaders.isChangingPassword).toBe(false);
	expect(store.errors.isChangingPassword).toBe('');
	expect(toast.success).toHaveBeenCalledOnce();
});
it('shows the backend error for an incorrect current password', async () => {
	vi.mocked(postChangePwd).mockRejectedValue({
		isAxiosError: true,
		response: { status: 400, data: { message: 'Current password is incorrect.' } }
	});
	const store = setup();
	expect(await store.changePassword(payload)).toBe(false);
	expect(store.errors.isChangingPassword).toBe('Current password is incorrect.');
	expect(toast.success).not.toHaveBeenCalled();
});
it('does not report an unconfirmed response as success', async () => {
	vi.mocked(postChangePwd).mockResolvedValue({ data: { data: false } } as never);
	const store = setup();
	expect(await store.changePassword(payload)).toBe(false);
	expect(store.errors.isChangingPassword).toContain('could not be confirmed');
	expect(toast.success).not.toHaveBeenCalled();
});
it('blocks duplicate submissions and ignores a receipt after a session change', async () => {
	let finish!: (value: never) => void;
	vi.mocked(postChangePwd).mockImplementation(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			})
	);
	const store = setup();
	const pending = store.changePassword(payload);
	expect(store.loaders.isChangingPassword).toBe(true);
	expect(await store.changePassword(payload)).toBe(false);
	expect(postChangePwd).toHaveBeenCalledOnce();
	store.clearSession();
	finish({ data: { data: true } } as never);
	expect(await pending).toBe(false);
	expect(store.loaders.isChangingPassword).toBe(false);
	expect(store.errors.isChangingPassword).toBe('');
	expect(toast.success).not.toHaveBeenCalled();
});
