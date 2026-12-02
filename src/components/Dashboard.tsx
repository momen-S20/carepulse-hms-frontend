import { useEffect, useState, useCallback, useRef, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import InvoicesTab from './InvoicesTab';
import {
  getDoctors,
  createDoctor,
  updateDoctor,
  deleteDoctor,
  type DoctorSummary,
} from '../services/doctorsService';
import {
  getPatients,
  createPatient,
  updatePatient,
  deletePatient,
  type PatientSummary,
} from '../services/patientsService';
import {
  getAppointments,
  createAppointment,
  updateAppointmentStatus,
  deleteAppointment,
  triageAppointment,
  type AppointmentSummary,
  type AppointmentStatus,
  type MedicalTriageResult,
} from '../services/appointmentsService';


interface DashboardProps {
  userEmail: string;
  onLogout: () => void;
}

type ActiveTab = 'doctors' | 'patients' | 'appointments'|'invoices';

interface TriageCloudState {
  appointmentId: number;
  displayOrder: number;
  patientName: string;
  patientNotes: string | null;
  doctorName: string;
  data: MedicalTriageResult;
  x: number;
  y: number;
}


const ALLOWED_STATUSES: AppointmentStatus[] = ['Scheduled', 'Completed', 'Cancelled'];

const TRIAGE_FIELD_LABELS: Record<string, string> = {
  priorityLevel: 'مستوى الأولوية',
  priority: 'مستوى الأولوية',
  urgency: 'درجة الاستعجال',
  suggestedSpecialty: 'التخصص المقترح',
  specialty: 'التخصص المقترح',
  summary: 'الملخص السريري الأولي',
  recommendations: 'التوصيات المبدئية',
  notes: 'ملاحظات إضافية',
};

const TRIAGE_FIELD_PRIORITY = [
  'priorityLevel',
  'priority',
  'urgency',
  'suggestedSpecialty',
  'specialty',
  'summary',
  'recommendations',
  'notes',
];

function getSortedTriageEntries(data: MedicalTriageResult): Array<[string, unknown]> {
  const entries = Object.entries(data);
  return entries.sort(([keyA], [keyB]) => {
    const idxA = TRIAGE_FIELD_PRIORITY.indexOf(keyA);
    const idxB = TRIAGE_FIELD_PRIORITY.indexOf(keyB);
    const rankA = idxA === -1 ? TRIAGE_FIELD_PRIORITY.length : idxA;
    const rankB = idxB === -1 ? TRIAGE_FIELD_PRIORITY.length : idxB;
    return rankA - rankB;
  });
}

function getDefaultFutureDateTimeLocal(minutesAhead = 30): string {
  const target = new Date(Date.now() + minutesAhead * 60 * 1000);
  const offsetMs = target.getTimezoneOffset() * 60 * 1000;
  return new Date(target.getTime() - offsetMs).toISOString().slice(0, 16);
}

function getInitialCloudPosition(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 80, y: 90 };
  const width = Math.min(460, window.innerWidth * 0.92);
  return {
    x: Math.max(12, Math.round((window.innerWidth - width) / 2)),
    y: Math.max(16, Math.round(window.innerHeight * 0.14)),
  };
}

function getPriorityTheme(rawValue: unknown): {
  bg: string;
  border: string;
  text: string;
  dot: string;
} {
  const normalized = String(rawValue ?? '').toLowerCase();
  if (
    normalized.includes('high') ||
    normalized.includes('urgent') ||
    normalized.includes('critical') ||
    normalized.includes('عاجل') ||
    normalized.includes('مرتفع')
  ) {
    return {
      bg: 'rgba(239, 68, 68, 0.16)',
      border: 'rgba(248, 113, 113, 0.5)',
      text: '#fca5a5',
      dot: '#ef4444',
    };
  }
  if (
    normalized.includes('medium') ||
    normalized.includes('moderate') ||
    normalized.includes('متوسط')
  ) {
    return {
      bg: 'rgba(245, 158, 11, 0.16)',
      border: 'rgba(251, 191, 36, 0.5)',
      text: '#fcd34d',
      dot: '#f59e0b',
    };
  }
  return {
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(52, 211, 153, 0.45)',
    text: '#6ee7b7',
    dot: '#10b981',
  };
}

function getStatusBadgeStyle(status: string): {
  bg: string;
  color: string;
  border: string;
} {
  if (status === 'Completed') {
    return {
      bg: 'rgba(16, 185, 129, 0.15)',
      color: '#6ee7b7',
      border: 'rgba(52, 211, 153, 0.4)',
    };
  }
  if (status === 'Cancelled') {
    return {
      bg: 'rgba(239, 68, 68, 0.15)',
      color: '#fca5a5',
      border: 'rgba(248, 113, 113, 0.4)',
    };
  }
  return {
    bg: 'rgba(56, 189, 248, 0.15)',
    color: '#7dd3fc',
    border: 'rgba(125, 211, 252, 0.4)',
  };
}

function formatDateForDisplay(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleString('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTriageValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(' • ');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function AiSparkIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        display: 'block',
        animation: spinning ? 'aiSpin 1s linear infinite' : undefined,
      }}
      aria-hidden="true"
    >
      <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
      <path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6L5 16z" />
    </svg>
  );
}

export default function Dashboard({ userEmail, onLogout }: DashboardProps) {
const ACTIVE_TAB_STORAGE_KEY = 'hms_active_dashboard_tab';

const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
  if (typeof window === 'undefined') return 'doctors';
  const saved = window.localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
  if (
    saved === 'doctors' ||
    saved === 'patients' ||
    saved === 'appointments' ||
    saved === 'invoices'
  ) {
    return saved;
  }
  return 'doctors';
});

useEffect(() => {
  window.localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
}, [activeTab]);  const [error, setError] = useState<string | null>(null);

  // --- Doctors state ---
  const [doctors, setDoctors] = useState<DoctorSummary[]>([]);
  const [specialty, setSpecialty] = useState('');
  const [loadingDoctors, setLoadingDoctors] = useState(true);

  const [fullName, setFullName] = useState('');
  const [newSpecialty, setNewSpecialty] = useState('');
  const [submittingDoctor, setSubmittingDoctor] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [deletingDoctorId, setDeletingDoctorId] = useState<number | null>(null);

  // --- Patients state ---
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [patientSearch, setPatientSearch] = useState('');
  const [loadingPatients, setLoadingPatients] = useState(false);

  const [patientNameInput, setPatientNameInput] = useState('');
  const [patientPhoneInput, setPatientPhoneInput] = useState('');
  const [patientGenderInput, setPatientGenderInput] = useState('');
  const [patientNotesInput, setPatientNotesInput] = useState('');
  const [submittingPatient, setSubmittingPatient] = useState(false);

  const [editingPatientId, setEditingPatientId] = useState<number | null>(null);
  const [editPatientName, setEditPatientName] = useState('');
  const [editPatientPhone, setEditPatientPhone] = useState('');
  const [editPatientNotes, setEditPatientNotes] = useState('');
  const [updatingPatientId, setUpdatingPatientId] = useState<number | null>(null);
  const [deletingPatientId, setDeletingPatientId] = useState<number | null>(null);

  // --- Auto-dismiss toast popup ---
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [invoicePrefill, setInvoicePrefill] = useState<{
  patientId?: string;
  appointmentId?: string;
  notes?: string;
}>({});

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // --- Appointments state ---
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([]);
  const [loadingAppointments, setLoadingAppointments] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDoctorId, setFilterDoctorId] = useState('');

  const [patientPickerQuery, setPatientPickerQuery] = useState('');
  const [patientIdInput, setPatientIdInput] = useState('');
  const [doctorIdInput, setDoctorIdInput] = useState('');
  const [appointmentDateInput, setAppointmentDateInput] = useState(() => getDefaultFutureDateTimeLocal(30));
  const [statusInput, setStatusInput] = useState<AppointmentStatus>('Scheduled');
  const [reasonInput, setReasonInput] = useState('');
  const [submittingAppointment, setSubmittingAppointment] = useState(false);

  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [deletingAppointmentId, setDeletingAppointmentId] = useState<number | null>(null);

  // --- Triage floating draggable cloud state ---
  const [hoveredTriageId, setHoveredTriageId] = useState<number | null>(null);
  const [triagingAppointmentId, setTriagingAppointmentId] = useState<number | null>(null);
  const [triageCloud, setTriageCloud] = useState<TriageCloudState | null>(null);
  const [isDraggingCloud, setIsDraggingCloud] = useState(false);

  const cloudRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  const handleAuthError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      const message = err instanceof Error ? err.message : fallbackMessage;
      const isExplicitUnauthorized =
        /\b401\b/.test(message) ||
        message.toLowerCase().includes('unauthorized') ||
        message.toLowerCase().includes('jwt expired');

      if (isExplicitUnauthorized) {
        onLogout();
        return;
      }
      setError(message);
    },
    [onLogout]
  );

  const loadDoctors = useCallback(
    async (filterSpecialty?: string, silent = false) => {
      if (!silent) setLoadingDoctors(true);
      setError(null);
      try {
        const data = await getDoctors(filterSpecialty);
        setDoctors(data);
        setDoctorIdInput((prev) => {
          if (prev && data.some((d) => String(d.id) === prev)) return prev;
          return data[0] ? String(data[0].id) : '';
        });
      } catch (err: unknown) {
        handleAuthError(err, 'تعذر جلب قائمة الأطباء');
      } finally {
        if (!silent) setLoadingDoctors(false);
      }
    },
    [handleAuthError]
  );

  const loadPatients = useCallback(
    async (search?: string, silent = false) => {
      if (!silent) setLoadingPatients(true);
      try {
        const data = await getPatients(search);
        setPatients(data);
        setPatientIdInput((prev) => {
          if (prev && data.some((p) => String(p.id) === prev)) return prev;
          return data[0] ? String(data[0].id) : '';
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '';
        const isExplicitUnauthorized =
          /\b401\b/.test(message) ||
          message.toLowerCase().includes('unauthorized') ||
          message.toLowerCase().includes('jwt expired');
        if (isExplicitUnauthorized) {
          onLogout();
          return;
        }
        if (!silent) {
          setError(message || 'تعذر جلب قائمة المرضى');
        }
      } finally {
        if (!silent) setLoadingPatients(false);
      }
    },
    [onLogout]
  );

  const loadAppointments = useCallback(
    async (opts?: { status?: string; doctorId?: string }, silent = false) => {
      if (!silent) setLoadingAppointments(true);
      setError(null);
      try {
        const parsedDoctorId = opts?.doctorId ? Number(opts.doctorId) : undefined;
        const data = await getAppointments({
          status: opts?.status || undefined,
          doctorId: parsedDoctorId && parsedDoctorId > 0 ? parsedDoctorId : undefined,
        });
        setAppointments(data);
      } catch (err: unknown) {
        handleAuthError(err, 'تعذر جلب قائمة المواعيد');
      } finally {
        if (!silent) setLoadingAppointments(false);
      }
    },
    [handleAuthError]
  );

  useEffect(() => {
    loadDoctors();
    loadPatients('', true);
  }, [loadDoctors, loadPatients]);

  useEffect(() => {
    if (activeTab === 'patients') {
      loadPatients('');
    } else if (activeTab === 'appointments') {
      setAppointmentDateInput((prev) => prev || getDefaultFutureDateTimeLocal(30));
      loadAppointments({ status: filterStatus, doctorId: filterDoctorId });
      if (patients.length === 0) {
        loadPatients('', true);
      }
    } else {
      setTriageCloud(null);
    }
  }, [activeTab, filterStatus, filterDoctorId, loadPatients, loadAppointments, patients.length]);

  const visiblePatients = patients
    .map((patient, idx) => ({ patient, serialNumber: idx + 1 }))
    .filter(({ patient, serialNumber }) => {
      const q = patientSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        patient.fullName.toLowerCase().includes(q) ||
        String(serialNumber) === q ||
        `سجل ${serialNumber}` === q ||
        (patient.phone ? patient.phone.toLowerCase().includes(q) : false) ||
        (patient.medicalNotes ? patient.medicalNotes.toLowerCase().includes(q) : false)
      );
    });

  const filteredPickerPatients = patients.filter((patient, idx) => {
    const query = patientPickerQuery.trim().toLowerCase();
    if (!query) return true;
    const seqNum = idx + 1;
    return (
      patient.fullName.toLowerCase().includes(query) ||
      String(seqNum) === query ||
      (patient.phone ? patient.phone.toLowerCase().includes(query) : false) ||
      (patient.medicalNotes ? patient.medicalNotes.toLowerCase().includes(query) : false)
    );
  });

  useEffect(() => {
    if (!patientPickerQuery.trim()) return;
    if (filteredPickerPatients.length > 0) {
      const stillMatches = filteredPickerPatients.some((p) => String(p.id) === patientIdInput);
      if (!stillMatches) {
        setPatientIdInput(String(filteredPickerPatients[0].id));
      }
    } else {
      setPatientIdInput('');
    }
  }, [patientPickerQuery, filteredPickerPatients, patientIdInput]);

  const selectedPatientForBooking = patients.find((p) => String(p.id) === patientIdInput) ?? null;
  const selectedPatientSerial = selectedPatientForBooking
    ? patients.findIndex((p) => p.id === selectedPatientForBooking.id) + 1
    : 0;

  // --- Drag handlers for floating cloud ---
  const handleCloudPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!triageCloud) return;
    if ((e.target as HTMLElement).closest('button')) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragOffsetRef.current = {
      dx: e.clientX - triageCloud.x,
      dy: e.clientY - triageCloud.y,
    };
    setIsDraggingCloud(true);
  };

  const handleCloudPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingCloud || !triageCloud) return;

    const rect = cloudRef.current?.getBoundingClientRect();
    const boxWidth = rect?.width ?? 440;
    const boxHeight = rect?.height ?? 240;

    const maxX = Math.max(8, window.innerWidth - boxWidth - 8);
    const maxY = Math.max(8, window.innerHeight - boxHeight - 8);

    const nextX = Math.min(maxX, Math.max(8, e.clientX - dragOffsetRef.current.dx));
    const nextY = Math.min(maxY, Math.max(8, e.clientY - dragOffsetRef.current.dy));

    setTriageCloud((prev) => (prev ? { ...prev, x: nextX, y: nextY } : null));
  };

  const handleCloudPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingCloud) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingCloud(false);
  };

  // --- Doctors handlers ---
  const handleSearchDoctors = (e: FormEvent) => {
    e.preventDefault();
    loadDoctors(specialty);
  };

  const handleResetDoctorFilter = () => {
    setSpecialty('');
    loadDoctors('');
  };

  const handleCreateDoctor = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !newSpecialty.trim()) {
      setError('يرجى إدخال اسم الطبيب والتخصص.');
      return;
    }

    setSubmittingDoctor(true);
    try {
      const created = await createDoctor({
        fullName: fullName.trim(),
        specialty: newSpecialty.trim(),
      });
      setFullName('');
      setNewSpecialty('');
      setDoctors((prev) => [
        ...prev,
        {
          id: created.id,
          fullName: created.fullName,
          specialty: created.specialty,
          appointmentsCount: created.appointmentsCount ?? 0,
        },
      ]);
      showToast(`تمت إضافة الطبيب "${created.fullName}" وتصنيفه تلقائياً`);
      await loadDoctors(specialty, true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر إضافة الطبيب');
    } finally {
      setSubmittingDoctor(false);
    }
  };

  const startEditing = (doc: DoctorSummary) => {
    setError(null);
    setEditingId(doc.id);
    setEditFullName(doc.fullName);
    setEditSpecialty(doc.specialty);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditFullName('');
    setEditSpecialty('');
  };

  const handleSaveEdit = async (doc: DoctorSummary) => {
    setError(null);

    if (!editFullName.trim() || !editSpecialty.trim()) {
      setError('يرجى إدخال اسم الطبيب والتخصص قبل الحفظ.');
      return;
    }

    setUpdatingId(doc.id);
    try {
      const updated = await updateDoctor(doc.id, {
        fullName: editFullName.trim(),
        specialty: editSpecialty.trim(),
      });
      setDoctors((prev) =>
        prev.map((item) =>
          item.id === doc.id
            ? {
                ...item,
                fullName: updated.fullName ?? editFullName.trim(),
                specialty: updated.specialty ?? editSpecialty.trim(),
              }
            : item
        )
      );
      setEditingId(null);
      showToast(`تم تحديث بيانات الطبيب "${updated.fullName ?? editFullName.trim()}" بنجاح`);
      await loadDoctors(specialty, true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر تعديل بيانات الطبيب');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteDoctor = async (doc: DoctorSummary) => {
    setError(null);
    setDeletingDoctorId(doc.id);

    try {
      await deleteDoctor(doc.id);
      if (editingId === doc.id) {
        cancelEditing();
      }
      setDoctors((prev) => prev.filter((item) => item.id !== doc.id));
      showToast(`تم حذف الطبيب "${doc.fullName}" وإعادة ترتيب الترقيم`);
      await loadDoctors(specialty, true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر حذف الطبيب');
    } finally {
      setDeletingDoctorId(null);
    }
  };

  // --- Patients handlers ---
  const handleCreatePatient = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!patientNameInput.trim()) {
      setError('يرجى إدخال اسم المريض.');
      return;
    }

    setSubmittingPatient(true);
    try {
      const created = await createPatient({
        fullName: patientNameInput.trim(),
        phone: patientPhoneInput.trim() || undefined,
        gender: patientGenderInput || undefined,
        medicalNotes: patientNotesInput.trim() || undefined,
      });

      setPatients((prev) => [...prev, created]);
      setPatientIdInput(String(created.id));
      setPatientNameInput('');
      setPatientPhoneInput('');
      setPatientGenderInput('');
      setPatientNotesInput('');
      showToast(`تمت إضافة المريض "${created.fullName}" وتصنيفه تلقائياً`);
      await loadPatients('', true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر إضافة المريض');
    } finally {
      setSubmittingPatient(false);
    }
  };

  const startEditingPatient = (patient: PatientSummary) => {
    setError(null);
    setEditingPatientId(patient.id);
    setEditPatientName(patient.fullName);
    setEditPatientPhone(patient.phone ?? '');
    setEditPatientNotes(patient.medicalNotes ?? '');
  };

  const cancelEditingPatient = () => {
    setEditingPatientId(null);
    setEditPatientName('');
    setEditPatientPhone('');
    setEditPatientNotes('');
  };

  const handleSaveEditPatient = async (patient: PatientSummary) => {
    setError(null);

    if (!editPatientName.trim()) {
      setError('يرجى إدخال اسم المريض قبل الحفظ.');
      return;
    }

    setUpdatingPatientId(patient.id);
    try {
      const updated = await updatePatient(patient.id, {
        fullName: editPatientName.trim(),
        phone: editPatientPhone.trim() || undefined,
        medicalNotes: editPatientNotes.trim() || undefined,
      });

      setPatients((prev) =>
        prev.map((item) =>
          item.id === patient.id
            ? {
                ...item,
                fullName: updated.fullName ?? editPatientName.trim(),
                phone: updated.phone ?? (editPatientPhone.trim() || null),
                medicalNotes: updated.medicalNotes ?? (editPatientNotes.trim() || null),
              }
            : item
        )
      );
      setEditingPatientId(null);
      showToast(`تم تحديث بيانات المريض "${updated.fullName ?? editPatientName.trim()}" بنجاح`);
      await loadPatients('', true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر تعديل بيانات المريض');
    } finally {
      setUpdatingPatientId(null);
    }
  };

  const handleDeletePatient = async (patient: PatientSummary) => {
    setError(null);
    setDeletingPatientId(patient.id);

    try {
      await deletePatient(patient.id);
      if (editingPatientId === patient.id) {
        cancelEditingPatient();
      }
      setPatients((prev) => {
        const remaining = prev.filter((item) => item.id !== patient.id);
        setPatientIdInput((current) => (current === String(patient.id) ? (remaining[0] ? String(remaining[0].id) : '') : current));
        return remaining;
      });
      showToast(`تم حذف المريض "${patient.fullName}" وإعادة ترتيب الترقيم`);
      await loadPatients('', true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر حذف المريض');
    } finally {
      setDeletingPatientId(null);
    }
  };

  // --- Appointments handlers ---
  const handleFilterAppointments = (e: FormEvent) => {
    e.preventDefault();
    setTriageCloud(null);
    loadAppointments({ status: filterStatus, doctorId: filterDoctorId });
  };

  const handleResetAppointmentFilters = () => {
    setFilterStatus('');
    setFilterDoctorId('');
    setTriageCloud(null);
    loadAppointments({});
  };

  const handleCreateAppointment = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPatientId = Number(patientIdInput);
    const parsedDoctorId = Number(doctorIdInput);

    if (!Number.isInteger(parsedPatientId) || parsedPatientId <= 0) {
      setError('يرجى اختيار مريض من القائمة.');
      return;
    }

    if (!Number.isInteger(parsedDoctorId) || parsedDoctorId <= 0) {
      setError('يرجى اختيار الطبيب.');
      return;
    }

    if (!appointmentDateInput) {
      setError('يرجى تحديد تاريخ ووقت الموعد.');
      return;
    }

    const selectedDate = new Date(appointmentDateInput);
    if (Number.isNaN(selectedDate.getTime()) || selectedDate.getTime() < Date.now() - 5 * 60 * 1000) {
      setError('يرجى اختيار تاريخ ووقت قادم (بعد الوقت الحالي) حتى يقبله النظام.');
      return;
    }

    const isoDate = selectedDate.toISOString();

    setSubmittingAppointment(true);
    try {
      const created = await createAppointment({
        patientId: parsedPatientId,
        doctorId: parsedDoctorId,
        appointmentDate: isoDate,
        status: statusInput,
        reason: reasonInput.trim() || undefined,
      });

      const matchedDoctor = doctors.find((d) => d.id === parsedDoctorId);
      const matchedPatient = patients.find((p) => p.id === parsedPatientId);

      setAppointments((prev) => [
        ...prev,
        {
          id: created.id,
          appointmentDate: created.appointmentDate ?? isoDate,
          status: created.status ?? statusInput,
          reason: created.reason ?? (reasonInput.trim() || null),
          patientId: created.patientId ?? parsedPatientId,
          patientName: created.patientName ?? matchedPatient?.fullName ?? `مريض رقم ${parsedPatientId}`,
          doctorId: created.doctorId ?? parsedDoctorId,
          doctorName: created.doctorName ?? matchedDoctor?.fullName ?? `طبيب رقم ${parsedDoctorId}`,
          doctorSpecialty: created.doctorSpecialty ?? matchedDoctor?.specialty,
        },
      ]);

      setPatientPickerQuery('');
      setAppointmentDateInput(getDefaultFutureDateTimeLocal(30));
      setReasonInput('');
      showToast('تم حجز الموعد وتصنيفه تلقائياً');
      await Promise.all([
        loadAppointments({ status: filterStatus, doctorId: filterDoctorId }, true),
        loadDoctors(specialty, true),
      ]);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر إنشاء الموعد');
    } finally {
      setSubmittingAppointment(false);
    }
  };

  const handleStatusChange = async (appt: AppointmentSummary, nextStatus: AppointmentStatus, displayOrder: number) => {
    setError(null);
    setUpdatingStatusId(appt.id);

    try {
      await updateAppointmentStatus(appt.id, nextStatus);
      setAppointments((prev) =>
        prev.map((item) => (item.id === appt.id ? { ...item, status: nextStatus } : item))
      );
      showToast(`تم تحديث حالة الموعد رقم ${displayOrder} إلى ${nextStatus}`);
      await loadAppointments({ status: filterStatus, doctorId: filterDoctorId }, true);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر تحديث حالة الموعد');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDeleteAppointment = async (appt: AppointmentSummary, displayOrder: number) => {
    setError(null);
    setDeletingAppointmentId(appt.id);

    try {
      await deleteAppointment(appt.id);
      if (triageCloud?.appointmentId === appt.id) {
        setTriageCloud(null);
      }
      setAppointments((prev) => prev.filter((item) => item.id !== appt.id));
      showToast(`تم حذف الموعد رقم ${displayOrder} وإعادة ترتيب الترقيم`);
      await Promise.all([
        loadAppointments({ status: filterStatus, doctorId: filterDoctorId }, true),
        loadDoctors(specialty, true),
      ]);
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر حذف الموعد');
    } finally {
      setDeletingAppointmentId(null);
    }
  };

  const runTriageForAppointment = async (
    appt: { id: number; patientId: number; patientName: string; doctorName: string },
    displayOrder: number,
    existingPosition?: { x: number; y: number }
  ) => {
    setError(null);
    setHoveredTriageId(null);
    setTriagingAppointmentId(appt.id);

    try {
      const result = await triageAppointment(appt.id);
      const pos = existingPosition ?? getInitialCloudPosition();
      const matchedPatient = patients.find((p) => p.id === appt.patientId);

      setTriageCloud({
        appointmentId: appt.id,
        displayOrder,
        patientName: appt.patientName,
        patientNotes: matchedPatient?.medicalNotes ?? null,
        doctorName: appt.doctorName,
        data: result,
        x: pos.x,
        y: pos.y,
      });
    } catch (err: unknown) {
      handleAuthError(err, 'تعذر إجراء التقييم الذكي للموعد');
    } finally {
      setTriagingAppointmentId(null);
    }
  };

  const handleToggleTriageCloud = async (appt: AppointmentSummary, displayOrder: number) => {
    if (triageCloud?.appointmentId === appt.id) {
      setTriageCloud(null);
      return;
    }
    await runTriageForAppointment(appt, displayOrder);
  };

  const handleRefreshTriageCloud = async () => {
    if (!triageCloud || triagingAppointmentId !== null) return;
    const apptMatch = appointments.find((a) => a.id === triageCloud.appointmentId);
    await runTriageForAppointment(
      {
        id: triageCloud.appointmentId,
        patientId: apptMatch?.patientId ?? 0,
        patientName: triageCloud.patientName,
        doctorName: triageCloud.doctorName,
      },
      triageCloud.displayOrder,
      { x: triageCloud.x, y: triageCloud.y }
    );
    showToast(`تم تحديث التقييم الذكي للموعد رقم ${triageCloud.displayOrder}`);
  };

  const handleCopyTriageField = async (label: string, value: unknown) => {
    const text = formatTriageValue(value);
    if (!text || text === '—') return;
    try {
      await navigator.clipboard.writeText(text);
      showToast(`تم نسخ "${label}"`);
    } catch {
      showToast('تعذر النسخ التلقائي');
    }
  };

  const totalAppointmentsFromDoctors = doctors.reduce((sum, doc) => sum + doc.appointmentsCount, 0);

  const priorityRaw =
    triageCloud?.data.priorityLevel ?? triageCloud?.data.priority ?? triageCloud?.data.urgency;
  const priorityTheme = getPriorityTheme(priorityRaw);

  const tabTitle =
    activeTab === 'doctors' ? 'إدارة الأطباء' : activeTab === 'patients' ? 'إدارة المرضى' : 'إدارة المواعيد';

  const inputStyle = {
    padding: '9px 12px',
    borderRadius: 10,
    border: '1px solid rgba(148, 163, 184, 0.28)',
    background: 'rgba(15, 23, 42, 0.72)',
    color: '#f8fafc',
    fontFamily: 'inherit',
    fontSize: 13.5,
    outline: 'none',
    minWidth: 0,
  } as const;

  const primaryBtnStyle = {
    padding: '9px 16px',
    cursor: 'pointer',
    borderRadius: 10,
    border: '1px solid rgba(56, 189, 248, 0.45)',
    background: 'linear-gradient(135deg, #0284c7, #2563eb)',
    color: '#ffffff',
    fontFamily: 'inherit',
    fontWeight: 700,
    fontSize: 13.5,
    boxShadow: '0 6px 18px rgba(2, 132, 199, 0.28)',
    whiteSpace: 'nowrap',
  } as const;

  const secondaryBtnStyle = {
    padding: '9px 13px',
    cursor: 'pointer',
    borderRadius: 10,
    border: '1px solid rgba(148, 163, 184, 0.3)',
    background: 'rgba(30, 41, 59, 0.7)',
    color: '#e2e8f0',
    fontFamily: 'inherit',
    fontWeight: 600,
    fontSize: 13,
    whiteSpace: 'nowrap',
  } as const;

  return (
    <div
      dir="rtl"
      className="dash-root"
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(circle at 12% 8%, rgba(14, 165, 233, 0.14), transparent 36%), radial-gradient(circle at 88% 15%, rgba(99, 102, 241, 0.14), transparent 38%), #090d16',
        color: '#f1f5f9',
        padding: '28px 18px 64px',
        fontFamily: "'Cairo', 'Tajawal', 'Segoe UI', system-ui, sans-serif",
        fontVariantNumeric: 'tabular-nums',
        overflowX: 'clip',
      }}
    >
      <style>{`
        @keyframes aiSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes cloudPopIn {
          from {
            opacity: 0;
            transform: scale(0.96) translateY(6px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        @keyframes aiPulseRing {
          0% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0.38); }
          70% { box-shadow: 0 0 0 8px rgba(56, 189, 248, 0); }
          100% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0); }
        }
        @keyframes toastSlideUp {
          from {
            opacity: 0;
            transform: translate(-50%, 10px);
          }
          to {
            opacity: 1;
            transform: translate(-50%, 0);
          }
        }
        .dash-row:hover {
          background: rgba(30, 41, 59, 0.45);
        }
        .dash-table-wrap {
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
        }
        .dash-table-wrap th,
        .dash-table-wrap td {
          padding: 12px 14px;
        }
        @media (max-width: 768px) {
          .dash-root {
            padding: 14px 10px 56px !important;
          }
          .dash-header-card {
            padding: 14px 14px !important;
            border-radius: 14px !important;
          }
          .dash-title {
            font-size: 18px !important;
          }
          .dash-tabs {
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 8px !important;
          }
          .dash-tab-btn {
            padding: 9px 8px !important;
            font-size: 12.5px !important;
            text-align: center;
          }
          .dash-summary-grid {
            grid-template-columns: 1fr !important;
            gap: 10px !important;
          }
          .dash-form-card {
            padding: 13px !important;
            border-radius: 14px !important;
          }
          .dash-form-card input,
          .dash-form-card select,
          .dash-form-card button[type="submit"] {
            width: 100%;
            min-width: 0 !important;
          }
          .dash-table-wrap th,
          .dash-table-wrap td {
            padding: 10px 10px !important;
            font-size: 12.5px !important;
          }
          .dash-actions-cell {
            gap: 6px !important;
          }
        }
      `}</style>

      <div style={{ maxWidth: 1120, margin: '0 auto' }}>
        {/* Header Bar */}
        <div
          className="dash-header-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 14,
            padding: '18px 22px',
            borderRadius: 18,
            background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(23, 37, 84, 0.72))',
            border: '1px solid rgba(125, 211, 252, 0.2)',
            boxShadow: '0 14px 32px rgba(2, 6, 23, 0.45)',
            marginBottom: 20,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: '#38bdf8',
                  boxShadow: '0 0 10px #38bdf8',
                  flexShrink: 0,
                }}
              />
              <h1
                className="dash-title"
                style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-0.01em', color: '#f8fafc' }}
              >
                لوحة تحكم المستشفى — {tabTitle}
              </h1>
            </div>
            <p style={{ margin: '6px 20px 0 0', color: '#94a3b8', fontSize: 13.5, wordBreak: 'break-all' }}>
              المستخدم الحالي: <strong style={{ color: '#bae6fd' }}>{userEmail}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            style={{
              padding: '9px 16px',
              cursor: 'pointer',
              background: 'linear-gradient(135deg, #ef4444, #b91c1c)',
              color: '#fff',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              borderRadius: 10,
              fontFamily: 'inherit',
              fontWeight: 700,
              fontSize: 13,
              boxShadow: '0 6px 16px rgba(185, 28, 28, 0.3)',
              whiteSpace: 'nowrap',
            }}
          >
            تسجيل الخروج
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="dash-tabs" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
          <button
            type="button"
            className="dash-tab-btn"
            onClick={() => {
              setError(null);
              setActiveTab('doctors');
            }}
            style={{
              padding: '10px 20px',
              cursor: 'pointer',
              borderRadius: 12,
              border: activeTab === 'doctors' ? '1px solid rgba(56, 189, 248, 0.55)' : '1px solid rgba(148, 163, 184, 0.22)',
              background:
                activeTab === 'doctors'
                  ? 'linear-gradient(135deg, #0284c7, #2563eb)'
                  : 'rgba(15, 23, 42, 0.72)',
              color: activeTab === 'doctors' ? '#fff' : '#cbd5e1',
              fontWeight: 700,
              fontSize: 14,
              fontFamily: 'inherit',
              boxShadow: activeTab === 'doctors' ? '0 8px 20px rgba(37, 99, 235, 0.28)' : 'none',
            }}
          >
            الأطباء ({doctors.length})
          </button>

          <button
            type="button"
            className="dash-tab-btn"
            onClick={() => {
              setError(null);
              setActiveTab('patients');
            }}
            style={{
              padding: '10px 20px',
              cursor: 'pointer',
              borderRadius: 12,
              border: activeTab === 'patients' ? '1px solid rgba(56, 189, 248, 0.55)' : '1px solid rgba(148, 163, 184, 0.22)',
              background:
                activeTab === 'patients'
                  ? 'linear-gradient(135deg, #0284c7, #2563eb)'
                  : 'rgba(15, 23, 42, 0.72)',
              color: activeTab === 'patients' ? '#fff' : '#cbd5e1',
              fontWeight: 700,
              fontSize: 14,
              fontFamily: 'inherit',
              boxShadow: activeTab === 'patients' ? '0 8px 20px rgba(37, 99, 235, 0.28)' : 'none',
            }}
          >
            المرضى ({patients.length})
          </button>

          <button
            type="button"
            className="dash-tab-btn"
            onClick={() => {
              setError(null);
              setActiveTab('appointments');
            }}
            style={{
              padding: '10px 20px',
              cursor: 'pointer',
              borderRadius: 12,
              border:
                activeTab === 'appointments'
                  ? '1px solid rgba(56, 189, 248, 0.55)'
                  : '1px solid rgba(148, 163, 184, 0.22)',
              background:
                activeTab === 'appointments'
                  ? 'linear-gradient(135deg, #0284c7, #2563eb)'
                  : 'rgba(15, 23, 42, 0.72)',
              color: activeTab === 'appointments' ? '#fff' : '#cbd5e1',
              fontWeight: 700,
              fontSize: 14,
              fontFamily: 'inherit',
              boxShadow: activeTab === 'appointments' ? '0 8px 20px rgba(37, 99, 235, 0.28)' : 'none',
            }}
          >
            المواعيد ({appointments.length || totalAppointmentsFromDoctors})
          </button>
          <button
            type="button"
            className="dash-tab-btn"
            onClick={() => {
              setError(null);
              setActiveTab('invoices');
            }}
            style={{
              padding: '8px 14px',
              cursor: 'pointer',
              borderRadius: 12,
              border:
                activeTab === 'invoices'
                  ? '1px solid rgba(56, 189, 248, 0.55)'
                  : '1px solid rgba(148, 163, 184, 0.22)',
              background:
                activeTab === 'invoices'
                  ? 'linear-gradient(135deg, #0284c7, #2563eb)'
                  : 'rgba(15, 23, 42, 0.72)',
              color: activeTab === 'invoices' ? '#fff' : '#cbd5e1',
              fontWeight: 700,
              fontSize: 13,
              fontFamily: 'inherit',
              boxShadow: activeTab === 'invoices' ? '0 8px 20px rgba(37, 99, 235, 0.28)' : 'none',
            }}
          >
            الفواتير
          </button>
        </div>

        {/* Summary Cards */}
        <div
          className="dash-summary-grid"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 20 }}
        >
          <div
            style={{
              padding: '16px 20px',
              border: '1px solid rgba(56, 189, 248, 0.22)',
              background: 'rgba(15, 23, 42, 0.78)',
              borderRadius: 16,
              boxShadow: '0 10px 24px rgba(2, 6, 23, 0.35)',
            }}
          >
            <div style={{ color: '#94a3b8', fontSize: 13.5, fontWeight: 600 }}>عدد الأطباء المسجلين</div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4, color: '#7dd3fc' }}>{doctors.length}</div>
          </div>

          <div
            style={{
              padding: '16px 20px',
              border: '1px solid rgba(52, 211, 153, 0.24)',
              background: 'rgba(15, 23, 42, 0.78)',
              borderRadius: 16,
              boxShadow: '0 10px 24px rgba(2, 6, 23, 0.35)',
            }}
          >
            <div style={{ color: '#94a3b8', fontSize: 13.5, fontWeight: 600 }}>المرضى المسجلون</div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4, color: '#6ee7b7' }}>{patients.length}</div>
          </div>

          <div
            style={{
              padding: '16px 20px',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              background: 'rgba(15, 23, 42, 0.78)',
              borderRadius: 16,
              boxShadow: '0 10px 24px rgba(2, 6, 23, 0.35)',
            }}
          >
            <div style={{ color: '#94a3b8', fontSize: 13.5, fontWeight: 600 }}>إجمالي المواعيد المرتبطة</div>
            <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4, color: '#a5b4fc' }}>
              {activeTab === 'appointments' ? appointments.length : totalAppointmentsFromDoctors}
           
            </div>
          </div>
        </div>

        {error && (
          <div
            style={{
              padding: '12px 16px',
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fca5a5',
              borderRadius: 12,
              marginBottom: 18,
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {activeTab === 'doctors' && (
          <>
            <form
              onSubmit={handleCreateDoctor}
              className="dash-form-card"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                padding: 18,
                border: '1px solid rgba(148, 163, 184, 0.2)',
                background: 'rgba(15, 23, 42, 0.72)',
                borderRadius: 16,
                marginBottom: 18,
              }}
            >
              <div style={{ width: '100%', fontSize: 12.5, color: '#94a3b8', marginBottom: 2 }}>
                أدخل اسم الطبيب والتخصص فقط؛ وسيتم ترقيمه وتصنيفه تلقائياً دون الحاجة لإدخال أي رقم.
              </div>
              <input
                type="text"
                placeholder="اسم الطبيب (مثال: د. أحمد منصور)"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 210 }}
              />
              <input
                type="text"
                placeholder="التخصص (مثال: Dermatology)"
                value={newSpecialty}
                onChange={(e) => setNewSpecialty(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 190 }}
              />
              <button type="submit" disabled={submittingDoctor} style={primaryBtnStyle}>
                {submittingDoctor ? 'جاري الإضافة...' : 'إضافة طبيب'}
              </button>
            </form>

            <form
              onSubmit={handleSearchDoctors}
              className="dash-form-card"
              style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}
            >
              <input
                type="text"
                placeholder="ابحث بالتخصص (مثال: Cardiology أو Neurology)..."
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 220 }}
              />
              <button type="submit" style={primaryBtnStyle}>
                بحث
              </button>
              {specialty && (
                <button type="button" onClick={handleResetDoctorFilter} style={secondaryBtnStyle}>
                  إلغاء الفلتر
                </button>
              )}
            </form>

            {loadingDoctors && <p style={{ color: '#94a3b8' }}>جاري تحميل قائمة الأطباء...</p>}

            {!loadingDoctors && doctors.length === 0 && (
              <p style={{ color: '#94a3b8' }}>لا يوجد أطباء مطابقون للبحث.</p>
            )}

            {!loadingDoctors && doctors.length > 0 && (
              <div
                className="dash-table-wrap"
                style={{
                  borderRadius: 16,
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  background: 'rgba(15, 23, 42, 0.76)',
                  boxShadow: '0 12px 28px rgba(2, 6, 23, 0.4)',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr
                      style={{
                        background: 'rgba(30, 41, 59, 0.92)',
                        color: '#e2e8f0',
                        textAlign: 'right',
                        fontSize: 13.5,
                      }}
                    >
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الرمز</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>اسم الطبيب</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>التخصص</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>عدد المواعيد</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doctors.map((doc, idx) => {
                      const serialNumber = idx + 1;
                      const isEditing = editingId === doc.id;
                      const isBusy = updatingId === doc.id || deletingDoctorId === doc.id;

                      return (
                        <tr key={doc.id} className="dash-row" style={{ transition: 'background 0.15s ease' }}>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 9px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 700,
                                background: 'rgba(56, 189, 248, 0.12)',
                                color: '#7dd3fc',
                                border: '1px solid rgba(125, 211, 252, 0.28)',
                              }}
                            >
                              سجل {serialNumber}
                            </span>
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', fontWeight: 600 }}>
                            {isEditing ? (
                              <input
                                type="text"
                                value={editFullName}
                                onChange={(e) => setEditFullName(e.target.value)}
                                style={{ ...inputStyle, width: '100%', minWidth: 140, padding: '6px 10px' }}
                              />
                            ) : (
                              doc.fullName
                            )}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#cbd5e1' }}>
                            {isEditing ? (
                              <input
                                type="text"
                                value={editSpecialty}
                                onChange={(e) => setEditSpecialty(e.target.value)}
                                style={{ ...inputStyle, width: '100%', minWidth: 130, padding: '6px 10px' }}
                              />
                            ) : (
                              doc.specialty
                            )}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', fontWeight: 700 }}>
                            {doc.appointmentsCount}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            {isEditing ? (
                              <div className="dash-actions-cell" style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSaveEdit(doc)}
                                  style={{
                                    padding: '6px 12px',
                                    cursor: 'pointer',
                                    background: '#16a34a',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  {updatingId === doc.id ? 'جاري الحفظ...' : 'حفظ'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={cancelEditing}
                                  style={{ ...secondaryBtnStyle, padding: '6px 10px' }}
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <div className="dash-actions-cell" style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => startEditing(doc)}
                                  style={{
                                    padding: '6px 12px',
                                    cursor: 'pointer',
                                    background: 'rgba(37, 99, 235, 0.88)',
                                    color: '#fff',
                                    border: '1px solid rgba(96, 165, 250, 0.45)',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteDoctor(doc)}
                                  style={{
                                    padding: '6px 12px',
                                    cursor: 'pointer',
                                    background: 'rgba(220, 38, 38, 0.88)',
                                    color: '#fff',
                                    border: '1px solid rgba(248, 113, 113, 0.45)',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  {deletingDoctorId === doc.id ? 'جاري الحذف...' : 'حذف'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === 'patients' && (
          <>
            <form
              onSubmit={handleCreatePatient}
              className="dash-form-card"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                padding: 18,
                border: '1px solid rgba(148, 163, 184, 0.2)',
                background: 'rgba(15, 23, 42, 0.72)',
                borderRadius: 16,
                marginBottom: 18,
              }}
            >
              <div style={{ width: '100%', fontSize: 12.5, color: '#94a3b8', marginBottom: 2 }}>
                أضف بيانات المريض وسيقوم النظام بترقيمه وتصنيفه تلقائياً ليظهر فوراً في قائمة حجز المواعيد.
              </div>
              <input
                type="text"
                placeholder="اسم المريض الكامل (مثال: سارة إبراهيم)"
                value={patientNameInput}
                onChange={(e) => setPatientNameInput(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 200 }}
              />
              <input
                type="text"
                placeholder="رقم الهاتف (اختياري)"
                value={patientPhoneInput}
                onChange={(e) => setPatientPhoneInput(e.target.value)}
                style={{ ...inputStyle, minWidth: 165 }}
              />
              <select
                value={patientGenderInput}
                onChange={(e) => setPatientGenderInput(e.target.value)}
                style={inputStyle}
              >
                <option value="">الجنس (اختياري)</option>
                <option value="Male">ذكر (Male)</option>
                <option value="Female">أنثى (Female)</option>
              </select>
              <input
                type="text"
                placeholder="ملاحظات طبية أولية (اختياري)"
                value={patientNotesInput}
                onChange={(e) => setPatientNotesInput(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 210 }}
              />
              <button type="submit" disabled={submittingPatient} style={primaryBtnStyle}>
                {submittingPatient ? 'جاري الإضافة...' : 'إضافة مريض'}
              </button>
            </form>

            <div className="dash-form-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <input
                type="text"
                placeholder="فلترة فورية بالاسم، رقم الهاتف، الملاحظات الطبية، أو رقم التسلسل..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 240 }}
              />
              {patientSearch && (
                <>
                  <span style={{ fontSize: 12.5, color: '#7dd3fc', fontWeight: 600 }}>
                    النتائج: {visiblePatients.length} من {patients.length}
                  </span>
                  <button type="button" onClick={() => setPatientSearch('')} style={secondaryBtnStyle}>
                    مسح البحث
                  </button>
                </>
              )}
            </div>

            {loadingPatients && <p style={{ color: '#94a3b8' }}>جاري تحميل قائمة المرضى...</p>}

            {!loadingPatients && visiblePatients.length === 0 && (
              <p style={{ color: '#94a3b8' }}>لا يوجد مرضى مطابقون للبحث.</p>
            )}

            {!loadingPatients && visiblePatients.length > 0 && (
              <div
                className="dash-table-wrap"
                style={{
                  borderRadius: 16,
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  background: 'rgba(15, 23, 42, 0.76)',
                  boxShadow: '0 12px 28px rgba(2, 6, 23, 0.4)',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr
                      style={{
                        background: 'rgba(30, 41, 59, 0.92)',
                        color: '#e2e8f0',
                        textAlign: 'right',
                        fontSize: 13.5,
                      }}
                    >
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الرمز</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>اسم المريض</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الهاتف</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>ملاحظات طبية</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePatients.map(({ patient, serialNumber }) => {
                      const isEditing = editingPatientId === patient.id;
                      const isBusy = updatingPatientId === patient.id || deletingPatientId === patient.id;

                      return (
                        <tr key={patient.id} className="dash-row" style={{ transition: 'background 0.15s ease' }}>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 9px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 700,
                                background: 'rgba(16, 185, 129, 0.13)',
                                color: '#6ee7b7',
                                border: '1px solid rgba(52, 211, 153, 0.3)',
                              }}
                            >
                              سجل {serialNumber}
                            </span>
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {isEditing ? (
                              <input
                                type="text"
                                value={editPatientName}
                                onChange={(e) => setEditPatientName(e.target.value)}
                                style={{ ...inputStyle, width: '100%', minWidth: 150, padding: '6px 10px' }}
                              />
                            ) : (
                              patient.fullName
                            )}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                            {isEditing ? (
                              <input
                                type="text"
                                value={editPatientPhone}
                                onChange={(e) => setEditPatientPhone(e.target.value)}
                                style={{ ...inputStyle, width: '100%', minWidth: 120, padding: '6px 10px' }}
                              />
                            ) : (
                              patient.phone || '—'
                            )}
                          </td>
                          <td
                            style={{
                              borderBottom: '1px solid rgba(51, 65, 85, 0.65)',
                              color: '#cbd5e1',
                              minWidth: 190,
                              maxWidth: 320,
                              lineHeight: 1.55,
                            }}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                value={editPatientNotes}
                                onChange={(e) => setEditPatientNotes(e.target.value)}
                                style={{ ...inputStyle, width: '100%', padding: '6px 10px' }}
                              />
                            ) : patient.medicalNotes ? (
                              <span
                                title={patient.medicalNotes}
                                style={{
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }}
                              >
                                {patient.medicalNotes}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            {isEditing ? (
                              <div className="dash-actions-cell" style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSaveEditPatient(patient)}
                                  style={{
                                    padding: '6px 12px',
                                    cursor: 'pointer',
                                    background: '#16a34a',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  {updatingPatientId === patient.id ? 'جاري الحفظ...' : 'حفظ'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={cancelEditingPatient}
                                  style={{ ...secondaryBtnStyle, padding: '6px 10px' }}
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <div className="dash-actions-cell" style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setPatientIdInput(String(patient.id));
                                    setPatientPickerQuery('');
                                    setActiveTab('appointments');
                                    showToast(`تم اختيار المريض "${patient.fullName}" لحجز موعد`);
                                  }}
                                  style={{
                                    padding: '6px 10px',
                                    cursor: 'pointer',
                                    background: 'rgba(14, 165, 233, 0.18)',
                                    color: '#7dd3fc',
                                    border: '1px solid rgba(56, 189, 248, 0.4)',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  حجز موعد
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => startEditingPatient(patient)}
                                  style={{
                                    padding: '6px 12px',
                                    cursor: 'pointer',
                                    background: 'rgba(37, 99, 235, 0.88)',
                                    color: '#fff',
                                    border: '1px solid rgba(96, 165, 250, 0.45)',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  تعديل
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeletePatient(patient)}
                                  style={{
                                    padding: '6px 12px',
                                    cursor: 'pointer',
                                    background: 'rgba(220, 38, 38, 0.88)',
                                    color: '#fff',
                                    border: '1px solid rgba(248, 113, 113, 0.45)',
                                    borderRadius: 8,
                                    fontFamily: 'inherit',
                                    fontWeight: 600,
                                  }}
                                >
                                  {deletingPatientId === patient.id ? 'جاري الحذف...' : 'حذف'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === 'appointments' && (
          <>
            {/* Create Appointment Form */}
            <form
              onSubmit={handleCreateAppointment}
              className="dash-form-card"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                padding: 18,
                border: '1px solid rgba(148, 163, 184, 0.2)',
                background: 'rgba(15, 23, 42, 0.72)',
                borderRadius: 16,
                marginBottom: 18,
              }}
            >
              <div
                style={{
                  width: '100%',
                  fontSize: 12.5,
                  color: '#bae6fd',
                  background: 'rgba(2, 132, 199, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.22)',
                  padding: '8px 12px',
                  borderRadius: 10,
                  marginBottom: 2,
                  lineHeight: 1.6,
                }}
              >
                اختر <strong>المريض</strong> و<strong>الطبيب</strong> من القوائم مباشرة وحدد الموعد؛ لن تحتاج لإدخال أو حفظ أي أرقام، والنظام يرتب ويصنّف تلقائياً.
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flex: 1.4, minWidth: 240 }}>
                <input
                  type="text"
                  placeholder="بحث سريع باسم المريض أو الهاتف..."
                  value={patientPickerQuery}
                  onChange={(e) => setPatientPickerQuery(e.target.value)}
                  style={{ ...inputStyle, flex: '1 1 170px' }}
                />
                <select
                  value={patientIdInput}
                  onChange={(e) => setPatientIdInput(e.target.value)}
                  style={{ ...inputStyle, flex: '1.2 1 190px' }}
                >
                  <option value="">
                    {filteredPickerPatients.length === 0
                      ? patients.length === 0
                        ? 'أضف مريضاً من تبويب المرضى أولاً'
                        : 'لا يوجد مريض مطابق'
                      : 'اختر المريض...'}
                  </option>
                  {filteredPickerPatients.map((patient) => {
                    const patientSerial = patients.findIndex((p) => p.id === patient.id) + 1;
                    return (
                      <option key={patient.id} value={patient.id}>
                        {patient.fullName} — سجل {patientSerial > 0 ? patientSerial : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <select
                value={doctorIdInput}
                onChange={(e) => setDoctorIdInput(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 200 }}
              >
                <option value="">اختر الطبيب...</option>
                {doctors.map((doc, idx) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.fullName} — {doc.specialty} (سجل {idx + 1})
                  </option>
                ))}
              </select>

              <input
                type="datetime-local"
                value={appointmentDateInput}
                onChange={(e) => setAppointmentDateInput(e.target.value)}
                style={inputStyle}
              />

              <select
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value as AppointmentStatus)}
                style={inputStyle}
              >
                {ALLOWED_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="سبب الموعد (اختياري)"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 185 }}
              />

              <button type="submit" disabled={submittingAppointment} style={primaryBtnStyle}>
                {submittingAppointment ? 'جاري الحجز...' : 'إضافة موعد'}
              </button>

              {selectedPatientForBooking && (
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(52, 211, 153, 0.26)',
                    fontSize: 12.5,
                    color: '#d1fae5',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: 'rgba(16, 185, 129, 0.18)',
                        color: '#6ee7b7',
                      }}
                    >
                      ملف سجل {selectedPatientSerial}
                    </span>
                    <strong>{selectedPatientForBooking.fullName}</strong>
                    {selectedPatientForBooking.phone && (
                      <span style={{ color: '#94a3b8' }}>• {selectedPatientForBooking.phone}</span>
                    )}
                    <span style={{ color: '#64748b' }}>|</span>
                    <span style={{ color: '#a7f3d0', wordBreak: 'break-word' }}>
                      الملاحظات الطبية:{' '}
                      <strong style={{ color: '#f8fafc', fontWeight: 600 }}>
                        {selectedPatientForBooking.medicalNotes || 'لا توجد ملاحظات مسجلة'}
                      </strong>
                    </span>
                  </div>

                  {selectedPatientForBooking.medicalNotes &&
                    reasonInput.trim() !== selectedPatientForBooking.medicalNotes.trim() && (
                      <button
                        type="button"
                        onClick={() => setReasonInput(selectedPatientForBooking.medicalNotes ?? '')}
                        style={{
                          padding: '5px 10px',
                          cursor: 'pointer',
                          borderRadius: 8,
                          border: '1px solid rgba(52, 211, 153, 0.45)',
                          background: 'rgba(16, 185, 129, 0.16)',
                          color: '#6ee7b7',
                          fontFamily: 'inherit',
                          fontSize: 11.5,
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        استخدام الملاحظات كسبب للموعد
                      </button>
                    )}
                </div>
              )}
            </form>

            {/* Filter Appointments Form */}
            <form
              onSubmit={handleFilterAppointments}
              className="dash-form-card"
              style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}
            >
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                style={inputStyle}
              >
                <option value="">كل الحالات</option>
                {ALLOWED_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={filterDoctorId}
                onChange={(e) => setFilterDoctorId(e.target.value)}
                style={{ ...inputStyle, minWidth: 200 }}
              >
                <option value="">كل الأطباء</option>
                {doctors.map((doc, idx) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.fullName} ({doc.specialty} — سجل {idx + 1})
                  </option>
                ))}
              </select>

              <button type="submit" style={primaryBtnStyle}>
                تطبيق الفلتر
              </button>

              {(filterStatus || filterDoctorId) && (
                <button type="button" onClick={handleResetAppointmentFilters} style={secondaryBtnStyle}>
                  إلغاء الفلتر
                </button>
              )}
            </form>

            {loadingAppointments && <p style={{ color: '#94a3b8' }}>جاري تحميل قائمة المواعيد...</p>}

            {!loadingAppointments && appointments.length === 0 && (
              <p style={{ color: '#94a3b8' }}>لا توجد مواعيد مطابقة.</p>
            )}

            {!loadingAppointments && appointments.length > 0 && (
              <div
                className="dash-table-wrap"
                style={{
                  borderRadius: 16,
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  background: 'rgba(15, 23, 42, 0.76)',
                  boxShadow: '0 12px 28px rgba(2, 6, 23, 0.4)',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr
                      style={{
                        background: 'rgba(30, 41, 59, 0.92)',
                        color: '#e2e8f0',
                        textAlign: 'right',
                        fontSize: 13.5,
                      }}
                    >
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الرمز</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>المريض</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الطبيب</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>التاريخ والوقت</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الحالة</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>السبب</th>
                      <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map((appt, idx) => {
                      const serialNumber = idx + 1;
                      const patientSerial = patients.findIndex((p) => p.id === appt.patientId) + 1;
                      const isBusy = updatingStatusId === appt.id || deletingAppointmentId === appt.id;
                      const isTriaging = triagingAppointmentId === appt.id;
                      const isCloudOpen = triageCloud?.appointmentId === appt.id;
                      const showHoverLabel = hoveredTriageId === appt.id && !isCloudOpen && !isTriaging;
                      const statusBadge = getStatusBadgeStyle(appt.status);

                      return (
                        <tr key={appt.id} className="dash-row" style={{ transition: 'background 0.15s ease' }}>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 9px',
                                borderRadius: 999,
                                fontSize: 12,
                                fontWeight: 700,
                                background: 'rgba(99, 102, 241, 0.14)',
                                color: '#c7d2fe',
                                border: '1px solid rgba(165, 180, 252, 0.28)',
                              }}
                            >
                              موعد {serialNumber}
                            </span>
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {appt.patientName}
                            {patientSerial > 0 ? (
                              <span style={{ color: '#94a3b8', fontSize: 12, fontWeight: 500 }}>
                                {' '}
                                (سجل {patientSerial})
                              </span>
                            ) : null}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#cbd5e1', minWidth: 150 }}>
                            {appt.doctorName}
                            {appt.doctorSpecialty ? ` — ${appt.doctorSpecialty}` : ''}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#e2e8f0', minWidth: 135 }}>
                            {formatDateForDisplay(appt.appointmentDate)}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            <select
                              value={appt.status}
                              disabled={isBusy || isTriaging}
                              onChange={(e) => handleStatusChange(appt, e.target.value as AppointmentStatus, serialNumber)}
                              style={{
                                padding: '5px 10px',
                                borderRadius: 8,
                                border: `1px solid ${statusBadge.border}`,
                                background: statusBadge.bg,
                                color: statusBadge.color,
                                fontFamily: 'inherit',
                                fontWeight: 700,
                                fontSize: 12.5,
                              }}
                            >
                              {ALLOWED_STATUSES.map((st) => (
                                <option key={st} value={st} style={{ background: '#0f172a', color: '#f8fafc' }}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#cbd5e1', minWidth: 165, maxWidth: 280 }}>
                            {appt.reason || '—'}
                          </td>
                          <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                            <div className="dash-actions-cell" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div
                                style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
                                onMouseEnter={() => setHoveredTriageId(appt.id)}
                                onMouseLeave={() => setHoveredTriageId((prev) => (prev === appt.id ? null : prev))}
                              >
                                {showHoverLabel && (
                                  <span
                                    style={{
                                      position: 'absolute',
                                      bottom: '100%',
                                      left: '50%',
                                      transform: 'translateX(-50%)',
                                      marginBottom: 6,
                                      padding: '3px 9px',
                                      fontSize: 11,
                                      fontWeight: 600,
                                      borderRadius: 999,
                                      background: 'rgba(15, 23, 42, 0.8)',
                                      color: 'rgba(241, 245, 249, 0.92)',
                                      pointerEvents: 'none',
                                      whiteSpace: 'nowrap',
                                      zIndex: 20,
                                      boxShadow: '0 4px 10px rgba(0,0,0,0.25)',
                                      backdropFilter: 'blur(4px)',
                                    }}
                                  >
                                    تقييم ذكي
                                  </span>
                                )}

                                <button
                                  type="button"
                                  disabled={isBusy || isTriaging}
                                  onClick={() => handleToggleTriageCloud(appt, serialNumber)}
                                  aria-label="تقييم ذكي"
                                  style={{
                                    width: 34,
                                    height: 34,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: isBusy || isTriaging ? 'not-allowed' : 'pointer',
                                    background: isCloudOpen
                                      ? 'linear-gradient(135deg, #0284c7, #6366f1)'
                                      : 'linear-gradient(135deg, rgba(14, 165, 233, 0.16), rgba(99, 102, 241, 0.16))',
                                    color: isCloudOpen ? '#ffffff' : '#38bdf8',
                                    border: '1px solid rgba(125, 211, 252, 0.45)',
                                    borderRadius: '50%',
                                    padding: 0,
                                    flexShrink: 0,
                                    transition: 'transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease',
                                    animation: !isCloudOpen && !isTriaging ? 'aiPulseRing 2.6s infinite' : undefined,
                                  }}
                                >
                                  <AiSparkIcon spinning={isTriaging} />
                                </button>
                              </div>
                               <button
  type="button"
  disabled={isBusy}
  onClick={() => {
    setInvoicePrefill({
      patientId: String(appt.patientId),
      appointmentId: String(appt.id),
      notes: `فاتورة موعد #${appt.id}`,
    });
    setActiveTab('invoices');
  }}
  style={{
    padding: '6px 10px',
    cursor: 'pointer',
    background: 'rgba(14, 165, 233, 0.18)',
    color: '#7dd3fc',
    border: '1px solid rgba(56, 189, 248, 0.4)',
    borderRadius: 8,
    fontFamily: 'inherit',
    fontWeight: 600,
  }}
>
  فاتورة
</button>   
                              <button
                                type="button"
                                disabled={isBusy || isTriaging}
                                onClick={() => handleDeleteAppointment(appt, serialNumber)}
                                style={{
                                  padding: '6px 12px',
                                  cursor: 'pointer',
                                  background: 'rgba(220, 38, 38, 0.88)',
                                  color: '#fff',
                                  border: '1px solid rgba(248, 113, 113, 0.45)',
                                  borderRadius: 8,
                                  fontFamily: 'inherit',
                                  fontWeight: 600,
                                  fontSize: 12.5,
                                  flexShrink: 0,
                                }}
                              >
                                {deletingAppointmentId === appt.id ? 'جاري الحذف...' : 'حذف'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        {activeTab === 'invoices' && (
  <InvoicesTab
    patients={patients}
    appointments={appointments}
    prefillPatientId={invoicePrefill.patientId}
    prefillAppointmentId={invoicePrefill.appointmentId}
    prefillNotes={invoicePrefill.notes}
    onClearPrefill={() => setInvoicePrefill({})}
    onError={(msg) => setError(msg || null)}
    onAuthError={handleAuthError}
    onNotify={showToast}
    inputStyle={inputStyle}
    primaryBtnStyle={primaryBtnStyle}
  />
)}
      </div>

      {/* Draggable Floating AI Triage Cloud */}
      {triageCloud && (
        <div
          ref={cloudRef}
          onPointerMove={handleCloudPointerMove}
          onPointerUp={handleCloudPointerUp}
          style={{
            position: 'fixed',
            left: triageCloud.x,
            top: triageCloud.y,
            width: 'min(460px, 94vw)',
            maxHeight: '76vh',
            overflowY: 'auto',
            borderRadius: 20,
            background: 'linear-gradient(165deg, rgba(15, 23, 42, 0.96), rgba(23, 37, 84, 0.94))',
            backdropFilter: 'blur(12px)',
            color: '#f1f5f9',
            border: '1px solid rgba(125, 211, 252, 0.4)',
            boxShadow: isDraggingCloud
              ? '0 24px 48px rgba(2, 6, 23, 0.72), 0 0 0 1px rgba(56, 189, 248, 0.35)'
              : '0 16px 36px rgba(2, 6, 23, 0.55)',
            zIndex: 60,
            animation: isDraggingCloud ? undefined : 'cloudPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            fontFamily: "'Cairo', 'Tajawal', 'Segoe UI', system-ui, sans-serif",
          }}
        >
          {/* Drag Handle Header */}
          <div
            onPointerDown={handleCloudPointerDown}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              padding: '12px 16px',
              background: 'rgba(30, 41, 59, 0.75)',
              borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
              cursor: isDraggingCloud ? 'grabbing' : 'grab',
              userSelect: 'none',
              touchAction: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(56, 189, 248, 0.18)',
                  color: '#7dd3fc',
                }}
              >
                <AiSparkIcon spinning={triagingAppointmentId === triageCloud.appointmentId} />
              </span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#e0f2fe', lineHeight: 1.3 }}>
                  تقييم ذكي — موعد رقم {triageCloud.displayOrder}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  اسحب من هنا لتحريك السحابة • {triageCloud.patientName}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
             
              <button
                type="button"
                disabled={triagingAppointmentId === triageCloud.appointmentId}
                onClick={handleRefreshTriageCloud}
                style={{
                  padding: '4px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: triagingAppointmentId === triageCloud.appointmentId ? 'not-allowed' : 'pointer',
                  borderRadius: 8,
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  background: 'rgba(2, 132, 199, 0.22)',
                  color: '#bae6fd',
                  fontFamily: 'inherit',
                }}
              >
                {triagingAppointmentId === triageCloud.appointmentId ? 'جاري التحديث...' : 'إعادة التقييم'}
              </button>
              <button
                type="button"
                onClick={() => setTriageCloud(null)}
                style={{
                  padding: '4px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  borderRadius: 8,
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  background: 'rgba(15, 23, 42, 0.65)',
                  color: '#e2e8f0',
                  fontFamily: 'inherit',
                }}
              >
                إغلاق
              </button>
            </div>
          </div>

          {/* Cloud Body */}
          <div style={{ padding: 16, display: 'grid', gap: 12 }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(15, 23, 42, 0.52)',
                border: '1px solid rgba(148, 163, 184, 0.16)',
                fontSize: 12.5,
              }}
            >
              <div>
                <span style={{ color: '#94a3b8' }}>المريض: </span>
                <strong style={{ color: '#f8fafc' }}>{triageCloud.patientName}</strong>
                <span style={{ color: '#64748b' }}> • </span>
                <span style={{ color: '#94a3b8' }}>الطبيب: </span>
                <strong style={{ color: '#f8fafc' }}>{triageCloud.doctorName}</strong>
              </div>

              {priorityRaw !== undefined && priorityRaw !== null && priorityRaw !== '' && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    background: priorityTheme.bg,
                    border: `1px solid ${priorityTheme.border}`,
                    color: priorityTheme.text,
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: priorityTheme.dot,
                    }}
                  />
                  {String(priorityRaw)}
                </span>
              )}
            </div>

            {triageCloud.patientNotes && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(52, 211, 153, 0.25)',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: '#6ee7b7', marginBottom: 4 }}>
                  ملاحظات المريض المسجلة في الملف
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: '#d1fae5' }}>
                  {triageCloud.patientNotes}
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gap: 10 }}>
              {getSortedTriageEntries(triageCloud.data).map(([key, value]) => {
                const label = TRIAGE_FIELD_LABELS[key] ?? key;
                const isSummary = key.toLowerCase() === 'summary';
                const formatted = formatTriageValue(value);

                return (
                  <div
                    key={key}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: isSummary ? 'rgba(56, 189, 248, 0.08)' : 'rgba(15, 23, 42, 0.42)',
                      border: isSummary
                        ? '1px solid rgba(56, 189, 248, 0.25)'
                        : '1px solid rgba(148, 163, 184, 0.14)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#7dd3fc' }}>{label}</span>
                      {formatted !== '—' && (
                        <button
                          type="button"
                          onClick={() => handleCopyTriageField(label, value)}
                          style={{
                            padding: '2px 8px',
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                            borderRadius: 6,
                            border: '1px solid rgba(148, 163, 184, 0.28)',
                            background: 'rgba(30, 41, 59, 0.75)',
                            color: '#cbd5e1',
                            fontFamily: 'inherit',
                          }}
                        >
                          نسخ
                        </button>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        lineHeight: 1.65,
                        color: '#e2e8f0',
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {formatted}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Auto-Dismiss Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 22,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '9px 16px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.94)',
            color: '#f8fafc',
            border: '1px solid rgba(52, 211, 153, 0.45)',
            boxShadow: '0 8px 24px rgba(2, 6, 23, 0.5)',
            fontSize: 13,
            fontWeight: 600,
            zIndex: 70,
            pointerEvents: 'none',
            animation: 'toastSlideUp 0.2s ease-out',
            fontFamily: "'Cairo', 'Tajawal', 'Segoe UI', system-ui, sans-serif",
          }}
        >
          ✓ {toastMessage}
        </div>
      )}
    </div>
  );
}