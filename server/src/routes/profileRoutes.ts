import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120).optional(),
  education_level: z.enum(['SD', 'SMP', 'SMA', 'SMK', 'Perguruan Tinggi']).optional(),
  grade_level: z.string().trim().min(1).max(60).optional(),
  preferred_subjects: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  daily_target_minutes: z.number().int().min(10).max(480).optional(),
});

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi pengguna tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data, error } = await req.supabase
      .from('profiles')
      .select('*')
      .eq('id', req.user.id)
      .maybeSingle();

    if (error) {
      throw new AppError(`Gagal mengambil profil: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ profile: data ?? req.userProfile });
  } catch (err) {
    next(err);
  }
});

router.put('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi pengguna tidak valid', 401, 'UNAUTHORIZED');
    }

    const payload = updateProfileSchema.parse(req.body);
    const { data, error } = await req.supabase
      .from('profiles')
      .upsert(
        {
          id: req.user.id,
          email: req.user.email ?? '',
          ...payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Gagal memperbarui profil: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ profile: data });
  } catch (err) {
    next(err);
  }
});

export default router;
