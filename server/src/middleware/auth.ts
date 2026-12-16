import type { NextFunction, Request, Response } from 'express';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '../config/env.js';
import {
  createPublicSupabaseClient,
  createUserSupabaseClient,
} from '../services/supabaseService.js';

export interface UserProfileContext {
  id: string;
  email: string;
  full_name: string;
  education_level: string;
  grade_level: string;
  preferred_subjects: string[];
  daily_target_minutes: number;
}

export interface AuthenticatedRequest extends Request {
  user?: User;
  accessToken?: string;
  supabase?: SupabaseClient;
  userProfile?: UserProfileContext;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!isSupabaseConfigured()) {
      res.status(503).json({
        error:
          'Layanan autentikasi belum dikonfigurasi. Lengkapi SUPABASE_URL dan SUPABASE_ANON_KEY di server/.env.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Sesi tidak ditemukan. Silakan masuk kembali.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({
        error: 'Token autentikasi tidak valid.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const publicClient = createPublicSupabaseClient();
    const { data, error } = await publicClient.auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({
        error: 'Sesi sudah berakhir atau token tidak valid. Silakan masuk kembali.',
        code: 'INVALID_TOKEN',
      });
      return;
    }

    const userClient = createUserSupabaseClient(token);
    req.user = data.user;
    req.accessToken = token;
    req.supabase = userClient;

    // Load student context from profiles table (never trust client-supplied user IDs)
    const { data: profileRow } = await userClient
      .from('profiles')
      .select('id, email, full_name, education_level, grade_level, preferred_subjects, daily_target_minutes')
      .eq('id', data.user.id)
      .maybeSingle();

    const meta = data.user.user_metadata ?? {};
    req.userProfile = {
      id: data.user.id,
      email: profileRow?.email || data.user.email || '',
      full_name:
        profileRow?.full_name ||
        (meta.full_name as string | undefined) ||
        data.user.email?.split('@')[0] ||
        'Pelajar',
      education_level:
        profileRow?.education_level || (meta.education_level as string | undefined) || 'SMA',
      grade_level:
        profileRow?.grade_level || (meta.grade_level as string | undefined) || 'Kelas 10',
      preferred_subjects: Array.isArray(profileRow?.preferred_subjects)
        ? profileRow.preferred_subjects
        : Array.isArray(meta.preferred_subjects)
        ? (meta.preferred_subjects as string[])
        : [],
      daily_target_minutes: profileRow?.daily_target_minutes ?? 45,
    };

    next();
  } catch (err) {
    next(err);
  }
}
