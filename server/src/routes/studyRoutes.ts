import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordStudyActivity } from '../services/activityService.js';

const router = Router();

const createPlanSchema = z.object({
  title: z.string().trim().min(2, 'Judul rencana belajar wajib diisi').max(160),
  subject: z.string().trim().min(1, 'Mata pelajaran wajib diisi').max(100),
  topic: z.string().trim().max(160).optional().nullable(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD'),
  start_time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Format jam harus HH:MM')
    .optional()
    .nullable(),
  duration_minutes: z.number().int().min(5).max(600).default(30),
  daily_target_minutes: z.number().int().min(10).max(480).optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const updatePlanSchema = createPlanSchema.partial().extend({
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
});

router.get('/plans', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data, error } = await req.supabase
      .from('study_plans')
      .select('*')
      .eq('user_id', req.user.id)
      .order('scheduled_date', { ascending: true })
      .order('start_time', { ascending: true });

    if (error) {
      throw new AppError(`Gagal memuat jadwal belajar: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ plans: data ?? [] });
  } catch (err) {
    next(err);
  }
});

router.post('/plans', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const payload = createPlanSchema.parse(req.body);
    const { data, error } = await req.supabase
      .from('study_plans')
      .insert({
        user_id: req.user.id,
        ...payload,
      })
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Gagal menambahkan jadwal belajar: ${error.message}`, 500, 'DB_ERROR');
    }

    res.status(201).json({ plan: data });
  } catch (err) {
    next(err);
  }
});

router.put('/plans/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const payload = updatePlanSchema.parse(req.body);
    const planId = req.params.id;

    const { data: existing } = await req.supabase
      .from('study_plans')
      .select('*')
      .eq('id', planId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (!existing) {
      throw new AppError('Jadwal belajar tidak ditemukan.', 404, 'NOT_FOUND');
    }

    const updateData: Record<string, unknown> = { ...payload };
    if (payload.status === 'completed' && existing.status !== 'completed') {
      updateData.completed_at = new Date().toISOString();
    } else if (payload.status && payload.status !== 'completed') {
      updateData.completed_at = null;
    }

    const { data, error } = await req.supabase
      .from('study_plans')
      .update(updateData)
      .eq('id', planId)
      .eq('user_id', req.user.id)
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Gagal memperbarui jadwal belajar: ${error.message}`, 500, 'DB_ERROR');
    }

    if (payload.status === 'completed' && existing.status !== 'completed') {
      await recordStudyActivity({
        supabase: req.supabase,
        userId: req.user.id,
        subject: data.subject,
        topic: data.topic || data.title,
        activityType: 'planner',
        referenceId: data.id,
        durationMinutes: data.duration_minutes || 30,
        incrementMaterial: true,
      });
    }

    res.json({ plan: data });
  } catch (err) {
    next(err);
  }
});

router.delete('/plans/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { error } = await req.supabase
      .from('study_plans')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id);

    if (error) {
      throw new AppError(`Gagal menghapus jadwal belajar: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
