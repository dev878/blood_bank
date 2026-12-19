export const ROLE_LABELS = {
  donor: 'Donor',
  hospital_admin: 'Hospital',
  blood_bank_staff: 'Blood Bank',
};

export const ROLE_HOME_ROUTES = {
  donor: '/donor/hub',
  hospital_admin: '/hospital/dashboard',
  blood_bank_staff: '/staff/dashboard',
};

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const COMPONENT_TYPES = ['Whole Blood', 'PRBC', 'Platelets', 'FFP'];

export function getRoleLabel(role) {
  return ROLE_LABELS[role] || 'User';
}

export function getHomeRoute(role) {
  return ROLE_HOME_ROUTES[role] || '/login';
}

export function formatAbhaId(value) {
  const digits = String(value || '').replace(/\D/g, '');
  let formatted = '';
  if (digits.length > 0) formatted += digits.substring(0, 2);
  if (digits.length > 2) formatted += '-' + digits.substring(2, 6);
  if (digits.length > 6) formatted += '-' + digits.substring(6, 10);
  if (digits.length > 10) formatted += '-' + digits.substring(10, 14);
  return formatted;
}
