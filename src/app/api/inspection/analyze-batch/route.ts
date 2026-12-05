import { spawn } from 'node:child_process';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { store } from '@/lib/db/store';

export const runtime = 'nodejs';

type TomatoFinding = {
  box_2d: number[];
  ripeness: string;
  confidence: number;
};

function inspectTomatoes(image: Buffer): Promise<TomatoFinding[]> {
  const root = process.cwd();
  const python = process.platform === 'win32'
    ? path.join(root, '.venv', 'Scripts', 'python.exe')
    : path.join(root, '.venv', 'bin', 'python');
  const executable = process.env.FRESHGUARD_PYTHON || python;
  const script = path.join(root, 'models', 'tomato_infer.py');

  return new Promise((resolve, reject) => {
    const child = spawn(executable, [script], { stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '';
    let errors = '';
    const timeout = setTimeout(() => child.kill(), 120_000);
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { errors += chunk; });
    child.on('error', (error) => { clearTimeout(timeout); reject(error); });
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error(errors.trim() || 'Tomato model process did not complete.'));
        return;
      }
      try {
        const result = JSON.parse(output.trim().split(/\r?\n/).at(-1) || '{}') as { tomatoes?: TomatoFinding[] };
        resolve(Array.isArray(result.tomatoes) ? result.tomatoes : []);
      } catch {
        reject(new Error('Tomato model returned an unreadable result.'));
      }
    });
    child.stdin.end(image);
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { imageBase64, orderId, batchNumber } = body;
    if (typeof imageBase64 !== 'string' || !/^data:image\/(?:jpeg|png|webp);base64,/.test(imageBase64)) {
      return NextResponse.json({ error: 'Choose a valid JPG, PNG or WEBP tomato photo first.' }, { status: 400 });
    }
    const image = Buffer.from(imageBase64.slice(imageBase64.indexOf(',') + 1), 'base64');
    if (image.length > 10 * 1024 * 1024) return NextResponse.json({ error: 'Maximum photo size is 10 MB.' }, { status: 413 });

    let findings: TomatoFinding[];
    try {
      findings = await inspectTomatoes(image);
    } catch (error) {
      console.error('Tomato model failed:', error);
      return NextResponse.json({ error: 'Tomato model could not start. Install the backend requirements and check that both YOLO weights are in models/tomato.' }, { status: 503 });
    }
    if (!findings.length) return NextResponse.json({ error: 'No tomatoes were detected. Try a clearer photo with separated tomatoes.' }, { status: 422 });

    const settings = store.getSettings();
    const savedAt = Date.now();
    const tomatoes = findings.filter((finding) => Array.isArray(finding.box_2d) && finding.box_2d.length === 4)
      .map((finding, index) => {
        const [top, left, bottom, right] = finding.box_2d.map((value) => Math.max(0, Math.min(1000, Math.round(value))));
        const confidence = Math.max(0, Math.min(100, Math.round(finding.confidence)));
        const ripeness = finding.ripeness.toLowerCase().replace(/-/g, '_');
        const isRotten = ripeness === 'rotten';
        let decision: 'APPROVED' | 'REVIEW' | 'REJECTED' = 'REVIEW';
        if (isRotten && confidence >= settings.reviewScoreMin) decision = 'REJECTED';
        else if (!isRotten && confidence >= settings.approvalScoreMin) decision = 'APPROVED';
        const qualityScore = isRotten ? 100 - confidence : confidence;
        const inspection = store.createInspection({
          orderId: typeof orderId === 'string' && orderId.trim() ? orderId.trim() : undefined,
          productId: 'prod-003',
          productName: 'Tomato',
          batchNumber: `${typeof batchNumber === 'string' && batchNumber.trim() ? batchNumber.trim() : `TOMATO-${savedAt}`}-${index + 1}`,
          inspectorId: 'usr-inspector-01',
          inspectorName: 'YOLO26 Tomato Ripeness Model',
          imageUrl: imageBase64.length > 500000 ? 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80' : imageBase64,
          overallScore: qualityScore,
          freshnessScore: isRotten ? Math.max(0, 100 - confidence) : confidence,
          appearanceScore: confidence,
          ripenessScore: confidence,
          riskLevel: decision === 'APPROVED' ? 'LOW' : decision === 'REVIEW' ? 'MEDIUM' : 'HIGH',
          decision,
          defects: [],
          aiExplanation: `Tomato #${index + 1} detected and classified as ${ripeness.replace(/_/g, ' ')} (${confidence}% confidence).`,
          recommendation: decision === 'APPROVED' ? 'Accept this tomato for packing.' : decision === 'REVIEW' ? 'Hold for manual review.' : 'Reject and separate this tomato from accepted produce.',
          shelfLifeEstimateDays: decision === 'REJECTED' ? 1 : decision === 'REVIEW' ? 3 : 7,
          packagingAdvice: 'Store separately until this tomato is packed or reviewed.',
          isAiGenerated: true,
        });
        return { index: index + 1, box: { top, left, bottom, right }, inspection };
      });

    return NextResponse.json({ success: true, modelUsed: 'ParsaVictor YOLO26 Tomato Detector + Ripeness Classifier', tomatoes });
  } catch (error) {
    console.error('Tomato batch inspection failed:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not inspect this tomato photo.' }, { status: 500 });
  }
}
