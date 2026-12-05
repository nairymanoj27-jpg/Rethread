import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";

/** QR for a product's public material passport.
 * The URL uses the address the app is currently opened on, so for phone
 * scanning open the app via the laptop's LAN IP (see docs/DEMO_SCRIPT.md). */
export function QrCard({ code, compact }: { code: string; compact?: boolean }) {
  const url = `${window.location.origin}/p/${code}`;
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-center">
      <QRCodeSVG value={url} size={compact ? 120 : 176} level="M" marginSize={1} />
      <div className="font-mono text-sm font-semibold tracking-wider">{code}</div>
      <Link to={`/p/${code}`} className="text-xs font-medium text-forest-700 underline">Open material passport</Link>
      {!compact && <div className="max-w-[14rem] break-all text-[11px] text-slate-400">{url}</div>}
    </div>
  );
}
