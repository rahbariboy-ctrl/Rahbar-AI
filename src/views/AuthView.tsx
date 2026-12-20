import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function AuthView() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('rahbarislambihari@gmail.com');
  const [fullName, setFullName] = useState('Rahbar Islam');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email.trim(), fullName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800/90 bg-[#0B1222] p-7">
        <div className="mb-6">
          <div className="text-xs font-medium text-blue-400 mb-2">
            Personal AI Operating System
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-100 mb-2">
            RAHBAR AI
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            One Agent. Multiple Intelligence. One Workspace. Complete Control.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Workspace Name
            </label>
            <input
              id="auth-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
              Workspace Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-950/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Initializing Workspace...' : 'Enter Workspace'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800/80 flex items-start gap-2.5 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
          <span>
            Authenticated via signed server-side HTTP-only session cookies. API keys remain isolated on the server.
          </span>
        </div>
      </div>
    </div>
  );
}
