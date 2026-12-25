import { encounters } from '$lib/hooks/encounters/fetch-key-factory';

export const investigations = {
	reports(scope: InvestigationCareContext, params: object = {}) {
		return {
			path: `/investigations/${scope.orderUid}/reports`,
			params,
			keys: (session: string) =>
				[...investigations.all(scope), 'reports', scope.orderUid, params, session] as const
		};
	},
	careAction(scope: InvestigationCareContext, action: InvestigationCareAction, reportUid?: string) {
		const root = investigations.detail(scope, scope.orderUid).path;
		const paths = {
			accept: `${root}/accept`,
			collect: `${root}/specimens`,
			not_performed: `${root}/not-performed`,
			draft_create: `${root}/reports`,
			draft_update: `${root}/reports/${reportUid}`,
			report_release: `${root}/reports/${reportUid}/release`,
			report_correct: `${root}/reports/${reportUid}/corrections`,
			report_withdraw: `${root}/reports/${reportUid}/entered-in-error`,
			report_review: `${root}/reports/${reportUid}/reviews`
		};
		return paths[action];
	},
	collectors<T extends object>(
		scope: Pick<InvestigationScope, 'tenantUid' | 'branchUid'>,
		params: T
	) {
		return {
			path: `/investigations/branch/${scope.branchUid}/collectors`,
			params,
			keys: () => ['investigation-collectors', scope.tenantUid, scope.branchUid] as const
		};
	},
	collections(tenant: string) {
		return ['investigation-collections', tenant] as const;
	},
	collection(scope: InvestigationCollectionScope, params: InvestigationCollectionParams) {
		return {
			path:
				scope.kind === 'patient'
					? `/patients/${scope.patientUid}/investigations`
					: scope.kind === 'laboratory'
						? `/laboratory/branch/${scope.branchUid}/orders`
						: `/investigations/branch/${scope.branchUid}/worklist`,
			params,
			keys: (session: string) =>
				[...investigations.collections(scope.tenantUid), scope, params, session] as const
		};
	},
	all(scope: InvestigationScope) {
		return [
			...encounters.all(scope.tenantUid, scope.branchUid),
			'investigations',
			scope.encounterUid,
			scope.patientUid,
			scope.linkUid
		] as const;
	},
	list(scope: InvestigationScope, params: object = {}) {
		return {
			path: `/encounters/branch/${scope.branchUid}/${scope.encounterUid}/investigations`,
			params,
			keys: (session: string) => [...investigations.all(scope), 'list', params, session] as const
		};
	},
	detail(scope: InvestigationScope, uid: string) {
		return {
			path: `/investigations/${uid}`,
			keys: (session: string) => [...investigations.all(scope), 'detail', uid, session] as const
		};
	},
	catalogue<T extends object>(tenant: string, session: string, params: T) {
		return {
			path: '/investigation-catalogue',
			params,
			keys: () => ['investigation-catalogue', tenant, session, params] as const
		};
	}
};
