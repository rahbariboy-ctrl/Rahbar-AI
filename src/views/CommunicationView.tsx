import { CheckCircle2, Mail, Plus, Send, ShieldCheck } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { StatusLabel } from '../components/common/StatusLabel';
import { api } from '../services/api';
import { CommunicationDraft, VerifiedContact } from '../types/rahbar';

export function CommunicationView() {
  const [contacts, setContacts] = useState<VerifiedContact[]>([]);
  const [drafts, setDrafts] = useState<CommunicationDraft[]>([]);

  const [contactName, setContactName] = useState('');
  const [contactChannel, setContactChannel] = useState<'email' | 'whatsapp' | 'telegram'>('email');
  const [contactHandle, setContactHandle] = useState('');

  const [selectedContactId, setSelectedContactId] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyPrompt, setBodyPrompt] = useState('');
  const [generateWithAi, setGenerateWithAi] = useState(true);
  const [previewDraft, setPreviewDraft] = useState<CommunicationDraft | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await api.getCommunication();
      setContacts(res.contacts);
      setDrafts(res.drafts);
      if (!selectedContactId && res.contacts.length > 0) {
        setSelectedContactId(res.contacts[0].id);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to load communications.');
    }
  }, [selectedContactId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactHandle.trim()) return;
    setFeedback(null);
    try {
      const res = await api.addVerifiedContact({
        name: contactName.trim(),
        channel: contactChannel,
        handle: contactHandle.trim(),
      });
      setContactName('');
      setContactHandle('');
      setSelectedContactId(res.contact.id);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to verify contact.');
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContactId || !bodyPrompt.trim() || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.createCommDraft({
        contactId: selectedContactId,
        subject,
        promptOrBody: bodyPrompt.trim(),
        generateWithAi,
      });
      setBodyPrompt('');
      setSubject('');
      setPreviewDraft(res.draft);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to prepare draft.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSend = async (draftId: string) => {
    setFeedback(null);
    try {
      await api.sendCommDraft(draftId);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'External sending blocked.');
      await loadData();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Verified Contacts Registry */}
        <section className="lg:col-span-4 rounded-xl border border-slate-800/90 bg-[#0B1222] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-base font-semibold text-slate-100">
              Verified Contacts
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Security Policy: RAHBAR AI never sends messages to unverified recipients.
          </p>

          <form onSubmit={handleAddContact} className="space-y-2.5">
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Recipient name"
              required
              className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
            />
            <div className="flex gap-2">
              <select
                value={contactChannel}
                onChange={(e) =>
                  setContactChannel(e.target.value as 'email' | 'whatsapp' | 'telegram')
                }
                className="px-2.5 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
              </select>
              <input
                type="text"
                value={contactHandle}
                onChange={(e) => setContactHandle(e.target.value)}
                placeholder="email / +phone / @handle"
                required
                className="flex-1 px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Verify & Add Contact</span>
            </button>
          </form>

          <div className="divide-y divide-slate-800/70 pt-2">
            {contacts.length === 0 ? (
              <div className="py-4 text-xs text-slate-500 text-center">
                Add a verified contact to compose drafts.
              </div>
            ) : (
              contacts.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200 truncate">{c.name}</div>
                    <div className="text-slate-400 truncate font-mono">
                      {c.channel} · {c.handle}
                    </div>
                  </div>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </div>
              ))
            )}
          </div>
        </section>

        {/* Composer + Mandatory Recipient Preview */}
        <section className="lg:col-span-8 space-y-6">
          <div className="rounded-xl border border-slate-800/90 bg-[#0B1222] p-5">
            <h2 className="font-display text-base font-semibold text-slate-100 mb-3">
              Compose Message Draft
            </h2>

            <form onSubmit={handleCreateDraft} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={selectedContactId}
                  onChange={(e) => setSelectedContactId(e.target.value)}
                  required
                  className="px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200"
                >
                  <option value="">Select verified recipient...</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.channel}: {c.handle})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject (for Email)"
                  className="px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100"
                />
              </div>

              <textarea
                rows={4}
                value={bodyPrompt}
                onChange={(e) => setBodyPrompt(e.target.value)}
                placeholder="Describe what you want to say (or write the exact message)..."
                required
                className="w-full p-3 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-100 placeholder-slate-500"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateWithAi}
                    onChange={(e) => setGenerateWithAi(e.target.checked)}
                    className="rounded border-slate-700 bg-[#070B14] text-blue-600"
                  />
                  <span>Polish & Draft with Gemini AI</span>
                </label>

                <button
                  type="submit"
                  disabled={submitting || !selectedContactId || !bodyPrompt.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Preparing...' : 'Prepare Preview Draft'}</span>
                </button>
              </div>
            </form>

            {feedback && (
              <div className="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-950/20 text-xs text-amber-200">
                {feedback}
              </div>
            )}
          </div>

          {/* Pre-Send Preview & Drafts List */}
          {previewDraft && (
            <div className="rounded-xl border border-blue-500/30 bg-[#0B1222] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-400">
                  Pre-Send Verification Preview
                </span>
                <StatusLabel status={previewDraft.status} />
              </div>
              <div className="text-xs text-slate-300 space-y-1 font-mono">
                <div>To: {previewDraft.recipientName} &lt;{previewDraft.recipientHandle}&gt;</div>
                <div>Channel: {previewDraft.channel}</div>
                <div>Subject: {previewDraft.subject}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap">
                {previewDraft.body}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSend(previewDraft.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Approve & Send via Official API</span>
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-800/90 bg-[#0B1222] overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
              Message Drafts ({drafts.length})
            </div>
            <div className="divide-y divide-slate-800/70">
              {drafts.length === 0 ? (
                <div className="p-5 text-xs text-slate-400 text-center">No drafts created yet.</div>
              ) : (
                drafts.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => setPreviewDraft(d)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setPreviewDraft(d);
                    }}
                    className="p-4 hover:bg-slate-800/35 cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {d.recipientName} · {d.subject}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">{d.body}</div>
                    </div>
                    <StatusLabel status={d.status} />
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
