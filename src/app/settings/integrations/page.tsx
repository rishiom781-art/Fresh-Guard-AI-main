'use client';

import React, { useState } from 'react';
import { Database, Sparkles, CheckCircle2, ExternalLink, Save, LoaderCircle } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function IntegrationsSettingsPage() {
  const [geminiKey, setGeminiKey] = useState('');
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseKey, setSupabaseKey] = useState('');
  const [saved, setSaved] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [savingGemini, setSavingGemini] = useState(false);
  const [geminiMessage, setGeminiMessage] = useState('');

  React.useEffect(() => {
    fetch('/api/settings/integrations')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.settings) {
          if (data.settings.supabaseUrl) setSupabaseUrl(data.settings.supabaseUrl);
          setGeminiConfigured(Boolean(data.settings.geminiApiKeyConfigured));
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/settings/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(geminiKey.trim() ? { geminiApiKey: geminiKey.trim() } : {}),
          supabaseUrl,
          supabaseAnonKey: supabaseKey,
        }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveGemini = async () => {
    if (!geminiKey.trim()) {
      setGeminiMessage('Paste your Gemini API key first.');
      return;
    }
    setSavingGemini(true);
    setGeminiMessage('');
    try {
      const res = await fetch('/api/settings/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: geminiKey.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save the Gemini API key.');
      setGeminiConfigured(true);
      setGeminiKey('');
      setGeminiMessage('Gemini API key saved. You can now inspect a group photo.');
    } catch (error) {
      setGeminiMessage(error instanceof Error ? error.message : 'Could not save the Gemini API key.');
    } finally {
      setSavingGemini(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Google Gemini Multimodal Vision API */}
      <Card className="space-y-4">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
              <CardTitle>Google Gemini Vision API</CardTitle>
                <CardDescription>
                  Powers produce optical inspection, defect detection, and quality scoring
                </CardDescription>
              </div>
            </div>
            <Badge variant="cyan" dot>
              Multimodal Vision
            </Badge>
          </div>
        </CardHeader>

        <div className="space-y-3 text-xs max-w-xl">
          <div>
            <label className="block text-slate-400 mb-1">Gemini API Key</label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono focus:outline-none focus:border-emerald-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              The key is stored in this local development app. It is sent to Google Gemini when you run an inspection.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2">
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-[11px]"
            >
              Get free Gemini API Key from Google AI Studio <ExternalLink className="w-3 h-3" />
            </a>

            <div className="flex items-center gap-2">
              {geminiConfigured && <span className="text-[11px] text-emerald-400">Key saved</span>}
              <Button size="sm" variant="outline" onClick={handleSaveGemini} disabled={savingGemini} icon={savingGemini ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}>
                {savingGemini ? 'Saving…' : 'Save API key'}
              </Button>
            </div>
          </div>

          {geminiMessage && (
            <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              {geminiMessage}
            </div>
          )}
        </div>
      </Card>

      {/* Supabase Cloud Database */}
      <Card className="space-y-4">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <CardTitle>Supabase PostgreSQL & Storage</CardTitle>
                <CardDescription>
                  Cloud database persistence, Row Level Security, and image bucket storage
                </CardDescription>
              </div>
            </div>
            <Badge variant="slate">Hybrid Ready</Badge>
          </div>
        </CardHeader>

        <form onSubmit={handleSave} className="space-y-3 text-xs max-w-xl">
          <div>
            <label className="block text-slate-400 mb-1">NEXT_PUBLIC_SUPABASE_URL</label>
            <input
              type="text"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://your-project.supabase.co"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</label>
            <input
              type="password"
              value={supabaseKey}
              onChange={(e) => setSupabaseKey(e.target.value)}
              placeholder="eyJhbGciOi..."
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <a
              href="https://supabase.com/dashboard"
              target="_blank"
              rel="noreferrer"
              className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 text-[11px]"
            >
              Open Supabase Project Dashboard <ExternalLink className="w-3 h-3" />
            </a>

            <Button type="submit" size="sm" icon={<Save className="w-3 h-3" />}>
              Save Credentials
            </Button>
          </div>

          {saved && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Configuration saved successfully</span>
            </div>
          )}
        </form>
      </Card>
    </div>
  );
}
