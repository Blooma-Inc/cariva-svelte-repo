export const sample: LinkedTenantPatientDetails = {
	uid: 'link-example',
	tenant_uid: 'tenant-example',
	patient_uid: 'patient-example',
	patient_no: 'CAR/DEMO/2026/001',
	imported_patient_no: null,
	source: 'registration',
	created_at: '2026-06-12T09:00:00Z',
	updated_at: '2026-11-20T10:00:00Z',
	patient: {
		uid: 'patient-example',
		first_name: 'Amara',
		last_name: 'Okafor',
		other_name: null,
		date_of_birth: '1992-03-15',
		birth_date_precision: 'exact',
		gender: 'female',
		created_at: '2026-06-12T09:00:00Z',
		updated_at: '2026-11-20T10:00:00Z',
		personal_detail: {
			nationality: 'Nigerian',
			state_of_origin: 'Enugu',
			lga_of_origin: 'Enugu North',
			religion: 'Christianity',
			occupation: 'Software engineer',
			education_level: 'University'
		},
		contacts: [
			{
				primary_phone: '+234 000 000 0000',
				secondary_phone: null,
				email: 'amara@example.com',
				is_primary: true
			}
		],
		addresses: [
			{
				address: '12 Example Street',
				lga: null,
				state: 'Abuja',
				country: 'Nigeria',
				zip_code: null,
				is_current: true
			}
		],
		contact_persons: [
			{
				role: 'emergency_contact',
				priority: 1,
				full_name: 'Chidi Okafor',
				relationship_to_patient: 'Sibling',
				primary_phone: '+234 000 000 0001',
				secondary_phone: null,
				email: null,
				street_address: 'Abuja, Nigeria'
			},
			{
				role: 'next_of_kin',
				priority: 1,
				full_name: 'Nneka Okafor',
				relationship_to_patient: 'Parent',
				primary_phone: '+234 000 000 0002',
				secondary_phone: null,
				email: null,
				street_address: null
			}
		],
		insurances: [
			{
				insurance_type: 'private',
				provider_name: 'Example Health Plan',
				enrollee_id: 'DEMO-0001',
				plan_name: 'Standard',
				is_primary: true
			}
		]
	}
};
