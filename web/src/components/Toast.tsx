import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { IconAlert, IconCheck, IconInfo, IconX } from "./Icons";

type Kind = "success" | "error" | "info";
interface ToastItem { id: number; kind: Kind; message: string }

const ToastContext = createContext<(kind: Kind, message: string) => void>(() => {});

const STYLE: Record<Kind, { box: string; icon: ReactNode }> = {
  success: { box: "border-forest-200", icon: <span className="rounded-full bg-forest-600 p-1 text-white"><IconCheck size={14} /></span> },
  error: { box: "border-red-200", icon: <span className="rounded-full bg-red-600 p-1 text-white"><IconAlert size={14} /></span> },
  info: { box: "border-sand-300", icon: <span className="rounded-full bg-sage-500 p-1 text-white"><IconInfo size={14} /></span> },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const push = useCallback((kind: Kind, message: string) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-3), { id, kind, message }]);
    setTimeout(() => dismiss(id), kind === "error" ? 7000 : 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[2000] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex animate-slide-in items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm text-charcoal-800 shadow-lift ${STYLE[t.kind].box}`}>
            <span className="mt-0.5">{STYLE[t.kind].icon}</span>
            <span className="flex-1">{t.message}</span>
            <button onClick={() => dismiss(t.id)} className="text-charcoal-400 hover:text-charcoal-700" aria-label="Dismiss"><IconX size={14} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
