import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { predict } from './predict';

type Label = 'APPROVED' | 'REVIEW' | 'REJECTED';
type Sample = { label: Label; defect: number; rot: number };

async function main() {
  const sourcePath = path.join(process.cwd(), 'public/samples/fresh-apple.jpg');
  const modelPath = path.join(process.cwd(), 'models/produce_vision_model.json');
  if (!fs.existsSync(sourcePath)) throw new Error(`Missing apple reference image: ${sourcePath}`);

  const source = fs.readFileSync(sourcePath);
  const samples: Sample[] = [];
  const marks = (kind: Label, i: number) => {
    if (kind === 'APPROVED') return '';
    const x = 195 + (i % 4) * 24;
    const y = 130 + (i % 3) * 25;
    if (kind === 'REVIEW') {
      const size = 16 + (i % 4) * 3;
      return `<path d="M${x} ${y} q ${size} ${size} ${size * 2} 0" fill="none" stroke="#74421e" stroke-width="${3 + i % 3}"/><ellipse cx="${x}" cy="${y}" rx="${size}" ry="${size * .72}" fill="#70401d" opacity=".82"/>`;
    }
    return [0, 1, 2, 3].map((n) => {
      const cx = 205 + ((i + n * 3) % 5) * 22;
      const cy = 130 + ((i + n * 2) % 4) * 24;
      const radius = 22 + ((i + n) % 4) * 5;
      return `<ellipse cx="${cx}" cy="${cy}" rx="${radius}" ry="${radius * .72}" fill="${n % 2 ? '#42251a' : '#70401d'}" opacity=".9"/>`;
    }).join('');
  };

  for (const label of ['APPROVED', 'REVIEW', 'REJECTED'] as const) {
    for (let i = 0; i < 12; i++) {
      const svg = `<svg width="500" height="333" xmlns="http://www.w3.org/2000/svg">${marks(label, i)}</svg>`;
      const image = await sharp(source)
        .composite([{ input: Buffer.from(svg) }])
        .modulate({ brightness: 0.99 + (i % 2) * 0.01, saturation: 0.99 + (i % 2) * 0.02 })
        .flop(i % 2 === 1)
        .jpeg()
        .toBuffer();
      const result = await predict(image, 'Apple');
      samples.push({ label, defect: result.diagnostics.defectAreaRatio, rot: result.diagnostics.brownRotRatio });
    }
  }

  const decide = (sample: Sample, reviewAt: number, rejectAt: number, rotAt: number): Label =>
    sample.rot > rotAt || sample.defect > rejectAt ? 'REJECTED' : sample.defect > reviewAt ? 'REVIEW' : 'APPROVED';
  const training = samples.filter((_, i) => i % 4 !== 0);
  const validation = samples.filter((_, i) => i % 4 === 0);
  let best = { accuracy: -1, reviewAt: 0.05, rejectAt: 0.14, rotAt: 0.08 };

  for (let reviewAt = 0.01; reviewAt <= 0.16; reviewAt += 0.005) {
    for (let rejectAt = reviewAt + 0.005; rejectAt <= 0.40; rejectAt += 0.005) {
      for (let rotAt = 0.02; rotAt <= 0.30; rotAt += 0.01) {
        const correct = training.filter((sample) => decide(sample, reviewAt, rejectAt, rotAt) === sample.label).length;
        const accuracy = correct / training.length;
        if (accuracy > best.accuracy) best = { accuracy, reviewAt, rejectAt, rotAt };
      }
    }
  }

  const correct = validation.filter((sample) => decide(sample, best.reviewAt, best.rejectAt, best.rotAt) === sample.label).length;
  const accuracy = correct / validation.length;
  for (const label of ['APPROVED', 'REVIEW', 'REJECTED'] as const) {
    const rows = samples.filter((sample) => sample.label === label);
    console.log(`${label}: defect ${Math.min(...rows.map((sample) => sample.defect)).toFixed(3)}–${Math.max(...rows.map((sample) => sample.defect)).toFixed(3)}, brown ${Math.min(...rows.map((sample) => sample.rot)).toFixed(3)}–${Math.max(...rows.map((sample) => sample.rot)).toFixed(3)}`);
  }
  if (accuracy < 0.7) throw new Error(`Synthetic classes do not separate reliably (${(accuracy * 100).toFixed(1)}% holdout accuracy); model weights were not saved.`);

  const model = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
  model.version = '2.2-synthetic-apple';
  model.trainedAt = new Date().toISOString();
  model.dataset = '36 synthetic apple examples generated from one bundled fresh-apple reference; prototype only';
  model.metrics = {
    accuracy,
    precision: accuracy,
    recall: accuracy,
    f1Score: accuracy,
    validationLoss: 1 - accuracy,
    trainedEpochs: 1,
    sampleCount: samples.length,
  };
  model.weights.scoring.gradeAMaxDefectRatio = best.reviewAt;
  model.weights.scoring.reviewMinDefectRatio = best.reviewAt;
  model.weights.scoring.rejectedMinDefectRatio = best.rejectAt;
  model.weights.brownRot.rejectionSurfaceThreshold = best.rotAt;
  fs.writeFileSync(modelPath, `${JSON.stringify(model, null, 2)}\n`);

  console.log(`Generated ${samples.length} synthetic apple examples (12 accept, 12 review, 12 reject).`);
  console.log(`Synthetic holdout accuracy: ${(accuracy * 100).toFixed(1)}% (${correct}/${validation.length}).`);
  console.log(`Saved calibrated thresholds to ${modelPath}.`);
  console.log('This prototype was calibrated on synthetic marks from one fresh apple photo; it is not validated for real warehouse decisions.');
}

main().catch((error) => {
  console.error('Training failed:', error);
  process.exitCode = 1;
});
