import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import type { EducationLevel, UserProfile } from '../types';

interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  education_level: EducationLevel | string;
  grade_level: string;
  preferred_subjects: string[];
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (payload: RegisterPayload) => Promise<{ error?: string; needsEmailVerification?: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOrCreateProfile = useCallback(async (authUser: User) => {
    if (!supabase) return;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (!error && data) {
      setProfile(data as UserProfile);
      return;
    }

    // Create default profile from metadata if database trigger has not created it yet
    const meta = authUser.user_metadata ?? {};
    const fallbackProfile: Partial<UserProfile> = {
      id: authUser.id,
      email: authUser.email ?? '',
      full_name:
        (meta.full_name as string | undefined) ||
        authUser.email?.split('@')[0] ||
        'Pelajar',
      education_level: (meta.education_level as string | undefined) || 'SMA',
      grade_level: (meta.grade_level as string | undefined) || 'Kelas 10',
      preferred_subjects: Array.isArray(meta.preferred_subjects)
        ? (meta.preferred_subjects as string[])
        : [],
      daily_target_minutes: 45,
    };

    const { data: upserted } = await supabase
      .from('profiles')
      .upsert(fallbackProfile, { onConflict: 'id' })
      .select('*')
      .maybeSingle();

    setProfile((upserted as UserProfile | null) ?? (fallbackProfile as UserProfile));
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        await fetchOrCreateProfile(data.session.user);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await fetchOrCreateProfile(nextSession.user);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchOrCreateProfile]);

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase belum dikonfigurasi pada environment frontend.' };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return {};
  };

  const signUp = async (payload: RegisterPayload) => {
    if (!supabase) {
      return { error: 'Supabase belum dikonfigurasi pada environment frontend.' };
    }
    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          full_name: payload.full_name,
          education_level: payload.education_level,
          grade_level: payload.grade_level,
          preferred_subjects: payload.preferred_subjects,
        },
      },
    });
    if (error) return { error: error.message };

    if (data.user && data.session) {
      await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          email: payload.email,
          full_name: payload.full_name,
          education_level: payload.education_level,
          grade_level: payload.grade_level,
          preferred_subjects: payload.preferred_subjects,
          daily_target_minutes: 45,
        },
        { onConflict: 'id' }
      );
      await fetchOrCreateProfile(data.user);
    }

    return {
      needsEmailVerification: Boolean(data.user && !data.session),
    };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
    setUser(null);
  };

  const sendPasswordReset = async (email: string) => {
    if (!supabase) {
      return { error: 'Supabase belum dikonfigurasi pada environment frontend.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) return { error: error.message };
    return {};
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!supabase || !user) {
      return { error: 'Pengguna belum masuk.' };
    }
    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email: user.email ?? '',
          ...updates,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) return { error: error.message };
    setProfile(data as UserProfile);
    return {};
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchOrCreateProfile(user);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        configured: isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        sendPasswordReset,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
