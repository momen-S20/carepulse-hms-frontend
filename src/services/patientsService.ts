import { apiRequest } from './api';

export interface PatientSummary {
  id: number;
  fullName: string;
  phone?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  medicalNotes?: string | null;
  appointmentsCount?: number;
}

export interface CreatePatientInput {
  fullName: string;
  phone?: string;
  gender?: string;
  dateOfBirth?: string;
  medicalNotes?: string;
}

export interface UpdatePatientInput {
  fullName: string;
  phone?: string;
  gender?: string;
  dateOfBirth?: string;
  medicalNotes?: string;
}

type RawPatientRecord = Record<string, unknown>;

function normalizePatient(raw: RawPatientRecord): PatientSummary {
  const id = Number(raw.id ?? raw.patientId ?? 0);

  const combinedName = [raw.firstName, raw.lastName]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ')
    .trim();

  const resolvedName =
    (typeof raw.fullName === 'string' && raw.fullName.trim()) ||
    (typeof raw.name === 'string' && raw.name.trim()) ||
    (typeof raw.patientName === 'string' && raw.patientName.trim()) ||
    combinedName ||
    `مريض رقم ${id}`;

  const resolvedPhone =
    (typeof raw.phone === 'string' && raw.phone) ||
    (typeof raw.phoneNumber === 'string' && raw.phoneNumber) ||
    (typeof raw.mobile === 'string' && raw.mobile) ||
    null;

  const resolvedGender =
    (typeof raw.gender === 'string' && raw.gender) || null;

  const resolvedDob =
    (typeof raw.dateOfBirth === 'string' && raw.dateOfBirth) ||
    (typeof raw.birthDate === 'string' && raw.birthDate) ||
    null;

  const resolvedNotes =
    (typeof raw.medicalNotes === 'string' && raw.medicalNotes) ||
    (typeof raw.notes === 'string' && raw.notes) ||
    null;

  const appointmentsCount =
    typeof raw.appointmentsCount === 'number'
      ? raw.appointmentsCount
      : Array.isArray(raw.appointments)
        ? raw.appointments.length
        : undefined;

  return {
    id,
    fullName: resolvedName,
    phone: resolvedPhone,
    gender: resolvedGender,
    dateOfBirth: resolvedDob,
    medicalNotes: resolvedNotes,
    appointmentsCount,
  };
}

function extractPatientsList(payload: unknown): RawPatientRecord[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is RawPatientRecord => typeof item === 'object' && item !== null);
  }
  if (typeof payload === 'object' && payload !== null) {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      return obj.items.filter((item): item is RawPatientRecord => typeof item === 'object' && item !== null);
    }
    if (Array.isArray(obj.data)) {
      return obj.data.filter((item): item is RawPatientRecord => typeof item === 'object' && item !== null);
    }
  }
  return [];
}

export async function getPatients(search?: string): Promise<PatientSummary[]> {
  const params = new URLSearchParams();
  if (search && search.trim()) {
    params.set('search', search.trim());
  }
  const queryString = params.toString();
  const path = queryString ? `/api/patients?${queryString}` : '/api/patients';
  const raw = await apiRequest<unknown>(path);
  return extractPatientsList(raw)
    .map(normalizePatient)
    .filter((p) => p.id > 0);
}

export async function createPatient(payload: CreatePatientInput): Promise<PatientSummary> {
  const raw = await apiRequest<RawPatientRecord>('/api/patients', {
    method: 'POST',
    body: JSON.stringify({
      fullName: payload.fullName,
      name: payload.fullName,
      phone: payload.phone || undefined,
      phoneNumber: payload.phone || undefined,
      gender: payload.gender || undefined,
      dateOfBirth: payload.dateOfBirth || undefined,
      medicalNotes: payload.medicalNotes || undefined,
      notes: payload.medicalNotes || undefined,
    }),
  });
  return normalizePatient(raw);
}

export async function updatePatient(id: number, payload: UpdatePatientInput): Promise<PatientSummary> {
  const raw = await apiRequest<RawPatientRecord>(`/api/patients/${id}`, {
    method: 'PUT',
    body: JSON.stringify({
      id,
      fullName: payload.fullName,
      name: payload.fullName,
      phone: payload.phone || undefined,
      phoneNumber: payload.phone || undefined,
      gender: payload.gender || undefined,
      dateOfBirth: payload.dateOfBirth || undefined,
      medicalNotes: payload.medicalNotes || undefined,
      notes: payload.medicalNotes || undefined,
    }),
  });
  return normalizePatient(raw);
}

export async function deletePatient(id: number): Promise<void> {
  return apiRequest<void>(`/api/patients/${id}`, {
    method: 'DELETE',
  });
}