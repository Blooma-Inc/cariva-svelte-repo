import { expect, it, vi } from 'vitest';
import server from './index';
import { postChangePwd } from './auth';
vi.mock('$lib/requests/index', () => ({ default: { post: vi.fn() } }));
it('sends only the documented password fields without altering their values', async () => {
	const payload = {
		old_password: ' previous ',
		new_password: ' next ',
		confirm_password: ' next '
	};
	await postChangePwd(payload);
	expect(server.post).toHaveBeenCalledWith('/auth/change-password', {
		old_password: ' previous ',
		new_password: ' next '
	});
});
