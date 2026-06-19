import { NextResponse } from 'next/server';
import { getCurrentUser } from './auth';

export async function withUser<T>(
  handler: (userId: string) => Promise<T>
): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const data = await handler(user.id);
    return NextResponse.json(data);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
