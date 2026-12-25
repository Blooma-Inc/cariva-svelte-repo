interface IdentityCorrection {
	uid: string;
	patient_uid: string;
	revision: number;
	base_revision: number;
	current_identity_revision: number;
	stale: boolean;
	status: 'pending' | 'approved' | 'rejected' | 'cancelled';
	origin: 'tenant' | 'platform';
	changes?: Record<string, unknown> | null;
	current_identity?: Record<string, unknown> | null;
	proposal_hash?: string | null;
	reason?: string | null;
	verification_method?: string | null;
	verification_reference?: string | null;
	decision_reason?: string | null;
	created_at: string;
	decided_at: string | null;
	outcome?: 'applied' | 'pending_review' | null;
	demographic_review_ambiguous: boolean;
	demographic_candidate_uids?: string[];
	allowed_actions?: string[];
}
interface IdentityCorrectionPage {
	items: IdentityCorrection[];
	total: number;
	offset: number;
	limit: number;
}
type CorrectionAction = 'approve' | 'reject' | 'cancel';
