export interface StoredUser {
  email: string;
  fullName?: string;
  roles: string[];
}

const USER_STORAGE_KEY = 'hospital_current_user';

export function saveCurrentUser(user: StoredUser): void {
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function getCurrentUser(): StoredUser | null {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}

export function clearCurrentUser(): void {
  localStorage.removeItem(USER_STORAGE_KEY);
}

export function extractUserFromToken(token: string | null): StoredUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonPayload = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload) as Record<string, unknown>;

    const emailCandidate =
      payload.email ||
      payload.unique_name ||
      payload.sub ||
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] ||
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'];

    const roleCandidate =
      payload.role ||
      payload.roles ||
      payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];

    const roles: string[] = Array.isArray(roleCandidate)
      ? roleCandidate.map(String)
      : roleCandidate
        ? [String(roleCandidate)]
        : [];

    if (!emailCandidate && roles.length === 0) return null;

    return {
      email: typeof emailCandidate === 'string' && emailCandidate.trim() ? emailCandidate.trim() : 'مستخدم مسجّل',
      roles,
    };
  } catch {
    return null;
  }
}