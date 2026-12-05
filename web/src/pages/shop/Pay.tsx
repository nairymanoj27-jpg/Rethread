import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Button, cx, ErrorState, LoadingState, Notice } from "../../components/ui";
import * as I from "../../components/Icons";
import { api } from "../../lib/api";
import { useGet } from "../../lib/query";
import { rupees } from "../../lib/format";

// Simulated UPI step. Deliberately no real UPI ID or payment QR: scanning one in a
// demo could send real money to a stranger. A real build would hand off to a
// payment gateway and mark the order paid from the gateway's webhook.
const APPS = ["Any UPI app", "BHIM", "Google Pay", "PhonePe", "Paytm"];

export default function Pay() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const order = useGet<any>(`/api/shop/orders/${code}`);
  const [app, setApp] = useState(APPS[0]);
  const [busy, setBusy] = useState<"pay" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (order.isLoading) return <LoadingState />;
  if (order.error) return <div className="mx-auto max-w-lg px-4 py-10"><ErrorState error={order.error} /></div>;
  const o = order.data;
  if (o.status !== "awaiting_payment") return <Navigate to={`/order/${o.code}`} replace />;

  const act = async (kind: "pay" | "cancel") => {
    setBusy(kind);
    setError(null);
    try {
      await api.post(`/api/shop/orders/${o.code}/${kind}`);
      navigate(kind === "pay" ? `/order/${o.code}` : "/cart", { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="overflow-hidden rounded-3xl border border-sand-200 bg-white shadow-lift">
        <div className="bg-forest-900 px-6 py-5 text-white">
          <div className="text-xs uppercase tracking-[0.16em] text-sage-300">Rethread secure checkout · demo</div>
          <div className="mt-1 flex items-end justify-between">
            <div className="text-sm text-forest-100/80">Order <span className="font-mono">{o.code}</span></div>
            <div className="text-3xl font-semibold tabular-nums">{rupees(o.total_inr)}</div>
          </div>
        </div>
        <div className="space-y-5 p-6">
          <div>
            <div className="text-sm font-medium">Pay with</div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {APPS.map((a) => (
                <button key={a} onClick={() => setApp(a)} aria-pressed={app === a}
                  className={cx("rounded-xl border px-3 py-2.5 text-sm font-medium", app === a ? "border-forest-600 bg-forest-50 text-forest-800" : "border-sand-200 hover:border-forest-300")}>{a}</button>
              ))}
            </div>
          </div>
          <Notice>Simulated payment: pressing the button marks this order as paid. No money moves and no UPI app is opened.</Notice>
          {error && <Notice tone="warn">{error}</Notice>}
          <Button className="w-full py-3 text-base" loading={busy === "pay"} disabled={!!busy} onClick={() => act("pay")}>
            <I.IconShield size={18} /> Pay {rupees(o.total_inr)} via {app}
          </Button>
          <button onClick={() => act("cancel")} disabled={!!busy} className="w-full text-sm text-charcoal-500 underline hover:text-red-600">
            Cancel order and release the items
          </button>
        </div>
      </div>
    </div>
  );
}
