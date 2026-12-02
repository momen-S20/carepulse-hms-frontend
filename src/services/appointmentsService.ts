import { apiRequest } from './api';

export type AppointmentStatus = 'Scheduled' | 'Completed' | 'Cancelled';

export interface AppointmentSummary {
  id: number;
  appointmentDate: string;
  status: AppointmentStatus | string;
  reason?: string | null;
  patientId: number;
  patientName: string;
  doctorId: number;
  doctorName: string;
  doctorSpecialty?: string;
}

export interface CreateAppointmentInput {
  patientId: number;
  doctorId: number;
  appointmentDate: string;
  status?: AppointmentStatus;
  reason?: string;
}

export interface AppointmentFilters {
  status?: string;
  doctorId?: number;
  patientId?: number;
}

export interface MedicalTriageResult {
  priority?: string;
  urgency?: string;
  summary?: string;
  recommendations?: string[] | string;
  [key: string]: unknown;
}

export async function getAppointments(filters?: AppointmentFilters): Promise<AppointmentSummary[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.doctorId) params.set('doctorId', String(filters.doctorId));
  if (filters?.patientId) params.set('patientId', String(filters.patientId));

  const queryString = params.toString();
  const path = queryString ? `/api/appointments?${queryString}` : '/api/appointments';
  return apiRequest<AppointmentSummary[]>(path);
}

export async function createAppointment(payload: CreateAppointmentInput): Promise<AppointmentSummary> {
  return apiRequest<AppointmentSummary>('/api/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAppointmentStatus(
  id: number,
  status: AppointmentStatus
): Promise<AppointmentSummary> {
  return apiRequest<AppointmentSummary>(`/api/appointments/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteAppointment(id: number): Promise<void> {
  return apiRequest<void>(`/api/appointments/${id}`, {
    method: 'DELETE',
  });
}

export async function triageAppointment(id: number): Promise<MedicalTriageResult> {
  return apiRequest<MedicalTriageResult>(`/api/appointments/${id}/triage`, {
    method: 'POST',
  });
}