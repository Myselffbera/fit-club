import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import type { ChatMessage, DashboardPayload } from '../types';
import { apiFetch } from '../lib/apiClient';

interface CoachViewProps {
  dashboard: DashboardPayload;
}

const STARTER_PROMPTS = [
  'What should I eat for dinner with my remaining macros today?',
  'Suggest 3 high-protein Indian vegetarian snacks under 200 kcal.',
  'How can I boost my Habit Score above 90 today?',
  'Give me a 20-minute low-impact fat-burning workout.',
];

export function CoachView({ dashboard }: CoachViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiFetch('/api/chat')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: ChatMessage[]) => setMessages(rows))
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const optimisticUser: ChatMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput('');
    setSending(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, date: dashboard.date }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Fit Club Coach could not respond.');
      setMessages((prev) => [...prev, data as ChatMessage]);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    const res = await apiFetch('/api/chat', { method: 'DELETE' });
    if (res.ok) {
      const fresh = (await res.json()) as ChatMessage[];
      setMessages(fresh);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  const remainingProtein = Math.max(
    0,
    Math.round(dashboard.profile.protein_target_g - dashboard.summary.protein_g)
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <aside className="xl:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5 h-fit">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Fit Club AI Coach</h2>
          <p className="text-xs text-slate-400 mt-1">
            Answers are automatically grounded in your SQLite profile, food logs, and workout activity.
          </p>
        </div>

        <div className="divide-y divide-slate-800 text-sm">
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-400">Remaining Calories</span>
            <span className="font-mono tabular-nums font-semibold text-slate-100">
              {dashboard.summary.calories_remaining} kcal
            </span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-400">Protein Left Today</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-400">
              {remainingProtein} g
            </span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-400">Habit Score</span>
            <span className="font-mono tabular-nums font-semibold text-slate-100">
              {dashboard.habit_score.total_score} / 100
            </span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-400">Diet Filter</span>
            <span className="font-medium text-slate-100 capitalize">
              {dashboard.profile.diet_preference.replace('_', '-')}
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-800">
          <p className="text-xs font-semibold text-slate-300">Quick Prompts</p>
          <div className="space-y-2">
            {STARTER_PROMPTS.map((q) => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                disabled={sending}
                className="w-full text-left px-3 py-2 text-xs text-slate-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </aside>

      <section className="xl:col-span-8 bg-slate-900 border border-slate-800 rounded-xl flex flex-col h-[640px]">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Coach Conversation</h3>
            <p className="text-xs text-slate-400">Context synced for {dashboard.date}</p>
          </div>
          <button
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-950 border border-slate-800 text-slate-200'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-300 inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                Analyzing your nutrition & workout data...
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-red-950/60 border border-red-800/70 text-red-300 text-sm rounded-lg">
              {errorMsg}
            </div>
          )}

          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-800 flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about meal swaps, remaining macros, protein targets, or workouts..."
            className="flex-1 px-4 py-2.5 text-sm bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
