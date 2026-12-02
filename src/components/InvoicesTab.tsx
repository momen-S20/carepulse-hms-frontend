import { useEffect, useState, useCallback, type FormEvent, type CSSProperties } from 'react';
import {
  getInvoices,
  createInvoice,
  recordInvoicePayment,
  deleteInvoice,
  type InvoiceSummary,
} from '../services/invoicesService';
import type { PatientSummary } from '../services/patientsService';
import type { AppointmentSummary } from '../services/appointmentsService';

interface InvoicesTabProps {
  patients: PatientSummary[];
  appointments: AppointmentSummary[];
  prefillPatientId?: string;
  prefillAppointmentId?: string;
  prefillNotes?: string;
  onClearPrefill: () => void;
  onError: (message: string) => void;
  onAuthError: (err: unknown, fallbackMessage: string) => void;
  onNotify: (message: string) => void;
  inputStyle: CSSProperties;
  primaryBtnStyle: CSSProperties;
}

export default function InvoicesTab({
  patients,
  appointments,
  prefillPatientId,
  prefillAppointmentId,
  prefillNotes,
  onClearPrefill,
  onError,
  onAuthError,
  onNotify,
  inputStyle,
  primaryBtnStyle,
}: InvoicesTabProps) {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPaymentMethod, setFilterPaymentMethod] = useState('');
  const [searchPatient, setSearchPatient] = useState('');

  const [patientId, setPatientId] = useState('');
  const [appointmentId, setAppointmentId] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'نقدي' | 'تطبيق'>('نقدي');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [activePaymentInvoice, setActivePaymentInvoice] = useState<{
    invoice: InvoiceSummary;
    serial: number;
  } | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentMethodInput, setPaymentMethodInput] = useState<'نقدي' | 'تطبيق'>('نقدي');

  const [pendingDeleteInvoice, setPendingDeleteInvoice] = useState<{
    invoice: InvoiceSummary;
    serial: number;
  } | null>(null);

  const [payingId, setPayingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadInvoices = useCallback(
    async (statusFilter?: string, silent = false) => {
      if (!silent) setLoading(true);
      onError('');
      try {
        const data = await getInvoices(statusFilter ? { status: statusFilter } : undefined);
        setInvoices(data);
      } catch (err: unknown) {
        onAuthError(err, 'تعذر جلب قائمة الفواتير');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onError, onAuthError]
  );

  useEffect(() => {
    loadInvoices(filterStatus);
  }, [filterStatus, loadInvoices]);

  useEffect(() => {
    if (prefillPatientId) setPatientId(prefillPatientId);
    else if (!patientId && patients[0]) setPatientId(String(patients[0].id));

    if (prefillAppointmentId !== undefined) setAppointmentId(prefillAppointmentId);
    if (prefillNotes !== undefined) setNotes(prefillNotes);

    if (prefillPatientId || prefillAppointmentId !== undefined || prefillNotes !== undefined) {
      onClearPrefill();
    }
  }, [prefillPatientId, prefillAppointmentId, prefillNotes, patients, patientId, onClearPrefill]);

  const handlePrintInvoice = (inv: InvoiceSummary, serial: number) => {
    const printWindow = window.open('', '_blank', 'width=760,height=680');
    if (!printWindow) {
      onError('يرجى السماح بفتح النوافذ المنبثقة لطباعة الفاتورة.');
      return;
    }

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const statusMeta: Record<
      string,
      { label: string; bg: string; color: string; border: string }
    > = {
      Paid: {
        label: 'مدفوعة بالكامل',
        bg: '#ecfdf5',
        color: '#047857',
        border: '#a7f3d0',
      },
      Partial: {
        label: 'مدفوعة جزئياً',
        bg: '#fffbeb',
        color: '#b45309',
        border: '#fde68a',
      },
      Unpaid: {
        label: 'غير مدفوعة',
        bg: '#fef2f2',
        color: '#b91c1c',
        border: '#fecaca',
      },
    };

    const currentStatus = statusMeta[inv.status] ?? {
      label: inv.status || '—',
      bg: '#f1f5f9',
      color: '#334155',
      border: '#cbd5e1',
    };

    const safePatient = escapeHtml(inv.patientName || '—');
    const safeMethod = escapeHtml(inv.paymentMethod || '—');
    const safeStatusLabel = escapeHtml(currentStatus.label);
    const safeNotes = inv.notes ? escapeHtml(inv.notes) : '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>فاتورة رقم ${serial}</title>
        <style>
          * {
            box-sizing: border-box;
          }
          body {
            font-family: "Segoe UI", Tahoma, Arial, sans-serif;
            margin: 0;
            padding: 28px 16px;
            color: #0f172a;
            background: #f1f5f9;
          }
          .receipt-box {
            max-width: 580px;
            margin: 0 auto;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 28px;
            box-shadow: 0 10px 25px rgba(15, 23, 42, 0.06);
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 12px;
            border-bottom: 2px solid #f1f5f9;
            padding-bottom: 16px;
            margin-bottom: 20px;
          }
          .title {
            font-size: 21px;
            font-weight: 700;
            margin: 0;
            color: #0f172a;
          }
          .sub {
            font-size: 13px;
            color: #64748b;
            margin-top: 4px;
          }
          .date-box {
            text-align: left;
            font-size: 13px;
            color: #475569;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            padding: 6px 12px;
            border-radius: 8px;
            white-space: nowrap;
          }
          .summary-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 10px;
            margin-bottom: 20px;
          }
          .stat-card {
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 12px;
            background: #f8fafc;
          }
          .stat-label {
            font-size: 12px;
            color: #64748b;
            margin-bottom: 4px;
          }
          .stat-value {
            font-size: 16px;
            font-weight: 700;
            color: #0f172a;
          }
          .stat-paid {
            color: #047857;
          }
          .stat-rem {
            color: #b45309;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 18px;
          }
          th, td {
            text-align: right;
            padding: 11px 10px;
            border-bottom: 1px solid #eef2f6;
            font-size: 14px;
          }
          th {
            color: #64748b;
            font-weight: 600;
            width: 38%;
          }
          td {
            color: #0f172a;
            font-weight: 600;
          }
          .badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 999px;
            font-size: 12.5px;
            font-weight: 700;
            background: ${currentStatus.bg};
            color: ${currentStatus.color};
            border: 1px solid ${currentStatus.border};
          }
          .notes {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-right: 4px solid #0f172a;
            border-radius: 8px;
            padding: 12px 14px;
            font-size: 13px;
            color: #334155;
            margin-bottom: 18px;
          }
          .actions-bar {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            margin-bottom: 14px;
          }
          .print-btn {
            background: #0f172a;
            color: #ffffff;
            border: none;
            border-radius: 8px;
            padding: 8px 16px;
            font-family: inherit;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
          }
          .footer {
            border-top: 1px dashed #cbd5e1;
            padding-top: 14px;
            text-align: center;
            font-size: 12px;
            color: #64748b;
          }
          @media print {
            body {
              background: #ffffff;
              padding: 0;
            }
            .receipt-box {
              box-shadow: none;
              border: 1px solid #cbd5e1;
              max-width: 100%;
            }
            .no-print {
              display: none !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="receipt-box">
          <div class="actions-bar no-print">
            <button type="button" class="print-btn" onclick="window.print()">طباعة الإيصال</button>
          </div>
          <div class="header">
            <div>
              <h1 class="title">إيصال فاتورة — فاتورة ${serial}</h1>
              <div class="sub">نظام إدارة المستشفى</div>
            </div>
            <div class="date-box">${new Date().toLocaleDateString('ar-EG')}</div>
          </div>

          <div class="summary-grid">
            <div class="stat-card">
              <div class="stat-label">الإجمالي</div>
              <div class="stat-value">${inv.totalAmount.toFixed(2)}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">المدفوع</div>
              <div class="stat-value stat-paid">${inv.paidAmount.toFixed(2)}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">المتبقي</div>
              <div class="stat-value stat-rem">${inv.remainingAmount.toFixed(2)}</div>
            </div>
          </div>

          <table>
            <tr><th>اسم المريض</th><td>${safePatient}</td></tr>
            <tr><th>طريقة الدفع</th><td>${safeMethod}</td></tr>
            <tr><th>حالة الفاتورة</th><td><span class="badge">${safeStatusLabel}</span></td></tr>
          </table>

          ${safeNotes ? `<div class="notes"><strong>ملاحظات:</strong> ${safeNotes}</div>` : ''}

          <div class="footer">تم إنشاء هذا الإيصال إلكترونياً</div>
        </div>
        <script>
          window.onload = function () {
            window.print();
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    onError('');

    const parsedPatientId = Number(patientId);
    const parsedTotal = Number(totalAmount);
    const parsedPaid = paidAmount ? Number(paidAmount) : 0;

    if (!Number.isInteger(parsedPatientId) || parsedPatientId <= 0) {
      onError('يرجى اختيار المريض.');
      return;
    }
    if (Number.isNaN(parsedTotal) || parsedTotal <= 0) {
      onError('يرجى إدخال مبلغ إجمالي صحيح أكبر من صفر.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createInvoice({
        patientId: parsedPatientId,
        appointmentId: appointmentId ? Number(appointmentId) : null,
        totalAmount: parsedTotal,
        paidAmount: Number.isNaN(parsedPaid) ? 0 : parsedPaid,
        paymentMethod: paymentMethod.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      setInvoices((prev) => [...prev, created]);
      setAppointmentId('');
      setTotalAmount('');
      setPaidAmount('');
      setNotes('');
      onNotify(`تم إصدار الفاتورة رقم ${invoices.length + 1} بنجاح`);
      await loadInvoices(filterStatus, true);
    } catch (err: unknown) {
      onAuthError(err, 'تعذر إصدار الفاتورة');
    } finally {
      setSubmitting(false);
    }
  };

  const openPaymentBox = (inv: InvoiceSummary, serial: number) => {
    onError('');
    setPendingDeleteInvoice(null);
    setActivePaymentInvoice({ invoice: inv, serial });
    setPaymentAmountInput('');
    setPaymentMethodInput(inv.paymentMethod === 'تطبيق' ? 'تطبيق' : 'نقدي');
  };

  const closePaymentBox = () => {
    setActivePaymentInvoice(null);
    setPaymentAmountInput('');
  };

  const handleConfirmPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePaymentInvoice) return;

    const { invoice: inv, serial } = activePaymentInvoice;
    const amountToAdd = Number(paymentAmountInput);
    const maxRemaining = Number(inv.remainingAmount.toFixed(2));

    onError('');
    if (Number.isNaN(amountToAdd) || amountToAdd <= 0) {
      onError('يرجى إدخال مبلغ دفعة صحيح أكبر من صفر.');
      return;
    }
    if (amountToAdd > maxRemaining + 0.0001) {
      onError(`مبلغ الدفعة يتجاوز المبلغ المتبقي (${maxRemaining.toFixed(2)}).`);
      return;
    }

    const isFullSettlement = Math.abs(amountToAdd - maxRemaining) <= 0.0001;

    setPayingId(inv.id);
    try {
      const updated = await recordInvoicePayment(inv.id, {
        amountToAdd,
        paymentMethod: paymentMethodInput,
        status: isFullSettlement ? 'Paid' : 'Partial',
      });

      setInvoices((prev) => prev.map((item) => (item.id === inv.id ? updated : item)));
      onNotify(
        isFullSettlement
          ? `تم تسجيل السداد الكامل للفاتورة رقم ${serial}`
          : `تم تسجيل دفعة بقيمة ${amountToAdd.toFixed(2)} للفاتورة رقم ${serial}`
      );
      closePaymentBox();
      await loadInvoices(filterStatus, true);
    } catch (err: unknown) {
      onAuthError(err, 'تعذر تسجيل الدفعة للفاتورة');
    } finally {
      setPayingId(null);
    }
  };

  const requestDelete = (inv: InvoiceSummary, serial: number) => {
    onError('');
    closePaymentBox();
    setPendingDeleteInvoice({ invoice: inv, serial });
  };

  const cancelDelete = () => {
    setPendingDeleteInvoice(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteInvoice) return;
    const { invoice: inv, serial } = pendingDeleteInvoice;

    onError('');
    setDeletingId(inv.id);
    try {
      await deleteInvoice(inv.id);
      setInvoices((prev) => prev.filter((item) => item.id !== inv.id));
      if (activePaymentInvoice?.invoice.id === inv.id) {
        closePaymentBox();
      }
      setPendingDeleteInvoice(null);
      onNotify(`تم حذف الفاتورة رقم ${serial}`);
    } catch (err: unknown) {
      onAuthError(err, 'تعذر حذف الفاتورة');
    } finally {
      setDeletingId(null);
    }
  };

  const normalizedSearch = searchPatient.trim().toLowerCase();
  const visibleInvoices = invoices
    .map((inv, idx) => ({ inv, serial: idx + 1 }))
    .filter(({ inv }) => {
      const matchesMethod =
        !filterPaymentMethod || (inv.paymentMethod || '') === filterPaymentMethod;
      const matchesPatient =
        !normalizedSearch || (inv.patientName || '').toLowerCase().includes(normalizedSearch);
      return matchesMethod && matchesPatient;
    });

  const totalSum = invoices.reduce((acc, i) => acc + i.totalAmount, 0);
  const paidSum = invoices.reduce((acc, i) => acc + i.paidAmount, 0);
  const remainingSum = invoices.reduce((acc, i) => acc + i.remainingAmount, 0);

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
          }}
        >
          <div style={{ fontSize: 12, color: '#94a3b8' }}>إجمالي الفواتير</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#f8fafc', marginTop: 4 }}>
            {totalSum.toFixed(2)}
          </div>
        </div>

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 14,
            background: 'rgba(16, 185, 129, 0.09)',
            border: '1px solid rgba(52, 211, 153, 0.28)',
          }}
        >
          <div style={{ fontSize: 12, color: '#6ee7b7' }}>المبالغ المحصّلة</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#a7f3d0', marginTop: 4 }}>
            {paidSum.toFixed(2)}
          </div>
        </div>

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 14,
            background: 'rgba(245, 158, 11, 0.09)',
            border: '1px solid rgba(251, 191, 36, 0.28)',
          }}
        >
          <div style={{ fontSize: 12, color: '#fcd34d' }}>المبالغ المتبقية</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#fde68a', marginTop: 4 }}>
            {remainingSum.toFixed(2)}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="dash-form-card"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}
      >
        <select
          value={patientId}
          onChange={(e) => setPatientId(e.target.value)}
          style={{ ...inputStyle, flex: 1, minWidth: 190 }}
        >
          <option value="">اختر المريض...</option>
          {patients.map((p, idx) => (
            <option key={p.id} value={p.id}>
              {p.fullName} (سجل {idx + 1})
            </option>
          ))}
        </select>

        <select
          value={appointmentId}
          onChange={(e) => setAppointmentId(e.target.value)}
          style={{ ...inputStyle, flex: 1, minWidth: 190 }}
        >
          <option value="">بدون موعد مرتبط (اختياري)</option>
          {appointments.map((a, idx) => (
            <option key={a.id} value={a.id}>
              موعد {idx + 1} — {a.patientName} ({a.doctorName})
            </option>
          ))}
        </select>

        <input
          type="number"
          step="0.01"
          min="0.01"
          placeholder="المبلغ الإجمالي"
          value={totalAmount}
          onChange={(e) => setTotalAmount(e.target.value)}
          style={{ ...inputStyle, width: 145 }}
        />

        <input
          type="number"
          step="0.01"
          min="0"
          placeholder="المدفوع (اختياري)"
          value={paidAmount}
          onChange={(e) => setPaidAmount(e.target.value)}
          style={{ ...inputStyle, width: 150 }}
        />

        <select
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value as 'نقدي' | 'تطبيق')}
          style={{ ...inputStyle, width: 135, cursor: 'pointer' }}
        >
          <option value="نقدي">نقدي</option>
          <option value="تطبيق">تطبيق</option>
        </select>

        <input
          type="text"
          placeholder="ملاحظات (اختياري)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          style={{ ...inputStyle, flex: 1, minWidth: 165 }}
        />

        <button type="submit" disabled={submitting} style={primaryBtnStyle}>
          {submitting ? 'جاري الإصدار...' : 'إصدار فاتورة'}
        </button>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        <input
          type="text"
          placeholder="بحث باسم المريض..."
          value={searchPatient}
          onChange={(e) => setSearchPatient(e.target.value)}
          style={{ ...inputStyle, minWidth: 200 }}
        />

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          style={{ ...inputStyle, cursor: 'pointer' }}
        >
          <option value="">كل حالات الفواتير</option>
          <option value="Unpaid">Unpaid</option>
          <option value="Partial">Partial</option>
          <option value="Paid">Paid</option>
        </select>

        <select
          value={filterPaymentMethod}
          onChange={(e) => setFilterPaymentMethod(e.target.value)}
          style={{ ...inputStyle, cursor: 'pointer' }}
        >
          <option value="">كل طرق الدفع</option>
          <option value="نقدي">نقدي</option>
          <option value="تطبيق">تطبيق</option>
        </select>
      </div>

      {pendingDeleteInvoice && (
        <div
          className="dash-form-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 18,
            padding: '14px 16px',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid rgba(248, 113, 113, 0.45)',
          }}
        >
          <div style={{ color: '#fecaca', fontSize: 13.5, fontWeight: 600 }}>
            تأكيد حذف{' '}
            <span style={{ color: '#ffffff', fontWeight: 700 }}>
              فاتورة {pendingDeleteInvoice.serial}
            </span>{' '}
            للمريض{' '}
            <span style={{ color: '#ffffff', fontWeight: 700 }}>
              {pendingDeleteInvoice.invoice.patientName}
            </span>{' '}
            (الإجمالي: {pendingDeleteInvoice.invoice.totalAmount.toFixed(2)})؟
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              disabled={deletingId === pendingDeleteInvoice.invoice.id}
              onClick={handleConfirmDelete}
              style={{
                padding: '8px 14px',
                cursor: 'pointer',
                background: 'rgba(220, 38, 38, 0.9)',
                color: '#fff',
                border: '1px solid rgba(248, 113, 113, 0.5)',
                borderRadius: 8,
                fontFamily: 'inherit',
                fontWeight: 700,
                fontSize: 12.5,
              }}
            >
              {deletingId === pendingDeleteInvoice.invoice.id ? 'جاري الحذف...' : 'تأكيد الحذف'}
            </button>
            <button
              type="button"
              disabled={deletingId === pendingDeleteInvoice.invoice.id}
              onClick={cancelDelete}
              style={{
                padding: '8px 12px',
                cursor: 'pointer',
                background: 'rgba(148, 163, 184, 0.15)',
                color: '#cbd5e1',
                border: '1px solid rgba(148, 163, 184, 0.3)',
                borderRadius: 8,
                fontFamily: 'inherit',
                fontWeight: 600,
                fontSize: 12.5,
              }}
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {activePaymentInvoice && (
        <form
          onSubmit={handleConfirmPayment}
          className="dash-form-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            marginBottom: 18,
            padding: '14px 16px',
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid rgba(52, 211, 153, 0.4)',
          }}
        >
          <div style={{ color: '#e2e8f0', fontSize: 13.5, fontWeight: 600, marginLeft: 8 }}>
            تسجيل دفعة لـ{' '}
            <span style={{ color: '#6ee7b7' }}>
              فاتورة {activePaymentInvoice.serial} ({activePaymentInvoice.invoice.patientName})
            </span>{' '}
            — المتبقي:{' '}
            <span style={{ color: '#fcd34d' }}>
              {activePaymentInvoice.invoice.remainingAmount.toFixed(2)}
            </span>
          </div>

          <input
            type="number"
            step="0.01"
            min="0.01"
            max={activePaymentInvoice.invoice.remainingAmount}
            placeholder="مبلغ الدفعة"
            value={paymentAmountInput}
            onChange={(e) => setPaymentAmountInput(e.target.value)}
            style={{ ...inputStyle, width: 145 }}
            autoFocus
          />

          <button
            type="button"
            disabled={payingId === activePaymentInvoice.invoice.id}
            onClick={() =>
              setPaymentAmountInput(activePaymentInvoice.invoice.remainingAmount.toFixed(2))
            }
            style={{
              padding: '8px 12px',
              cursor: 'pointer',
              background: 'rgba(59, 130, 246, 0.18)',
              color: '#93c5fd',
              border: '1px solid rgba(96, 165, 250, 0.4)',
              borderRadius: 8,
              fontFamily: 'inherit',
              fontWeight: 600,
              fontSize: 12.5,
            }}
          >
            تعبئة المتبقي
          </button>

          <select
            value={paymentMethodInput}
            onChange={(e) => setPaymentMethodInput(e.target.value as 'نقدي' | 'تطبيق')}
            style={{ ...inputStyle, width: 125, cursor: 'pointer' }}
          >
            <option value="نقدي">نقدي</option>
            <option value="تطبيق">تطبيق</option>
          </select>

          <button
            type="submit"
            disabled={payingId === activePaymentInvoice.invoice.id}
            style={{
              padding: '8px 14px',
              cursor: 'pointer',
              background: 'rgba(16, 185, 129, 0.25)',
              color: '#6ee7b7',
              border: '1px solid rgba(52, 211, 153, 0.5)',
              borderRadius: 8,
              fontFamily: 'inherit',
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            {payingId === activePaymentInvoice.invoice.id ? 'جاري التسجيل...' : 'تأكيد الدفعة'}
          </button>

          <button
            type="button"
            disabled={payingId === activePaymentInvoice.invoice.id}
            onClick={closePaymentBox}
            style={{
              padding: '8px 12px',
              cursor: 'pointer',
              background: 'rgba(148, 163, 184, 0.15)',
              color: '#cbd5e1',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              borderRadius: 8,
              fontFamily: 'inherit',
              fontWeight: 600,
              fontSize: 12.5,
            }}
          >
            إلغاء
          </button>
        </form>
      )}

      {loading && <p style={{ color: '#94a3b8' }}>جاري تحميل الفواتير...</p>}

      {!loading && visibleInvoices.length === 0 && (
        <p style={{ color: '#94a3b8' }}>لا توجد فواتير مطابقة للبحث أو الفلتر الحالي.</p>
      )}

      {!loading && visibleInvoices.length > 0 && (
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
                <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الإجمالي</th>
                <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>المدفوع</th>
                <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>المتبقي</th>
                <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>طريقة الدفع</th>
                <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>الحالة</th>
                <th style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.22)', whiteSpace: 'nowrap' }}>إجراء</th>
              </tr>
            </thead>
            <tbody>
              {visibleInvoices.map(({ inv, serial }) => {
                const isBusy = payingId === inv.id || deletingId === inv.id;
                return (
                  <tr key={inv.id} className="dash-row">
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                      فاتورة {serial}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', fontWeight: 600 }}>
                      {inv.patientName}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)' }}>
                      {inv.totalAmount.toFixed(2)}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#6ee7b7' }}>
                      {inv.paidAmount.toFixed(2)}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', color: '#fcd34d' }}>
                      {inv.remainingAmount.toFixed(2)}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                      {inv.paymentMethod || '—'}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', fontWeight: 700 }}>
                      {inv.status}
                    </td>
                    <td style={{ borderBottom: '1px solid rgba(51, 65, 85, 0.65)', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePrintInvoice(inv, serial)}
                          style={{
                            padding: '6px 10px',
                            cursor: 'pointer',
                            background: 'rgba(59, 130, 246, 0.2)',
                            color: '#93c5fd',
                            border: '1px solid rgba(96, 165, 250, 0.45)',
                            borderRadius: 8,
                            fontFamily: 'inherit',
                            fontWeight: 600,
                            fontSize: 12,
                          }}
                        >
                          طباعة
                        </button>
                        {inv.status !== 'Paid' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openPaymentBox(inv, serial)}
                            style={{
                              padding: '6px 10px',
                              cursor: 'pointer',
                              background: 'rgba(16, 185, 129, 0.2)',
                              color: '#6ee7b7',
                              border: '1px solid rgba(52, 211, 153, 0.45)',
                              borderRadius: 8,
                              fontFamily: 'inherit',
                              fontWeight: 600,
                              fontSize: 12,
                            }}
                          >
                            {payingId === inv.id ? 'جاري السداد...' : 'تسجيل دفعة'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => requestDelete(inv, serial)}
                          style={{
                            padding: '6px 10px',
                            cursor: 'pointer',
                            background: 'rgba(220, 38, 38, 0.88)',
                            color: '#fff',
                            border: '1px solid rgba(248, 113, 113, 0.45)',
                            borderRadius: 8,
                            fontFamily: 'inherit',
                            fontWeight: 600,
                            fontSize: 12,
                          }}
                        >
                          {deletingId === inv.id ? 'حذف...' : 'حذف'}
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
  );
}