import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, onUnauthorized } from '../services/api';
import {
  NotificationItem,
  SystemCapabilities,
  UserPreferences,
  UserProfile,
} from '../types/rahbar';

interface AuthContextValue {
  profile: UserProfile | null;
  preferences: UserPreferences | null;
  capabilities: SystemCapabilities | null;
  notifications: NotificationItem[];
  loading: boolean;
  error: string | null;
  signIn: (email: string, fullName?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  setProfileState: (profile: UserProfile) => void;
  setPreferencesState: (prefs: UserPreferences) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getSession();
      setProfile(data.profile);
      setPreferences(data.preferences);
      setCapabilities(data.capabilities);
      await refreshNotifications();
    } catch {
      setProfile(null);
      setPreferences(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshSession();
    return onUnauthorized(() => {
      setProfile(null);
      setPreferences(null);
      setNotifications([]);
    });
  }, [refreshSession]);

  useEffect(() => {
    if (!preferences) return;
    const root = document.documentElement;
    if (preferences.theme === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [preferences]);

  const signIn = async (email: string, fullName?: string) => {
    setError(null);
    const data = await api.login(email, fullName);
    setProfile(data.profile);
    setPreferences(data.preferences);
    setCapabilities(data.capabilities);
    await refreshNotifications();
  };

  const signOut = async () => {
    await api.logout();
    setProfile(null);
    setPreferences(null);
    setNotifications([]);
  };

  const markAllNotificationsRead = async () => {
    await api.markNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        preferences,
        capabilities,
        notifications,
        loading,
        error,
        signIn,
        signOut,
        refreshSession,
        refreshNotifications,
        markAllNotificationsRead,
        setProfileState: setProfile,
        setPreferencesState: setPreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
