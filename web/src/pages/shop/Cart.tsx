import { Link } from "react-router-dom";
import { ButtonLink, EmptyState } from "../../components/ui";
import * as I from "../../components/Icons";
import { useCart } from "../../lib/cart";
import { rupees } from "../../lib/format";
import { ProductImage } from "../products/ProductList";

export default function Cart() {
  const cart = useCart();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Your cart</h1>
      {!cart.lines.length ? (
        <div className="mt-6"><EmptyState title="Your cart is empty"><Link to="/shop" className="font-medium text-forest-700 underline">Browse handmade products</Link></EmptyState></div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_18rem]">
          <ul className="divide-y divide-sand-200 rounded-2xl border border-sand-200 bg-white">
            {cart.lines.map((l) => (
              <li key={l.code} className="flex gap-4 p-4">
                <Link to={`/shop/${l.code}`}><ProductImage path={l.photo_path} className="h-20 w-20 rounded-xl" /></Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/shop/${l.code}`} className="font-medium hover:text-forest-700">{l.title}</Link>
                  <div className="text-xs text-charcoal-500">{l.maker_name}</div>
                  <div className="mt-2 flex items-center gap-3">
                    <label className="text-sm text-charcoal-500">Qty
                      <select value={l.quantity} onChange={(e) => cart.setQuantity(l.code, Number(e.target.value))}
                        className="ml-2 rounded-lg border border-sand-300 px-2 py-1 text-sm">
                        {Array.from({ length: Math.min(l.available, 20) }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
                      </select>
                    </label>
                    <button onClick={() => cart.remove(l.code)} className="text-sm text-charcoal-500 underline hover:text-red-600">Remove</button>
                  </div>
                </div>
                <div className="font-semibold tabular-nums">{rupees(l.price_inr * l.quantity)}</div>
              </li>
            ))}
          </ul>
          <aside className="h-fit space-y-4 rounded-2xl border border-sand-200 bg-white p-5">
            <div className="flex justify-between text-sm"><span>Items ({cart.count})</span><span className="tabular-nums">{rupees(cart.total)}</span></div>
            <div className="flex justify-between text-sm"><span>Delivery</span><span className="text-forest-700">Free</span></div>
            <div className="flex justify-between border-t border-sand-200 pt-3 text-lg font-semibold"><span>Total</span><span className="tabular-nums">{rupees(cart.total)}</span></div>
            <ButtonLink to="/checkout" className="w-full justify-center py-3">Proceed to checkout <I.IconArrowRight size={16} /></ButtonLink>
            <p className="text-xs text-charcoal-500">Stock is confirmed when you place the order.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
