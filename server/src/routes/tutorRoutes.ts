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
      .from('conversations')
      .select('*')
      .eq('user_id', req.user.id)
      .order('updated_at', { ascending: false })
      .limit(50);

    if (error) {
      throw new AppError(`Gagal memuat riwayat percakapan: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ conversations: data ?? [] });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const conversationId = req.params.id;
    const { data: conversation, error: convErr } = await req.supabase
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (convErr) {
      throw new AppError(`Gagal memuat percakapan: ${convErr.message}`, 500, 'DB_ERROR');
    }
    if (!conversation) {
      throw new AppError('Percakapan tidak ditemukan.', 404, 'NOT_FOUND');
    }

    const { data: messages, error: msgErr } = await req.supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: true });

    if (msgErr) {
      throw new AppError(`Gagal memuat pesan: ${msgErr.message}`, 500, 'DB_ERROR');
    }

    res.json({ conversation, messages: messages ?? [] });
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
      .from('conversations')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id);

    if (error) {
      throw new AppError(`Gagal menghapus percakapan: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
