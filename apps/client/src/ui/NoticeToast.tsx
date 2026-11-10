import { useEffect, useState } from 'react';

const TOAST_MS = 5000;

/** A short notice that hides itself; a new `id` shows it again. */
export function NoticeToast({ notice, className = '' }: { notice: { text: string; id: number } | null; className?: string }) {
  const [hiddenId, setHiddenId] = useState<number | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setHiddenId(notice.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice || hiddenId === notice.id) return null;
  return (
    <div className={`toast ${className}`} role="status">
      {notice.text}
    </div>
  );
}
