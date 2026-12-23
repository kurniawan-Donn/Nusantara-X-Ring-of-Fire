import { useToastVisible } from './useToastVisible';

const TOAST_MS = 5000;

/** A short notice that hides itself; a new `id` shows it again. */
export function NoticeToast({ notice, className = '' }: { notice: { text: string; id: number } | null; className?: string }) {
  const visible = useToastVisible(notice?.id ?? null, TOAST_MS);
  if (!notice || !visible) return null;
  return (
    <div className={`toast ${className}`} role="status">
      {notice.text}
    </div>
  );
}
