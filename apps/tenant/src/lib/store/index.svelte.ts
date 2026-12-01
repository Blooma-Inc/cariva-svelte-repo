import PatientProfileStore from './patient-profile/index.svelte';
import AppointmentStore from './appointments/index.svelte';
import PractitionerAvailabilityStore from './practitioner-availability/index.svelte';
import BranchHealthcareServiceStore from './branch-healthcare-services/index.svelte';
import HealthcareServiceStore from './healthcare-services/index.svelte';
import AppStore from './app/index.svelte';
import AuthStore from './auth/index.svelte';
import BranchStore from './branch/index.svelte';
import EncounterStore from './encounter/index.svelte';
import FacilityStore from './facility/index.svelte';
import PatientStore from './patient/index.svelte';
import PermissionStore from './permissions/index.svelte';
import StaffStore from './staff/index.svelte';

export class RootStore {
	AppointmentStore: AppointmentStore;
	PractitionerAvailabilityStore: PractitionerAvailabilityStore;
	BranchHealthcareServiceStore: BranchHealthcareServiceStore;
	HealthcareServiceStore: HealthcareServiceStore;
	AppStore: AppStore;
	AuthStore: AuthStore;
	BranchStore: BranchStore;
	EncounterStore: EncounterStore;
	FacilityStore: FacilityStore;
	StaffStore: StaffStore;
	PatientStore: PatientStore;
	PatientProfileStore: PatientProfileStore;
	PermissionStore: PermissionStore;

	constructor() {
		this.AppointmentStore = new AppointmentStore(this);
		this.PractitionerAvailabilityStore = new PractitionerAvailabilityStore(this);
		this.BranchHealthcareServiceStore = new BranchHealthcareServiceStore(this);
		this.HealthcareServiceStore = new HealthcareServiceStore(this);
		this.AppStore = new AppStore(this);
		this.AuthStore = new AuthStore(this);
		this.BranchStore = new BranchStore(this);
		this.EncounterStore = new EncounterStore(this);
		this.FacilityStore = new FacilityStore(this);
		this.StaffStore = new StaffStore(this);
		this.PatientStore = new PatientStore(this);
		this.PatientProfileStore = new PatientProfileStore(this);
		this.PermissionStore = new PermissionStore(this);
	}
}

export const stores = new RootStore();
