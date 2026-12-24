import { create } from 'zustand';
import { CheckCircle2 } from 'lucide-react';

const useToasts = create<{ message: string; id: number }>(() => ({ message: '', id: 0 }));
let timer: ReturnType<typeof setTimeout> | undefined;

/** A short word at the foot of the screen when something worked. */
export function toast(message: string) {
  clearTimeout(timer);
  useToasts.setState(s => ({ message, id: s.id + 1 }));
  timer = setTimeout(() => useToasts.setState({ message: '' }), 4000);
}

export function Toasts() {
  const { message, id } = useToasts();
  return (
    <div role="status" className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6">
      {message && (
        <div key={id} className="flex animate-[toast-in_.2s_ease-out] items-center gap-2 rounded-[22px] bg-ink px-5 py-3 text-[15px] font-semibold text-page">
          <CheckCircle2 size={18} className="flex-none" aria-hidden />{message}
        </div>
      )}
    </div>
  );
}
