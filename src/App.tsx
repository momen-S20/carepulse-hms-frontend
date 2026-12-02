import { useState } from 'react';
import Login, { type LoginResponse } from './components/Login';
import Dashboard from './components/Dashboard';
import { clearToken, getToken } from './services/api';
import {
  clearCurrentUser,
  extractUserFromToken,
  getCurrentUser,
  saveCurrentUser,
  type StoredUser,
} from './utils/authStorage';

function resolveInitialUser(): StoredUser | null {
  const stored = getCurrentUser();
  if (stored) return stored;

  const tokenUser = extractUserFromToken(getToken());
  if (tokenUser) {
    saveCurrentUser(tokenUser);
    return tokenUser;
  }

  return null;
}

export default function App() {
  const [authInfo, setAuthInfo] = useState<StoredUser | null>(() => resolveInitialUser());
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getToken()));

  function handleLogout() {
    clearToken();
    clearCurrentUser();
    setAuthInfo(null);
    setHasToken(false);
  }

  function handleLoginSuccess(data: LoginResponse) {
    const tokenUser = extractUserFromToken(getToken());
    const roles = data.role ? [data.role] : tokenUser?.roles ?? [];

    const userToStore: StoredUser = {
      email: data.email?.trim() || tokenUser?.email || 'مستخدم مسجّل',
      fullName: data.fullName,
      roles,
    };

    saveCurrentUser(userToStore);
    setAuthInfo(userToStore);
    setHasToken(true);
  }

  if (hasToken) {
    return (
      <Dashboard
        userEmail={authInfo?.email || 'مستخدم مسجّل'}
        onLogout={handleLogout}
      />
    );
  }

  return <Login onLoginSuccess={handleLoginSuccess} />;
}