import { useState, type FormEvent } from 'react';
import { apiRequest, ApiError, setToken } from '../services/api';
import { extractUserFromToken, saveCurrentUser } from '../utils/authStorage';

export interface LoginResponse {
  token?: string;
  accessToken?: string;
  role?: string;
  email?: string;
  fullName?: string;
}

interface LoginProps {
  onLoginSuccess?: (authData: LoginResponse) => void;
}

const DEMO_EMAIL = (import.meta.env.VITE_DEMO_EMAIL as string | undefined)?.trim() || '';
const DEMO_PASSWORD = (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) || '';
const HAS_DEMO_CREDENTIALS = Boolean(DEMO_EMAIL && DEMO_PASSWORD);

export default function Login({ onLoginSuccess }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFillDemoCredentials() {
    if (!HAS_DEMO_CREDENTIALS) return;
    setError(null);
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const submittedEmail = email.trim();

    try {
      const data = await apiRequest<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: submittedEmail,
          password,
        }),
      });

      const receivedToken = data?.token || data?.accessToken;
      if (!receivedToken) {
        throw new Error('تم تسجيل الدخول ولكن لم يتم استلام رمز التوثيق (Token) من الخادم.');
      }

      setToken(receivedToken);

      const fromToken = extractUserFromToken(receivedToken);
      const resolvedEmail = data?.email?.trim() || submittedEmail || fromToken?.email || 'مستخدم مسجّل';
      const resolvedRoles = data?.role
        ? [data.role]
        : fromToken?.roles ?? [];

      const normalizedData: LoginResponse = {
        ...data,
        email: resolvedEmail,
        role: data?.role || resolvedRoles[0],
      };

      saveCurrentUser({
        email: resolvedEmail,
        fullName: data?.fullName,
        roles: resolvedRoles,
      });

      onLoginSuccess?.(normalizedData);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 || err.status === 400) {
          setError('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
        } else {
          setError(err.message);
        }
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('حدث خطأ غير متوقع أثناء تسجيل الدخول.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      dir="rtl"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        background:
          'radial-gradient(circle at 16% 18%, rgba(14, 165, 233, 0.18), transparent 42%), radial-gradient(circle at 84% 80%, rgba(99, 102, 241, 0.18), transparent 45%), #090d16',
        color: '#f1f5f9',
        fontFamily: "'Cairo', 'Tajawal', 'Segoe UI', system-ui, sans-serif",
      }}
    >
      <style>{`
        @keyframes loginFadeSlide {
          from {
            opacity: 0;
            transform: translateY(14px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .hos-login-input {
          width: 100%;
          box-sizing: border-box;
          padding: 11px 14px;
          border-radius: 12px;
          border: 1px solid rgba(148, 163, 184, 0.25);
          background: rgba(15, 23, 42, 0.78);
          color: #f8fafc;
          font-family: inherit;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
        }
        .hos-login-input:focus {
          border-color: rgba(56, 189, 248, 0.75);
          box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.16);
          background: rgba(15, 23, 42, 0.96);
        }
        .hos-login-input::placeholder {
          color: #64748b;
        }
        .hos-login-btn {
          width: 100%;
          padding: 12px 18px;
          margin-top: 4px;
          border-radius: 12px;
          border: 1px solid rgba(125, 211, 252, 0.45);
          background: linear-gradient(135deg, #0284c7, #2563eb 55%, #4f46e5);
          color: #ffffff;
          font-family: inherit;
          font-size: 15px;
          font-weight: 700;
          box-shadow: 0 10px 24px rgba(37, 99, 235, 0.34);
          transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
        }
        .hos-login-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 14px 28px rgba(37, 99, 235, 0.44);
        }
        .hos-login-btn:active:not(:disabled) {
          transform: translateY(0);
        }
        .hos-demo-btn {
          width: 100%;
          padding: 10px 14px;
          border-radius: 12px;
          border: 1px dashed rgba(125, 211, 252, 0.42);
          background: rgba(14, 165, 233, 0.1);
          color: #bae6fd;
          font-family: inherit;
          font-size: 13px;
          font-weight: 600;
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .hos-demo-btn:hover:not(:disabled) {
          background: rgba(14, 165, 233, 0.18);
          border-color: rgba(125, 211, 252, 0.7);
        }
      `}</style>

      <div
        style={{
          width: '100%',
          maxWidth: 420,
          padding: '30px 26px',
          borderRadius: 24,
          background: 'linear-gradient(165deg, rgba(15, 23, 42, 0.92), rgba(23, 37, 84, 0.78))',
          backdropFilter: 'blur(14px)',
          border: '1px solid rgba(125, 211, 252, 0.25)',
          boxShadow: '0 24px 60px rgba(2, 6, 23, 0.68)',
          animation: 'loginFadeSlide 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              width: 54,
              height: 54,
              margin: '0 auto 14px',
              borderRadius: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.22), rgba(99, 102, 241, 0.22))',
              border: '1px solid rgba(125, 211, 252, 0.45)',
              color: '#7dd3fc',
              boxShadow: '0 10px 24px rgba(2, 132, 199, 0.22)',
            }}
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2v20M2 12h20" />
              <circle cx="12" cy="12" r="9" strokeOpacity="0.35" />
            </svg>
          </div>

          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.01em' }}>
            تسجيل الدخول — نظام المستشفى
          </h2>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#94a3b8' }}>
            سجّل دخولك لإدارة الأطباء والمواعيد وأداة التقييم الذكي
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          <div>
            <label
              htmlFor="email"
              style={{ display: 'block', marginBottom: 7, fontSize: 13.5, fontWeight: 600, color: '#cbd5e1' }}
            >
              البريد الإلكتروني
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="أدخل البريد الإلكتروني"
              className="hos-login-input"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              style={{ display: 'block', marginBottom: 7, fontSize: 13.5, fontWeight: 600, color: '#cbd5e1' }}
            >
              كلمة المرور
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="hos-login-input"
                style={{ paddingLeft: 68 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  padding: '4px 8px',
                  borderRadius: 8,
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  background: 'rgba(30, 41, 59, 0.75)',
                  color: '#bae6fd',
                  fontFamily: 'inherit',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {showPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
          </div>

          {HAS_DEMO_CREDENTIALS && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(15, 23, 42, 0.65)',
                border: '1px solid rgba(125, 211, 252, 0.22)',
                display: 'grid',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.5 }}>
                نسخة عرض تجريبية (Demo): يمكنك تعبئة بيانات الحساب التجريبي ثم الضغط على «دخول».
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleFillDemoCredentials}
                className="hos-demo-btn"
                style={{ cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.65 : 1 }}
              >
                تعبئة بيانات العرض التجريبي (Demo)
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                color: '#fca5a5',
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(248, 113, 113, 0.45)',
                padding: '10px 12px',
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="hos-login-btn"
            style={{ cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1 }}
          >
            {loading ? 'جاري تسجيل الدخول...' : 'دخول'}
          </button>
        </form>
      </div>
    </div>
  );
}