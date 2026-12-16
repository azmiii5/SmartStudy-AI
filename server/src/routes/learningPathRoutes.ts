import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data, error } = await req.supabase
      .from('learning_progress')
      .select('id, subject, topic, learning_path_data, updated_at')
      .eq('user_id', req.user.id)
      .not('learning_path_data', 'is', null)
      .order('updated_at', { ascending: false })
      .limit(20);

    if (error) {
      throw new AppError(`Gagal memuat jalur belajar: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ learning_paths: data ?? [] });
  } catch (err) {
    next(err);
  }
});

export default router;
