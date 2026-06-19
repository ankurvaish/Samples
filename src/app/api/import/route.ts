import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getAdapter } from '@/lib/ingestion/registry';
import { runImport } from '@/lib/ingestion/importer';
import type { AdapterContext } from '@/lib/ingestion/types';
import * as XLSX from 'xlsx';
import crypto from 'crypto';

export const runtime = 'nodejs';

// Accepts multipart form-data (file upload) OR JSON (manual/api payload).
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const contentType = req.headers.get('content-type') || '';
  let adapterKey = 'generic_csv';
  let mode: 'snapshot' | 'merge' = 'snapshot';
  const ctx: AdapterContext = {};
  let filename = 'upload';
  let rawForFile: string | undefined;

  try {
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      adapterKey = (form.get('adapter') as string) || 'generic_csv';
      mode = (form.get('mode') as 'snapshot' | 'merge') || 'snapshot';
      const file = form.get('file') as File | null;
      if (!file) return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
      filename = file.name;
      const buf = Buffer.from(await file.arrayBuffer());
      if (/\.xlsx?$/i.test(file.name)) {
        const wb = XLSX.read(buf, { type: 'buffer' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        ctx.rawText = XLSX.utils.sheet_to_csv(sheet);
      } else {
        ctx.rawText = buf.toString('utf-8');
      }
      rawForFile = ctx.rawText;
    } else {
      const body = await req.json().catch(() => ({}));
      adapterKey = body.adapter || 'manual';
      mode = body.mode || 'snapshot';
      ctx.rawText = body.rawText;
      ctx.payload = body.payload;
      rawForFile = body.rawText;
    }

    const adapter = getAdapter(adapterKey);
    if (!adapter) return NextResponse.json({ error: `Unknown adapter: ${adapterKey}` }, { status: 400 });

    const parsed = await adapter.parse(ctx);
    if (parsed.errors.length && !parsed.holdings.length && !parsed.transactions.length && !parsed.liabilities.length) {
      return NextResponse.json({ error: 'Import failed validation', report: parsed }, { status: 422 });
    }

    const summary = await runImport(parsed, { userId: user.id, adapter: adapterKey, trigger: contentType.includes('multipart') ? 'CSV' : 'MANUAL', mode });

    // Keep a copy of the raw upload for audit/replay
    if (rawForFile) {
      const checksum = crypto.createHash('sha256').update(rawForFile).digest('hex');
      await prisma.importFile.create({
        data: {
          userId: user.id, jobId: summary.jobId, filename, mimeType: contentType.split(';')[0],
          sizeBytes: Buffer.byteLength(rawForFile), checksum, rawText: rawForFile.slice(0, 200000),
        },
      }).catch(() => {});
    }

    return NextResponse.json({ summary });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// GET: import history
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const jobs = await prisma.feedImportJob.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: 'desc' },
    take: 20,
    include: { files: { select: { filename: true } } },
  });
  return NextResponse.json({ jobs });
}
