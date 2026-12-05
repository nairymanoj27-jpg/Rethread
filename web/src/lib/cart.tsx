import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// The cart lives in the browser only. Prices and stock are re-checked by the
// server when the order is placed, so a stale cart can never oversell.
export interface CartLine { code: string; title: string; price_inr: number; photo_path: string | null; maker_name: string; quantity: number; available: number }

interface CartState {
  lines: CartLine[];
  count: number;
  total: number;
  add: (item: Omit<CartLine, "quantity">, quantity?: number) => void;
  setQuantity: (code: string, quantity: number) => void;
  remove: (code: string) => void;
  clear: () => void;
}

const KEY = "rethread.cart";
const MAX_PER_LINE = 20; // matches the API's per-line limit
const CartContext = createContext<CartState | null>(null);

function load(): CartLine[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* storage full or blocked: cart stays in memory */ }
  }, [lines]);

  const cap = (l: Pick<CartLine, "available">, q: number) => Math.max(1, Math.min(q, l.available, MAX_PER_LINE));
  const value: CartState = {
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    total: lines.reduce((n, l) => n + l.quantity * l.price_inr, 0),
    add: (item, quantity = 1) => setLines((ls) => {
      const existing = ls.find((l) => l.code === item.code);
      if (existing) return ls.map((l) => (l.code === item.code ? { ...l, ...item, quantity: cap(item, l.quantity + quantity) } : l));
      return [...ls, { ...item, quantity: cap(item, quantity) }];
    }),
    setQuantity: (code, quantity) => setLines((ls) => ls.map((l) => (l.code === code ? { ...l, quantity: cap(l, quantity) } : l))),
    remove: (code) => setLines((ls) => ls.filter((l) => l.code !== code)),
    clear: () => setLines([]),
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
