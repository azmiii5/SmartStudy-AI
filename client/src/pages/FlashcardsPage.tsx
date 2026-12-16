import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { FlashcardDeck, FlashcardItem } from '../types';
import { POPULAR_SUBJECTS } from '../utils/constants';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  cn,
  inputClassName,
} from '../components/ui/Primitives';

export function FlashcardsPage() {
  const { profile } = useAuth();
  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const [subject, setSubject] = useState(subjectOptions[0] || 'Biologi');
  const [topic, setTopic] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [count, setCount] = useState(8);

  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [loadingDecks, setLoadingDecks] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDecks = async () => {
    setLoadingDecks(true);
    try {
      const res = await apiRequest<{ decks: FlashcardDeck[] }>('/api/flashcards');
      setDecks(res.decks);
      if (res.decks.length > 0 && !activeDeckId) {
        setActiveDeckId(res.decks[0].deck_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat kumpulan flashcards.');
    } finally {
      setLoadingDecks(false);
    }
  };

  useEffect(() => {
    loadDecks();
  }, []);

  const activeDeck = decks.find((d) => d.deck_id === activeDeckId) ?? null;
  const activeCard: FlashcardItem | null = activeDeck?.cards[cardIndex] ?? null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (topic.trim().length < 2) {
      setError('Masukkan topik materi minimal 2 karakter.');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{ deck: FlashcardDeck }>('/api/ai/flashcards', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          topic: topic.trim(),
          source_text: sourceText.trim() || undefined,
          count: Number(count),
        }),
      });
      setDecks((prev) => [res.deck, ...prev]);
      setActiveDeckId(res.deck.deck_id);
      setCardIndex(0);
      setFlipped(false);
      setTopic('');
      setSourceText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat flashcards.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleMastered = async (card: FlashcardItem) => {
    setToggling(true);
    try {
      const res = await apiRequest<{ card: FlashcardItem }>(`/api/flashcards/${card.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_mastered: !card.is_mastered }),
      });
      setDecks((prev) =>
        prev.map((deck) => {
          if (deck.deck_id !== card.deck_id) return deck;
          const updatedCards = deck.cards.map((c) => (c.id === card.id ? res.card : c));
          return {
            ...deck,
            cards: updatedCards,
            mastered_count: updatedCards.filter((c) => c.is_mastered).length,
          };
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status kartu.');
    } finally {
      setToggling(false);
    }
  };

  const handleDeleteDeck = async (deckId: string) => {
    try {
      await apiRequest(`/api/flashcards/deck/${deckId}`, { method: 'DELETE' });
      const remaining = decks.filter((d) => d.deck_id !== deckId);
      setDecks(remaining);
      if (activeDeckId === deckId) {
        setActiveDeckId(remaining[0]?.deck_id ?? null);
        setCardIndex(0);
        setFlipped(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus deck flashcard.');
    }
  };

  const moveCard = (delta: number) => {
    if (!activeDeck) return;
    const nextIdx = (cardIndex + delta + activeDeck.cards.length) % activeDeck.cards.length;
    setFlipped(false);
    setCardIndex(nextIdx);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Generator */}
        <Card className="p-5 lg:col-span-4">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Buat Set Flashcards AI
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Latih daya ingat aktif (active recall) dengan kartu tanya-jawab otomatis.
          </p>

          <form onSubmit={handleGenerate} className="mt-4 space-y-3.5">
            {error && <Alert variant="error" message={error} />}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mata Pelajaran
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={inputClassName}
              >
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Topik
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Contoh: Sel & Organel"
                  className={inputClassName}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Kartu
                </label>
                <input
                  type="number"
                  min={3}
                  max={16}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className={inputClassName}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Catatan Materi (Opsional)
              </label>
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Tempel poin materi jika ingin kartu dibuat tepat dari catatanmu..."
                className={inputClassName}
              />
            </div>

            <Button type="submit" loading={generating} className="w-full">
              {generating ? 'Menyusun Kartu...' : 'Generate Flashcards'}
            </Button>
          </form>
        </Card>

        {/* Interactive Card Player */}
        <Card className="p-5 lg:col-span-8">
          {!activeDeck || !activeCard ? (
            <EmptyState
              icon={Layers}
              title="Belum ada set flashcard aktif"
              description="Buat set flashcard baru di sebelah kiri atau pilih deck tersimpan di bawah untuk mulai mengulas materi."
            />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-[#262c36]">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="indigo">{activeDeck.subject}</Badge>
                    <Badge variant={activeCard.is_mastered ? 'success' : 'neutral'}>
                      {activeCard.is_mastered ? 'Sudah Dikuasai' : 'Sedang Dipelajari'}
                    </Badge>
                  </div>
                  <h2 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {activeDeck.deck_title}
                  </h2>
                </div>

                <div className="text-right font-mono text-xs text-slate-500">
                  Kartu {cardIndex + 1} / {activeDeck.cards.length} · Dikuasai{' '}
                  {activeDeck.mastered_count}/{activeDeck.cards.length}
                </div>
              </div>

              {/* Flippable Card */}
              <div className="perspective-1000">
                <button
                  type="button"
                  onClick={() => setFlipped((prev) => !prev)}
                  className={cn(
                    'transform-style-3d relative min-h-[240px] w-full rounded-xl border border-slate-200 text-left transition-transform duration-500 dark:border-[#30363d]',
                    flipped && 'rotate-y-180'
                  )}
                >
                  {/* Front */}
                  <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-xl bg-slate-50/80 p-6 dark:bg-[#0d1117]">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono uppercase tracking-wider">Pertanyaan</span>
                      <span className="inline-flex items-center gap-1">
                        <RotateCw className="h-3.5 w-3.5" /> Klik untuk balik
                      </span>
                    </div>
                    <p className="my-auto text-center text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                      {activeCard.front_text}
                    </p>
                    <p className="text-center text-xs text-slate-400">
                      {activeCard.hint ? `Petunjuk: ${activeCard.hint}` : '\u00A0'}
                    </p>
                  </div>

                  {/* Back */}
                  <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-xl bg-indigo-50/70 p-6 dark:bg-indigo-950/40">
                    <div className="flex items-center justify-between text-xs text-indigo-500 dark:text-indigo-300">
                      <span className="font-mono uppercase tracking-wider">Jawaban</span>
                      <span className="inline-flex items-center gap-1">
                        <RotateCw className="h-3.5 w-3.5" /> Klik untuk kembali
                      </span>
                    </div>
                    <p className="my-auto text-center text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                      {activeCard.back_text}
                    </p>
                    <p className="text-center text-[11px] text-slate-500">
                      Diulas {activeCard.review_count} kali
                    </p>
                  </div>
                </button>
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => moveCard(-1)}>
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => moveCard(1)}>
                    Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>

                <Button
                  size="sm"
                  variant={activeCard.is_mastered ? 'secondary' : 'primary'}
                  loading={toggling}
                  onClick={() => handleToggleMastered(activeCard)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {activeCard.is_mastered ? 'Tandai Belum Dikuasai' : 'Tandai Sudah Dikuasai'}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Saved Decks */}
      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Kumpulan Flashcards Tersimpan
        </h2>
        {loadingDecks ? (
          <Skeleton className="h-24 w-full" />
        ) : decks.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Belum ada kumpulan flashcard yang disimpan.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {decks.map((deck) => (
              <div
                key={deck.deck_id}
                className={cn(
                  'flex items-start justify-between rounded-lg border p-3.5 transition-colors',
                  activeDeckId === deck.deck_id
                    ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-700 dark:bg-indigo-950/30'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-[#262c36] dark:hover:bg-[#1c2128]'
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveDeckId(deck.deck_id);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {deck.deck_title}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {deck.subject} · {deck.mastered_count}/{deck.total_cards} dikuasai
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteDeck(deck.deck_id)}
                  className="ml-2 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  title="Hapus set flashcard"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
