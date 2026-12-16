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
      .from('summaries')
      .select('*, study_materials(original_filename, source_type, page_count)')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      throw new AppError(`Gagal memuat riwayat rangkuman: ${error.message}`, 500, 'DB_ERROR');
    }

    const summaries = (data ?? []).map((row) => {
      const materialObj = Array.isArray(row.study_materials)
        ? row.study_materials[0]
        : row.study_materials;
      return {
        ...row,
        source_filename:
          (materialObj as { original_filename?: string | null } | null)?.original_filename ??
          null,
      };
    });

    res.json({ summaries });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { error } = await req.supabase
      .from('summaries')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id);

    if (error) {
      throw new AppError(`Gagal menghapus rangkuman: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
