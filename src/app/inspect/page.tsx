'use client';

import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { AlertTriangle, Check, ImagePlus, LoaderCircle, ShieldCheck, Upload, X } from 'lucide-react';
import { FreshGuardShell } from '@/components/freshguard-shell';
import { apiRequest } from '@/lib/api';
import type { QualityInspection } from '@/lib/types';

type DetectedTomato = {
  index: number;
  box: { top: number; left: number; bottom: number; right: number };
  inspection: QualityInspection;
};

export default function InspectPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [dimensions, setDimensions] = useState({ width: 4, height: 3 });
  const [orderId, setOrderId] = useState('');
  const [tomatoes, setTomatoes] = useState<DetectedTomato[]>([]);
  const [modelUsed, setModelUsed] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const linkedOrderId = new URLSearchParams(window.location.search).get('orderId');
    if (linkedOrderId) setOrderId(linkedOrderId);
  }, []);

  const selectFile = (selected?: File) => {
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
      setError('Please upload a JPG, PNG or WEBP image.');
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError('Maximum file size is 10 MB.');
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    const url = URL.createObjectURL(selected);
    const image = new window.Image();
    image.onload = () => setDimensions({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = url;
    setFile(selected);
    setPreview(url);
    setTomatoes([]);
    setModelUsed('');
    setError('');
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    selectFile(event.dataTransfer.files[0]);
  };

  const clearPhoto = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview('');
    setFile(null);
    setTomatoes([]);
    setModelUsed('');
    setError('');
  };

  const runInspection = async () => {
    if (!file || loading) return;
    setLoading(true);
    setError('');
    try {
      const body = new FormData();
      body.append('image', file);
      if (orderId.trim()) body.append('order_id', orderId.trim());
      const response = await apiRequest('/api/inspections/batch', { method: 'POST', body });
      const payload = await response.json() as { tomatoes?: Array<Record<string, unknown>> };
      const findings = (payload.tomatoes || []).map(toTomatoFinding);
      setTomatoes(findings);
      setModelUsed('YOLO26 tomato detector and ripeness classifier');
      if (!findings.length) setError('No tomatoes were detected. Try a clearer photo with less overlap.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Inspection could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  const decideTomato = async (tomato: DetectedTomato, decision: 'APPROVED' | 'REJECTED') => {
    setSavingId(tomato.inspection.id);
    setError('');
    try {
      await apiRequest(`/api/inspections/${encodeURIComponent(tomato.inspection.id)}/decision`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: decision === 'APPROVED' ? 'ACCEPT' : 'REJECT', reason: 'Manual quality review of this tomato.' }),
      });
      setTomatoes((current) => current.map((entry) => entry.inspection.id === tomato.inspection.id
        ? { ...entry, inspection: { ...entry.inspection, decision,
          riskLevel: decision === 'APPROVED' ? 'LOW' : 'HIGH',
          recommendation: decision === 'APPROVED' ? 'Accept this tomato for packing.' : 'Reject and separate this tomato.' } }
        : entry));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the decision.');
    } finally {
      setSavingId('');
    }
  };

  const counts = tomatoes.reduce((total, tomato) => {
    total[tomato.inspection.decision] += 1;
    return total;
  }, { APPROVED: 0, REVIEW: 0, REJECTED: 0 });

  return (
    <FreshGuardShell>
      <div className="mx-auto max-w-6xl space-y-7">
        <div>
          <p className="mb-2 text-sm font-semibold text-emerald-700">Quality control</p>
          <h1 className="text-3xl font-bold tracking-tight">Tomato batch inspection</h1>
          <p className="mt-2 text-slate-500">Upload one photo containing several tomatoes. FreshGuard detects each tomato, checks ripeness and rot, then saves each decision separately.</p>
        </div>

        <div className="flex justify-end">
          <label className="text-sm font-semibold text-slate-600">Link to order (optional)
            <input value={orderId} onChange={(event) => setOrderId(event.target.value)} placeholder="Paste order ID" className="ml-2 rounded-lg border border-slate-200 bg-white px-3 py-2 font-normal" />
          </label>
        </div>

        {!preview ? <div onDrop={onDrop} onDragOver={(event) => event.preventDefault()} className="rounded-2xl border-2 border-dashed border-emerald-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><ImagePlus size={30} /></span>
          <h2 className="mt-5 text-lg font-bold">Upload a photo of your tomatoes</h2>
          <p className="mt-2 text-sm text-slate-500">Put the tomatoes on a clear surface, with as little overlap as possible.</p>
          <button onClick={() => input.current?.click()} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700"><Upload size={17} />Choose image</button>
          <p className="mt-4 text-xs text-slate-400">JPG, PNG, WEBP · Maximum 10 MB</p>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event: ChangeEvent<HTMLInputElement>) => selectFile(event.target.files?.[0])} />
        </div> : <>
          <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_.9fr]">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <div className="relative mx-auto w-full" style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}` }}>
                <Image src={preview} alt="Uploaded tomato batch" fill unoptimized sizes="(max-width: 1024px) 100vw, 60vw" className="object-contain" />
                {tomatoes.map((tomato) => <div key={tomato.inspection.id}
                  className={`absolute border-[3px] ${tomato.inspection.decision === 'APPROVED' ? 'border-emerald-400' : tomato.inspection.decision === 'REJECTED' ? 'border-rose-400' : 'border-amber-400'}`}
                  style={{ top: `${tomato.box.top / 10}%`, left: `${tomato.box.left / 10}%`, width: `${(tomato.box.right - tomato.box.left) / 10}%`, height: `${(tomato.box.bottom - tomato.box.top) / 10}%` }}>
                  <span className="absolute -top-7 left-0 rounded-t-md bg-slate-950/85 px-2 py-1 text-xs font-bold text-white">#{tomato.index}</span>
                </div>)}
              </div>
              <div className="flex items-center justify-between gap-3 bg-white p-3">
                <span className="truncate text-sm font-semibold text-slate-600">{file?.name}</span>
                <div className="flex shrink-0 gap-2">
                  <button onClick={clearPhoto} disabled={loading} className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-50" aria-label="Remove image"><X size={17} /></button>
                  <button onClick={runInspection} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{loading ? <><LoaderCircle size={16} className="animate-spin" />Detecting tomatoes…</> : <><ShieldCheck size={16} />{tomatoes.length ? 'Analyze again' : 'Inspect tomatoes'}</>}</button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-bold">{tomatoes.length ? `${tomatoes.length} tomatoes detected` : loading ? 'Analyzing group photo…' : 'Ready to inspect'}</h2>
                {tomatoes.length > 0 && <p className="mt-2 text-sm text-slate-500">{counts.APPROVED} accepted · {counts.REVIEW} need review · {counts.REJECTED} rejected · {modelUsed}</p>}
              </div>
              {tomatoes.map((tomato) => <TomatoResult key={tomato.inspection.id} tomato={tomato} saving={savingId === tomato.inspection.id} onDecision={decideTomato} />)}
              {loading && <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600"><LoaderCircle size={17} className="mr-2 inline animate-spin text-emerald-600" />Detecting tomatoes and classifying ripeness and rot.</div>}
            </div>
          </div>
        </>}

        {error && <div role="alert" className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700"><AlertTriangle size={18} />{error}</div>}
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500"><strong className="text-slate-800">Decision guide:</strong> tomatoes classified as rotten are rejected, other high-confidence tomatoes are accepted, and uncertain results go to review. Review items can be accepted or rejected individually.</div>
      </div>
    </FreshGuardShell>
  );
}

function TomatoResult({ tomato, saving, onDecision }: { tomato: DetectedTomato; saving: boolean; onDecision: (tomato: DetectedTomato, decision: 'APPROVED' | 'REJECTED') => void }) {
  const inspection = tomato.inspection;
  const decisionStyle = inspection.decision === 'APPROVED'
    ? 'bg-emerald-50 text-emerald-700'
    : inspection.decision === 'REJECTED'
      ? 'bg-rose-50 text-rose-700'
      : 'bg-amber-50 text-amber-700';
  return <article className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex items-start justify-between gap-3">
      <div><h3 className="font-bold">Tomato #{tomato.index}</h3><p className="mt-1 text-xs text-slate-500">Inspection {inspection.id}</p></div>
      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${decisionStyle}`}>{inspection.decision}</span>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div className="rounded-lg bg-slate-50 p-3"><span className="text-slate-500">Ripeness confidence</span><strong className="mt-1 block">{inspection.ripenessScore}%</strong></div><div className="rounded-lg bg-slate-50 p-3"><span className="text-slate-500">Surface damage</span><strong className="mt-1 block">Manual check needed</strong></div></div>
    <p className="mt-3 text-sm text-slate-600">{inspection.aiExplanation}</p>
    {inspection.decision === 'REVIEW' && <div className="mt-4 flex gap-2"><button disabled={saving} onClick={() => onDecision(tomato, 'APPROVED')} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}Accept after review</button><button disabled={saving} onClick={() => onDecision(tomato, 'REJECTED')} className="flex-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50">Reject</button></div>}
  </article>;
}

function toTomatoFinding(value: Record<string, unknown>): DetectedTomato {
  const item = value as { index: number; box_2d: number[]; inspection: {
    inspection_id: string; order_id?: string; batch_id?: string; product: string; confidence: number;
    quality_score: number; decision: string; details: string; timestamp: string; employee_id: string;
  } };
  const inspection = item.inspection;
  const decision = inspection.decision === 'ACCEPT' ? 'APPROVED' : inspection.decision === 'REJECT' ? 'REJECTED' : 'REVIEW';
  const shelfLifeEstimateDays = decision === 'REJECTED' ? 1 : decision === 'REVIEW' ? 3 : 7;
  return {
    index: item.index,
    box: { top: item.box_2d[0], left: item.box_2d[1], bottom: item.box_2d[2], right: item.box_2d[3] },
    inspection: {
      id: inspection.inspection_id, orderId: inspection.order_id, productId: 'prod-003', productName: inspection.product,
      batchNumber: inspection.batch_id || '', inspectorId: inspection.employee_id, inspectorName: inspection.employee_id,
      imageUrl: '', overallScore: inspection.quality_score, freshnessScore: inspection.quality_score,
      appearanceScore: inspection.confidence, ripenessScore: inspection.confidence,
      riskLevel: decision === 'APPROVED' ? 'LOW' : decision === 'REVIEW' ? 'MEDIUM' : 'HIGH',
      decision, defects: [], aiExplanation: inspection.details,
      recommendation: decision === 'APPROVED' ? 'Accept this tomato for packing.' : decision === 'REVIEW' ? 'Hold for manual review.' : 'Reject and separate this tomato.',
      shelfLifeEstimateDays, packagingAdvice: 'Store separately until this tomato is packed or reviewed.',
      inspectedAt: inspection.timestamp, isAiGenerated: true,
    },
  };
}
