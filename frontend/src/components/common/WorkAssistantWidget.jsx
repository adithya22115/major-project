import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, LoaderCircle, Sparkles, Plus, Trash2, History } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

const ROLE_CONTENT = {
  DONOR: { title: 'Donor assistant', prompts: ['How do I donate medicine?', 'What happens after I submit a donation?', 'Where can I track my donation?'] },
  RECIPIENT: { title: 'Recipient assistant', prompts: ['How do I request medicine?', 'How can I track my request?', 'What should I prepare for a request?'] },
  DELIVERY_PARTNER: { title: 'Delivery assistant', prompts: ['How do I accept a delivery?', 'How do I update delivery status?', 'How do I confirm a handoff?'] },
  PHARMACY: { title: 'Pharmacy assistant', prompts: ['How do I review a donation?', 'How do I update inventory?', 'How do I handle a medicine request?'] },
  DOCTOR: { title: 'Doctor assistant', prompts: ['Where can I review appointments?', 'How does doctor verification work?', 'How do I update an appointment?'] },
  ADMIN: { title: 'Admin assistant', prompts: ['What can I review in Verifications?', 'Where are platform reports?', 'How do I manage users?'] },
};

export default function WorkAssistantWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState([]);
  const [recent, setRecent] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const active = useRef(null);
  const inputRef = useRef(null);
  const endRef = useRef(null);
  const content = ROLE_CONTENT[user?.role];
  const busy = turns.at(-1)?.pending;

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (open && !showHistory) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [turns, open, showHistory]);

  if (!content) return null;

  // Chats stay in memory for the current account and role only.
  const switchChat = (selected = null, keepCurrent = true) => {
    active.current?.abort();
    active.current = null;
    const saved = recent.filter(chat => chat !== selected);
    const completed = turns.filter(turn => !turn.pending);
    if (keepCurrent && completed.length) saved.unshift(completed);
    setRecent(saved.slice(0, 10));
    setTurns(selected || []);
    setInput('');
    setShowHistory(false);
    inputRef.current?.focus();
  };

  const ask = async (question) => {
    const text = question.trim();
    if (!text || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const history = turns.filter(turn => turn.answer).slice(-3)
      .map(turn => ({ question: turn.question, answer: turn.answer.slice(0, 4000) }));
    setTurns([...turns, { question: text, pending: true }]);
    setInput('');
    try {
      const { data } = await api.post('/work-assistant/chat', { message: text, history }, {
        signal: controller.signal,
      });
      const answer = typeof data?.answer === 'string' ? data.answer.trim() : '';
      if (!answer) throw new Error('Empty answer');
      if (!controller.signal.aborted) setTurns([...turns, { question: text, answer }]);
    } catch {
      if (!controller.signal.aborted) setTurns([...turns, { question: text, failed: true }]);
    } finally {
      if (active.current === controller) active.current = null;
    }
  };

  const actionClass = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-secondary hover:bg-surface2 disabled:opacity-45';

  return (
    <div className="fixed bottom-4 right-4 z-40 sm:bottom-5 sm:right-5">
      {open && (
        <section className="mb-3 flex h-[min(580px,calc(100dvh-108px))] w-[min(390px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-theme bg-surface shadow-2xl" aria-label={content.title}>
          <header className="flex items-center justify-between bg-surface2 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-emerald-600/15 p-2 text-emerald-600"><Bot size={20} /></span>
              <div>
                <h2 className="text-sm font-semibold text-primary">{content.title}</h2>
                <p className="text-xs text-muted">MediCycle workflow help</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-lg p-2 text-muted hover:bg-page"><X size={18} /></button>
          </header>
          <div className="flex items-center justify-between gap-1 border-b border-theme px-2 py-1.5">
            <button onClick={() => switchChat()} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
              <Plus size={15} /> New Chat
            </button>
            <button className={actionClass} aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>
              <History size={15} /> {showHistory ? 'Back' : 'History'}
            </button>
            <button className={actionClass} onClick={() => switchChat(null, false)} disabled={showHistory || (!turns.length && !input)}>
              <Trash2 size={14} /> Clear Chat
            </button>
          </div>
          {showHistory ? (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              <h3 className="text-sm font-semibold text-primary">Recent chats</h3>
              <p className="text-xs text-muted">New Chat keeps up to 10 previous chats here until you reload, change roles or sign out. Clear Chat removes the current conversation.</p>
              {!recent.length && <p className="text-sm text-secondary">No previous chats yet.</p>}
              {recent.map((chat, index) => (
                <button key={index} onClick={() => switchChat(chat)} className="block w-full truncate rounded-xl bg-surface2 px-3 py-3 text-left text-sm text-primary hover:text-emerald-600">
                  {chat[0].question}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div role="log" aria-label="Conversation" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                {!turns.length && <>
                  <p className="rounded-xl bg-surface2 p-3 text-sm text-secondary">What are you working on? Ask about a task or choose a question below. Leave out personal and medical details.</p>
                  {content.prompts.map(prompt => (
                    <button key={prompt} onClick={() => ask(prompt)} className="block rounded-2xl border border-theme px-3 py-2 text-left text-sm text-secondary hover:border-emerald-500 hover:text-emerald-600">{prompt}</button>
                  ))}
                </>}
                {turns.map((turn, index) => (
                  <div key={index} className="space-y-3 whitespace-pre-wrap break-words text-sm">
                    <div className="ml-auto w-fit max-w-[90%] rounded-2xl bg-emerald-600 px-3 py-2 text-white">{turn.question}</div>
                    {turn.pending ? (
                      <div className="flex items-center gap-2 text-muted"><LoaderCircle size={16} className="animate-spin" />Thinking…</div>
                    ) : (
                      <div className="w-fit max-w-[90%] rounded-2xl bg-surface2 px-3 py-2 text-primary">
                        {turn.failed ? 'I couldn’t reach the assistant. Please send your question again.' : turn.answer}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <form onSubmit={event => { event.preventDefault(); ask(input); }} className="flex gap-2 border-t border-theme p-3">
                <input ref={inputRef} value={input} onChange={event => setInput(event.target.value)} maxLength={1200} placeholder="Ask about your workflow…" aria-label="Ask the work assistant" className="min-w-0 flex-1 rounded-xl border border-theme bg-page px-3 py-2 text-sm text-primary outline-none focus:border-emerald-500" />
                <button type="submit" disabled={!input.trim() || busy} aria-label="Send message" className="rounded-xl bg-emerald-600 px-3 text-white disabled:cursor-not-allowed disabled:opacity-50"><Send size={17} /></button>
              </form>
            </>
          )}
        </section>
      )}
      <button onClick={() => setOpen(value => !value)} aria-label={open ? 'Close work assistant' : 'Open work assistant'} className="ml-auto flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 font-medium text-white shadow-lg transition hover:bg-emerald-700">
        {open ? <X size={19} /> : <><Sparkles size={18} />Work Assistant</>}
      </button>
    </div>
  );
}
