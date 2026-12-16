import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  MessageSquarePlus,
  Send,
  Square,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest, getAccessToken, getApiBaseUrl } from '../services/apiClient';
import type { ChatMessage, Conversation, ExplanationStyle } from '../types';
import { EXPLANATION_STYLES, POPULAR_SUBJECTS } from '../utils/constants';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { Alert, Badge, Button, Card, EmptyState, Skeleton, cn, inputClassName } from '../components/ui/Primitives';

export function AiTutorPage() {
  const { profile } = useAuth();

  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [subject, setSubject] = useState(subjectOptions[0] || 'Matematika');
  const [style, setStyle] = useState<ExplanationStyle>('sederhana');
  const [prompt, setPrompt] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingChat, setLoadingChat] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiRequest<{ conversations: Conversation[] }>('/api/conversations');
      setConversations(res.conversations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const openConversation = async (convId: string) => {
    setError(null);
    setLoadingChat(true);
    try {
      const res = await apiRequest<{ conversation: Conversation; messages: ChatMessage[] }>(
        `/api/conversations/${convId}`
      );
      setActiveConversationId(convId);
      setMessages(res.messages);
      if (res.conversation.subject) setSubject(res.conversation.subject);
      if (res.conversation.explanation_style) setStyle(res.conversation.explanation_style);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka percakapan.');
    } finally {
      setLoadingChat(false);
    }
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
  };

  const deleteConversation = async (convId: string) => {
    try {
      await apiRequest(`/api/conversations/${convId}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        startNewChat();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus percakapan.');
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? prompt).trim();
    if (!text || streaming) return;

    setError(null);
    if (!textOverride) setPrompt('');

    const tempUserId = `temp-user-${Date.now()}`;
    const tempAiId = `temp-ai-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        conversation_id: activeConversationId || 'pending',
        role: 'user',
        content: text,
        explanation_style: style,
        created_at: new Date().toISOString(),
      },
      {
        id: tempAiId,
        conversation_id: activeConversationId || 'pending',
        role: 'assistant',
        content: '',
        explanation_style: style,
        created_at: new Date().toISOString(),
      },
    ]);

    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = await getAccessToken();
      const response = await fetch(`${getApiBaseUrl()}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          conversation_id: activeConversationId,
          subject,
          explanation_style: style,
          message: text,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        let errMessage = 'Layanan AI Tutor tidak tersedia.';
        try {
          const payload = await response.json();
          if (payload?.error) errMessage = payload.error;
        } catch {
          // ignore
        }
        throw new Error(errMessage);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let resolvedConversationId = activeConversationId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          let eventName = 'message';
          let dataLine = '';
          for (const l of lines) {
            if (l.startsWith('event:')) eventName = l.slice(6).trim();
            if (l.startsWith('data:')) dataLine += l.slice(5).trim();
          }
          if (!dataLine) continue;

          try {
            const parsed = JSON.parse(dataLine);
            if (eventName === 'meta' && parsed.conversation_id) {
              resolvedConversationId = parsed.conversation_id;
              setActiveConversationId(parsed.conversation_id);
            } else if (eventName === 'delta' && parsed.delta) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAiId ? { ...m, content: m.content + parsed.delta } : m
                )
              );
            } else if (eventName === 'error') {
              throw new Error(parsed.error || 'Terjadi gangguan pada AI Tutor.');
            }
          } catch (innerErr) {
            if (eventName === 'error') throw innerErr;
          }
        }
      }

      await loadConversations();
      if (resolvedConversationId) {
        setActiveConversationId(resolvedConversationId);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'Gagal menghubungi AI Tutor.';
      setError(message);
      setMessages((prev) => prev.filter((m) => m.id !== tempAiId || m.content.trim().length > 0));
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Sidebar Riwayat Percakapan */}
      <Card className="flex flex-col p-3 lg:col-span-3 lg:h-[calc(100vh-8.5rem)]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Riwayat Sesi
          </h2>
          <Button size="sm" variant="secondary" onClick={startNewChat}>
            <MessageSquarePlus className="h-3.5 w-3.5" />
            Baru
          </Button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto">
          {loadingHistory ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
              Belum ada percakapan tersimpan.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={cn(
                  'group flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors',
                  activeConversationId === conv.id
                    ? 'border-indigo-200 bg-indigo-50/70 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-100'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-[#1c2128]'
                )}
              >
                <button
                  type="button"
                  onClick={() => openConversation(conv.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-medium">{conv.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {conv.subject || 'Umum'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => deleteConversation(conv.id)}
                  className="ml-2 rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 dark:hover:bg-red-950/40"
                  title="Hapus percakapan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Main Tutor Chat Window */}
      <Card className="flex flex-col lg:col-span-9 lg:h-[calc(100vh-8.5rem)]">
        {/* Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-[#262c36]">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Mata pelajaran"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-200"
            >
              {subjectOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1">
              {EXPLANATION_STYLES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStyle(item.value)}
                  title={item.description}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    style === item.value
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-400 dark:hover:bg-[#1c2128]'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <Badge variant="neutral">
            {profile?.education_level || 'SMA'} · {profile?.grade_level || 'Kelas 10'}
          </Badge>
        </div>

        {/* Messages Area */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {error && <Alert variant="error" message={error} />}

          {loadingChat ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-3/4" />
              <Skeleton className="ml-auto h-12 w-2/3" />
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              icon={Bot}
              title="Mulai Belajar Bersama AI Tutor"
              description={`Tanyakan konsep ${subject} yang belum kamu pahami. AI akan membimbingmu ${
                EXPLANATION_STYLES.find((s) => s.value === style)?.label.toLowerCase() || 'secara bertahap'
              }, bukan sekadar memberi jawaban singkat.`}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    `Jelaskan konsep dasar ${subject} dengan analogi sederhana`,
                    `Bagaimana cara memahami rumus penting di ${subject}?`,
                    `Beri saya 1 contoh soal ${subject} dan bimbing langkah penyelesaiannya`,
                  ].map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => sendMessage(starter)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-[#30363d] dark:bg-[#161b22] dark:text-slate-300 dark:hover:border-indigo-700"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              }
            />
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={cn('flex gap-3', isUser ? 'justify-end' : 'justify-start')}
                >
                  {!isUser && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-indigo-600 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-indigo-400">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      'max-w-[85%] rounded-xl px-4 py-3 text-sm',
                      isUser
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'border border-slate-200 bg-slate-50/60 text-slate-900 dark:border-[#262c36] dark:bg-[#0d1117] dark:text-slate-100'
                    )}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : msg.content ? (
                      <MarkdownRenderer content={msg.content} />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Menyusun penjelasan...
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-200 text-slate-700 dark:bg-[#21262d] dark:text-slate-300">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Box */}
        <div className="border-t border-slate-200 p-3 sm:p-4 dark:border-[#262c36]">
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Tanyakan materi ${subject}... (Enter untuk kirim, Shift+Enter baris baru)`}
              maxLength={2500}
              className={cn(inputClassName, 'resize-none')}
            />
            {streaming ? (
              <Button type="button" variant="secondary" onClick={stopStreaming} className="h-[58px]">
                <Square className="h-4 w-4" />
                Stop
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => sendMessage()}
                disabled={!prompt.trim()}
                className="h-[58px] px-4"
              >
                <Send className="h-4 w-4" />
                Kirim
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
