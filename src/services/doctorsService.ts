import { apiRequest } from './api';

export interface DoctorSummary {
  id: number;
  fullName: string;
  specialty: string;
  appointmentsCount: number;
}

export async function getDoctors(specialty?: string): Promise<DoctorSummary[]> {
  const query = specialty && specialty.trim()
    ? `?specialty=${encodeURIComponent(specialty.trim())}`
    : '';

  return apiRequest<DoctorSummary[]>(`/api/doctors${query}`, {
    method: 'GET',
  });
}
export interface CreateDoctorInput {
  fullName: string;
  specialty: string;
}

export async function createDoctor(payload: CreateDoctorInput): Promise<DoctorSummary> {
  return apiRequest<DoctorSummary>('/api/doctors', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
export async function deleteDoctor(id: number): Promise<void> {
  return apiRequest<void>(`/api/doctors/${id}`, {
    method: 'DELETE',
  });
}
export interface UpdateDoctorInput {
  fullName: string;
  specialty: string;
}

export async function updateDoctor(
  id: number,
  payload: UpdateDoctorInput
): Promise<DoctorSummary> {
  return apiRequest<DoctorSummary>(`/api/doctors/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}