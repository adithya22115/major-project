import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, LoaderCircle, Sparkles } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';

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
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([]);
  const endRef = useRef(null);
  const role = String(user?.role || '').toUpperCase();
  const content = ROLE_CONTENT[role] || ROLE_CONTENT.ADMIN;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy, open]);

  const ask = async (question) => {
    const text = question.trim();
    if (!text || busy) return;
    setMessages((current) => [...current, { from: 'user', text }]);
    setInput('');
    setBusy(true);
    try {
      const { data } = await api.post('/work-assistant/chat', { message: text });
      const answer = typeof data?.answer === 'string' ? data.answer.trim() : '';
      if (!answer) throw new Error('The assistant returned an empty response. Please try again.');
      setMessages((current) => [...current, { from: 'assistant', text: answer }]);
    } catch (error) {
      const detail = error.response?.data?.message || error.message;
      setMessages((current) => [...current, {
        from: 'assistant',
        text: detail || 'I could not reach the assistant just now. Please try again in a moment or contact support.',
      }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <section className="mb-3 flex h-[min(540px,calc(100vh-110px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-theme bg-surface shadow-2xl" aria-label={content.title}>
          <header className="flex items-center justify-between border-b border-theme bg-surface2 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-emerald-600/15 p-2 text-emerald-600"><Bot size={19} /></span>
              <div><h2 className="text-sm font-semibold text-primary">{content.title}</h2><p className="text-xs text-muted">MediCycle workflow help</p></div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-lg p-2 text-muted hover:bg-page"><X size={18} /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && <div className="rounded-xl bg-surface2 p-3 text-sm text-secondary">Ask about your {role.toLowerCase().replaceAll('_', ' ')} tasks and MediCycle workflows. This assistant does not provide medical advice.</div>}
            {messages.map((message, index) => <div key={`${index}-${message.from}`} className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${message.from === 'user' ? 'ml-auto bg-emerald-600 text-white' : 'bg-surface2 text-primary'}`}>{message.text}</div>)}
            {busy && <div className="flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" />Thinking…</div>}
            <div ref={endRef} />
          </div>
          {messages.length === 0 && <div className="flex flex-wrap gap-2 px-4 pb-3">{content.prompts.map((prompt) => <button key={prompt} onClick={() => ask(prompt)} className="rounded-full border border-theme px-3 py-1.5 text-left text-xs text-secondary hover:border-emerald-500 hover:text-emerald-600">{prompt}</button>)}</div>}
          <form onSubmit={(event) => { event.preventDefault(); ask(input); }} className="flex gap-2 border-t border-theme p-3">
            <input value={input} onChange={(event) => setInput(event.target.value)} maxLength={1200} placeholder="Ask about your workflow…" aria-label="Ask the work assistant" className="min-w-0 flex-1 rounded-xl border border-theme bg-page px-3 py-2 text-sm text-primary outline-none focus:border-emerald-500" />
            <button type="submit" disabled={!input.trim() || busy} aria-label="Send message" className="rounded-xl bg-emerald-600 px-3 text-white disabled:cursor-not-allowed disabled:opacity-50"><Send size={17} /></button>
          </form>
        </section>
      )}
      <button onClick={() => setOpen((value) => !value)} aria-label={open ? 'Close work assistant' : 'Open work assistant'} className="ml-auto flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 font-medium text-white shadow-lg transition hover:bg-emerald-700">
        {open ? <X size={19} /> : <><Sparkles size={18} />Work Assistant</>}
      </button>
    </div>
  );
}
