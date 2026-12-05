import { Link, useParams } from "react-router-dom";
import { ButtonLink, ErrorState, LoadingState, StatusBadge } from "../../components/ui";
import * as I from "../../components/Icons";
import { useGet } from "../../lib/query";
import { dateTime, rupees } from "../../lib/format";
import { ProductImage } from "../products/ProductList";

export default function OrderConfirmation() {
  const { code = "" } = useParams();
  const order = useGet<any>(`/api/shop/orders/${code}`, 10000); // shows shipping updates live
  if (order.isLoading) return <LoadingState />;
  if (order.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorState error={order.error} /></div>;
  const o = order.data;
  const cancelled = o.status === "cancelled";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="text-center">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${cancelled ? "bg-sand-100 text-charcoal-500" : "bg-forest-100 text-forest-700"}`}>
          {cancelled ? <I.IconX size={30} /> : <I.IconCheck size={30} />}
        </div>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">{cancelled ? "Order cancelled" : "Thank you, your order is placed"}</h1>
        <p className="mt-2 text-charcoal-500">Order <span className="font-mono font-medium text-charcoal-800">{o.code}</span> · {dateTime(o.created_at)}</p>
        <div className="mt-3 flex justify-center gap-2"><StatusBadge status={o.status} />
          <StatusBadge status={o.payment_status === "paid" ? "paid" : o.payment_method === "cod" ? "cash_on_delivery" : "payment_pending"} /></div>
      </div>

      <ul className="mt-8 divide-y divide-sand-200 rounded-2xl border border-sand-200 bg-white">
        {o.items.map((i: any) => (
          <li key={i.code} className="flex items-center gap-4 p-4">
            <ProductImage path={i.photo_path} className="h-16 w-16 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{i.title}</div>
              <div className="text-xs text-charcoal-500">{i.maker_name} · Qty {i.quantity}</div>
              <div className="mt-1 text-xs">{i.shipped_at ? <span className="text-forest-700">Shipped {dateTime(i.shipped_at)}</span> : <span className="text-charcoal-400">Being prepared by the maker</span>}</div>
            </div>
            <div className="text-right">
              <div className="font-semibold tabular-nums">{rupees(i.unit_price_inr * i.quantity)}</div>
              <Link to={`/p/${i.code}`} className="text-xs text-forest-700 underline">Material passport</Link>
            </div>
          </li>
        ))}
        <li className="flex justify-between p-4 text-lg font-semibold"><span>Total</span><span className="tabular-nums">{rupees(o.total_inr)}</span></li>
      </ul>

      {!cancelled && (
        <div className="mt-6 rounded-2xl bg-sage-50 p-5 text-sm text-charcoal-700">
          <div className="font-semibold text-forest-800">What your purchase did</div>
          <p className="mt-1">These items were sewn from fabric offcuts collected from homes and tailoring shops, which earned money for every kilogram. The makers are paid for their work, and each item's QR passport shows its full journey.</p>
        </div>
      )}
      <div className="mt-6 text-center"><ButtonLink to="/shop" variant="secondary">Continue shopping</ButtonLink></div>
    </div>
  );
}
