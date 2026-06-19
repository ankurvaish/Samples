import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { askCopilot } from '@/lib/copilot';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { question } = await req.json().catch(() => ({ question: '' }));
  if (!question || typeof question !== 'string') {
    return NextResponse.json({ error: 'question is required' }, { status: 400 });
  }
  const answer = await askCopilot(user.id, question.slice(0, 500));
  return NextResponse.json(answer);
}
