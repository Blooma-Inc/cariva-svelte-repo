import { ChangePasswordSchema, type TChangePasswordSchema } from '$routes/auth/validator';
import type { QueryClient } from '@tanstack/svelte-query';
import { goto } from '$app/navigation';
import { decodeJwt } from 'jose';
import ROUTES from '$lib/configs/routes.svelte';
import {
	getCurrentUser,
	postChangePwd,
	postLogout,
	postLogoutAll,
	getNewAccessToken,
	postLogin,
	postVerify2FATOTP,
	getSetup2FA,
	postEnable2FA,
	postVerifyEmail,
	postResendEmailVerification,
	postResetPwd,
	postForgotPwd
} from '$lib/requests/auth';
import { parseError } from '$lib/utils/errorHandler';
import initializer from '$lib/utils/initializers';
import { toast } from '@cariva/ui/components/toast/index.js';
import type {
	TAuthSchema,
	TLoginSchema,
	TResetPasswordSchema
} from '../../../routes/auth/validator';
import { AppModals } from '../app/modal-types';
import type { RootStore } from '../index.svelte';
import type { UserProfileType } from '$routes/(protected)/profile/modals/profile-form-modal.svelte';
import { patchUpdateUser } from '$lib/requests/user';
import type { EnableTFASchemaType } from '$lib/components/modals/enable-tfa-modal.svelte';
import type { TFAVerificationSchemaType } from '$lib/components/modals/tfa-verification-modal.svelte';

const INIT_IS_LOADING = {
	isLogingIn: false,
	isLogingOut: false,
	isRefreshing: false,
	isUpdatingProfile: false,
	isChangingPassword: false,
	isEnablingTFA: false,
	isVerifyingEmail: false,
	isResettingPassword: false,
	isRequestingPasswordReset: false
};

class AuthStore {
	rootStore: RootStore;
	sessionVersion = $state(0);
	queryClient: Pick<QueryClient, 'clear'> | null = null;

	get sessionKey() {
		try {
			const { user } = decodeJwt<{
				user: { uid: string; tenant_uid?: string; branch_uid?: string };
			}>(this.accessToken);
			return user.uid
				? JSON.stringify([user.uid, user.tenant_uid, user.branch_uid, this.sessionVersion])
				: '';
		} catch {
			return '';
		}
	}

	clearSession() {
		this.loaders.isChangingPassword = false;
		this.errors.isChangingPassword = '';
		this.sessionVersion += 1;
		this.queryClient?.clear();
		this.accessToken = '';
		this.user = {};
		this.refreshPromise = null;
		this.loaders.isRefreshing = false;
		this.rootStore.PermissionStore.clear();
		this.rootStore.AppStore.toggleModals({});
	}

	accessToken = $state<string>('');
	userEmail = $state('');
	refreshPromise: Promise<string> | null = $state(null);
	user = $state<Partial<UserItem>>({});
	loaders = $state({ ...INIT_IS_LOADING });
	errors = $state(initializer(this.loaders, ''));

	constructor(rootStore: RootStore) {
		this.rootStore = rootStore;
	}

	async grantAccess(data: CarivaServerResp<TAuthSchema>, cb?: (url?: string) => void) {
		const result = data.data.result;
		if (data.data.access_token) {
			this.clearSession();
			this.accessToken = data.data.access_token;
		}
		switch (result) {
			case 'success': {
				const version = this.sessionVersion;
				const { data: userData } = await getCurrentUser();
				if (version !== this.sessionVersion) throw new Error('Session changed.');
				const claims = decodeJwt<TokenModel>(this.accessToken);
				this.user = { ...userData.data, scope: claims.user.scope };
				cb?.();
				toast.success('Sucessful!');
				break;
			}
			case 'account_inactive':
				this.rootStore.AppStore.toggleModals({
					open: true,
					name: AppModals.DEACTIVATED_ACCOUNT_MODAL
				});
				break;
			case 'email_not_verified':
				this.rootStore.AppStore.toggleModals({
					open: true,
					name: AppModals.REQUEST_EMAIL_VERIFICATION_MODAL
				});
				break;
			case 'account_locked':
				this.rootStore.AppStore.toggleModals({
					open: true,
					name: AppModals.ACCOUNT_LOCKED_MODAL,
					remaining_time_in_seconds: data.meta as unknown as number
				});
				break;
			case 'requires_2fa':
				this.rootStore.AppStore.toggleModals({
					open: true,
					name: AppModals.TFA_VERIFICATION_MODAL
				});
				break;
			case 'requires_password_reset':
				await goto(ROUTES.RESET_PWD.resolve({ token: this.accessToken }));
				break;
			default:
				toast.info('Unknown error.');
		}
	}

	async login(payload: TLoginSchema, cb: () => void) {
		this.loaders.isLogingIn = true;
		this.errors.isLogingIn = '';
		try {
			const { data } = (await postLogin(payload)) as { data: CarivaServerResp<TAuthSchema> };
			this.userEmail = payload.email;
			await this.grantAccess(data, cb);
		} catch (error) {
			this.errors.isLogingIn = parseError(error);
			toast.error(this.errors.isLogingIn);
		} finally {
			this.loaders.isLogingIn = false;
		}
	}

	async fetchNewToken() {
		if (this.refreshPromise) return this.refreshPromise;

		const version = this.sessionVersion;
		this.loaders.isRefreshing = true;
		this.refreshPromise = (async () => {
			try {
				const { data } = (await getNewAccessToken()) as { data: CarivaServerResp<TAuthSchema> };
				if (version !== this.sessionVersion) throw new Error('Session changed.');
				this.accessToken = data.data.access_token;
				return data.data.access_token;
			} catch (error) {
				if (version === this.sessionVersion) this.errors.isRefreshing = parseError(error);
				throw error;
			} finally {
				if (version === this.sessionVersion) {
					this.loaders.isRefreshing = false;
					this.refreshPromise = null;
				}
			}
		})();

		return this.refreshPromise;
	}

	async bootstrap() {
		const version = this.sessionVersion;
		try {
			await this.fetchNewToken();
			const { data } = await getCurrentUser();
			if (version !== this.sessionVersion) throw new Error('Session changed.');
			const claims = decodeJwt<TokenModel>(this.accessToken);
			this.user = { ...data.data, scope: claims.user.scope };
		} catch (error) {
			if (version === this.sessionVersion) this.clearSession();
			throw error;
		}
	}

	async logout(cb?: () => void) {
		const version = this.sessionVersion;
		try {
			await postLogout();
			cb?.();
		} catch (error) {
			this.errors.isLogingOut = parseError(error);
		} finally {
			if (version === this.sessionVersion) {
				this.clearSession();
				this.userEmail = '';
				await goto(ROUTES.LOGIN.resolve(), { replaceState: true });
			}
		}
	}

	async logoutAll() {
		const version = this.sessionVersion;
		try {
			await postLogoutAll();
		} catch (error) {
			this.errors.isLogingOut = parseError(error);
		} finally {
			if (version === this.sessionVersion) {
				this.clearSession();
				this.userEmail = '';
				await goto(ROUTES.LOGIN.resolve(), { replaceState: true });
			}
		}
	}

	async changePassword(payload: TChangePasswordSchema) {
		if (this.loaders.isChangingPassword) return false;
		const session = this.sessionKey;
		this.errors.isChangingPassword = '';
		if (!session) {
			this.errors.isChangingPassword = 'Sign in again before changing your password.';
			return false;
		}
		this.loaders.isChangingPassword = true;
		try {
			const validated = ChangePasswordSchema.parse(payload);
			const { data } = await postChangePwd(validated);
			if (session !== this.sessionKey) return false;
			if (data.data !== true) throw new Error('The password change could not be confirmed.');
			toast.success('Password changed successfully.');
			return true;
		} catch (error) {
			if (session === this.sessionKey) this.errors.isChangingPassword = parseError(error);
			return false;
		} finally {
			if (session === this.sessionKey) this.loaders.isChangingPassword = false;
		}
	}

	async updateUser(payload: Partial<UserProfileType>, cb?: () => void) {
		this.loaders.isUpdatingProfile = true;
		this.errors.isUpdatingProfile = '';
		try {
			const { data } = (await patchUpdateUser(payload)) as { data: CarivaServerResp<boolean> };
			toast.success(data.message);
			cb?.();
		} catch (error) {
			this.errors.isUpdatingProfile = parseError(error);
			toast.error(this.errors.isUpdatingProfile);
		} finally {
			this.loaders.isUpdatingProfile = false;
		}
	}

	async setup2FA() {
		this.loaders.isEnablingTFA = true;
		this.errors.isEnablingTFA = '';
		try {
			const { data } = (await getSetup2FA()) as { data: CarivaServerResp<Enable2FA> };
			toast.success(data.message);
			this.rootStore.AppStore.toggleModals({
				open: true,
				name: AppModals.SETUP_TFA_MODAL,
				qr_code_url: data.data.qr_code_url
			});
		} catch (error) {
			this.errors.isEnablingTFA = parseError(error);
			toast.error(this.errors.isEnablingTFA);
		} finally {
			this.loaders.isEnablingTFA = false;
		}
	}

	async enable2FA(payload: EnableTFASchemaType, cb?: () => void) {
		this.loaders.isEnablingTFA = true;
		this.errors.isEnablingTFA = '';
		try {
			const { data } = (await postEnable2FA(payload)) as { data: CarivaServerResp<Array<string>> };
			toast.success(data.message);
			cb?.();
			this.rootStore.AppStore.toggleModals({
				open: true,
				name: AppModals.TFA_BACKUP_CODES,
				codes: data.data.join(' ')
			});
		} catch (error) {
			this.errors.isEnablingTFA = parseError(error);
			toast.error(this.errors.isEnablingTFA);
		} finally {
			this.loaders.isEnablingTFA = false;
		}
	}

	async verifyTFATOTP(payload: TFAVerificationSchemaType, cb?: () => void) {
		this.loaders.isLogingIn = true;
		this.errors.isLogingIn = '';
		try {
			const { data } = (await postVerify2FATOTP(payload, this.accessToken)) as {
				data: CarivaServerResp<TAuthSchema>;
			};
			toast.success(data.message);
			await this.grantAccess(data, cb);
		} catch (error) {
			this.errors.isLogingIn = parseError(error);
			toast.error(this.errors.isLogingIn);
		} finally {
			this.loaders.isLogingIn = false;
		}
	}

	async verifyEmail(token: string, cb?: () => void) {
		this.loaders.isVerifyingEmail = true;
		this.errors.isVerifyingEmail = '';
		try {
			const { data } = (await postVerifyEmail(token)) as { data: CarivaServerResp<boolean> };
			toast.success(data.message);
			cb?.();
			return true;
		} catch (error) {
			this.errors.isVerifyingEmail = parseError(error);
			toast.error(this.errors.isVerifyingEmail);

			return false;
		} finally {
			this.loaders.isVerifyingEmail = false;
		}
	}

	async resendEmailVerification(cb?: () => void) {
		this.loaders.isVerifyingEmail = true;
		this.errors.isVerifyingEmail = '';
		try {
			const { data } = (await postResendEmailVerification(this.userEmail)) as {
				data: CarivaServerResp<boolean>;
			};
			toast.success(data.message);
			cb?.();
		} catch (error) {
			this.errors.isVerifyingEmail = parseError(error);
			toast.error(this.errors.isVerifyingEmail);
		} finally {
			this.loaders.isVerifyingEmail = false;
		}
	}

	async forgotPwd(email: string, cb?: () => void) {
		this.loaders.isRequestingPasswordReset = true;
		this.errors.isRequestingPasswordReset = '';
		try {
			const { data } = await postForgotPwd({ email });
			toast.success(data.message);
			cb?.();
		} catch (error) {
			this.errors.isRequestingPasswordReset = parseError(error);
			toast.error(this.errors.isRequestingPasswordReset);
		} finally {
			this.loaders.isRequestingPasswordReset = false;
		}
	}

	async resetPwd(payload: TResetPasswordSchema, cb: () => void) {
		this.loaders.isResettingPassword = true;
		this.errors.isResettingPassword = '';
		try {
			const { data } = (await postResetPwd(payload)) as {
				data: CarivaServerResp<boolean>;
			};
			toast.success(data.message);
			cb?.();
		} catch (error) {
			this.errors.isResettingPassword = parseError(error);
			toast.error(this.errors.isResettingPassword);
		} finally {
			this.loaders.isResettingPassword = false;
		}
	}
}

export default AuthStore;
