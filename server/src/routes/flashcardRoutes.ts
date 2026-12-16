import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

interface FlashcardRow {
  id: string;
  user_id: string;
  deck_id: string;
  deck_title: string;
  subject: string;
  topic: string;
  front_text: string;
  back_text: string;
  hint: string | null;
  is_mastered: boolean;
  review_count: number;
  last_reviewed_at: string | null;
  created_at: string;
}

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data, error } = await req.supabase
      .from('flashcards')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(`Gagal memuat flashcards: ${error.message}`, 500, 'DB_ERROR');
    }

    const decksMap = new Map<
      string,
      {
        deck_id: string;
        deck_title: string;
        subject: string;
        topic: string;
        total_cards: number;
        mastered_count: number;
        cards: FlashcardRow[];
        created_at: string;
      }
    >();

    for (const card of (data ?? []) as FlashcardRow[]) {
      const existing = decksMap.get(card.deck_id) ?? {
        deck_id: card.deck_id,
        deck_title: card.deck_title,
        subject: card.subject,
        topic: card.topic,
        total_cards: 0,
        mastered_count: 0,
        cards: [],
        created_at: card.created_at,
      };
      existing.total_cards += 1;
      if (card.is_mastered) existing.mastered_count += 1;
      existing.cards.push(card);
      decksMap.set(card.deck_id, existing);
    }

    res.json({ decks: Array.from(decksMap.values()) });
  } catch (err) {
    next(err);
  }
});

const patchCardSchema = z.object({
  is_mastered: z.boolean(),
});

router.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { is_mastered } = patchCardSchema.parse(req.body);
    const cardId = req.params.id;

    const { data: current } = await req.supabase
      .from('flashcards')
      .select('review_count')
      .eq('id', cardId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (!current) {
      throw new AppError('Flashcard tidak ditemukan.', 404, 'NOT_FOUND');
    }

    const { data, error } = await req.supabase
      .from('flashcards')
      .update({
        is_mastered,
        review_count: (current.review_count ?? 0) + 1,
        last_reviewed_at: new Date().toISOString(),
      })
      .eq('id', cardId)
      .eq('user_id', req.user.id)
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Gagal memperbarui flashcard: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ card: data });
  } catch (err) {
    next(err);
  }
});

router.delete('/deck/:deckId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { error } = await req.supabase
      .from('flashcards')
      .delete()
      .eq('deck_id', req.params.deckId)
      .eq('user_id', req.user.id);

    if (error) {
      throw new AppError(`Gagal menghapus set flashcard: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
