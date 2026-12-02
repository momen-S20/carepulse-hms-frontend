import { apiRequest } from './api';
export type InvoiceStatus = 'Unpaid' | 'Partial' | 'Paid';

export interface InvoiceSummary {
  id: number;
  patientId: number;
  patientName: string;
  appointmentId?: number | null;
  doctorName?: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: InvoiceStatus;
  paymentMethod?: string | null;
  notes?: string | null;
  issuedAt: string;
  paidAt?: string | null;
}

export interface CreateInvoicePayload {
  patientId: number;
  appointmentId?: number | null;
  totalAmount: number;
  paidAmount?: number;
  paymentMethod?: string;
  notes?: string;
}

export interface RecordPaymentPayload {
  amountToAdd: number;
  paymentMethod?: string;
  status?: InvoiceStatus;
}

export async function getInvoices(filters?: {
  status?: string;
  patientId?: number;
}): Promise<InvoiceSummary[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.patientId && filters.patientId > 0) {
    params.set('patientId', String(filters.patientId));
  }
  const qs = params.toString();
  return apiRequest<InvoiceSummary[]>(`/api/invoices${qs ? `?${qs}` : ''}`);
}

export async function createInvoice(payload: CreateInvoicePayload): Promise<InvoiceSummary> {
  return apiRequest<InvoiceSummary>('/api/invoices', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordInvoicePayment(
  id: number,
  payload: RecordPaymentPayload
): Promise<InvoiceSummary> {
  return apiRequest<InvoiceSummary>(`/api/invoices/${id}/pay`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteInvoice(id: number): Promise<void> {
  await apiRequest<void>(`/api/invoices/${id}`, {
    method: 'DELETE',
  });
}