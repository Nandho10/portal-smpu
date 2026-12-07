import React, { createContext, useContext, useEffect, useState } from 'react';
import { portalBackend } from '../repositories';
import type { SelfRegisterInput, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  provider: 'firebase' | 'local';
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<UserProfile>;
  register: (input: SelfRegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = portalBackend.auth.onAuthStateChange((nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const signIn = async (email: string, password: string, rememberMe = true) => {
    const profile = await portalBackend.auth.signIn(email, password, rememberMe);
    setUser(profile);
    return profile;
  };

  const register = async (input: SelfRegisterInput) => {
    await portalBackend.auth.register(input);
  };

  const signOut = async () => {
    await portalBackend.auth.signOut();
    setUser(null);
  };

  const sendPasswordReset = async (email: string) => {
    await portalBackend.auth.sendPasswordReset(email);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    await portalBackend.auth.changePassword(currentPassword, newPassword);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        provider: portalBackend.provider,
        signIn,
        register,
        signOut,
        sendPasswordReset,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
