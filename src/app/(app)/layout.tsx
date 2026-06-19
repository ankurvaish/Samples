import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import BottomNav from '@/components/BottomNav';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return (
    <div className="app-frame">
      {children}
      <BottomNav />
    </div>
  );
}
