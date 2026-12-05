import { useRef, useState } from "react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { cx } from "./ui";
import { IconCopy, IconCheck, IconDownload, IconPrinter } from "./Icons";

interface Props {
  code: string;
  /** App path the QR opens. Defaults to the public material passport. */
  path?: string;
  title?: string;
  caption?: string;
  compact?: boolean;
  actions?: boolean;
}

/** QR code with download (PNG/SVG), print-label and copy-link actions.
 * The URL uses the address the app is opened on (localhost, LAN IP or ngrok). */
export function QrCard({ code, path, title, caption, compact, actions = !compact }: Props) {
  const target = path ?? `/p/${code}`;
  const url = `${window.location.origin}${target}`;
  const svgWrap = useRef<HTMLDivElement>(null);
  const canvasWrap = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const download = (kind: "png" | "svg") => {
    const a = document.createElement("a");
    if (kind === "png") {
      const canvas = canvasWrap.current?.querySelector("canvas");
      if (!canvas) return;
      a.href = canvas.toDataURL("image/png");
    } else {
      const svg = svgWrap.current?.querySelector("svg");
      if (!svg) return;
      const xml = new XMLSerializer().serializeToString(svg);
      a.href = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    }
    a.download = `${code}-qr.${kind}`;
    a.click();
  };

  const printLabel = () => {
    const svg = svgWrap.current?.querySelector("svg")?.outerHTML ?? "";
    const w = window.open("", "_blank", "width=420,height=560");
    if (!w) return;
    w.document.write(`<!doctype html><title>${code}</title><style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;padding:24px}
      .l{border:1.5px dashed #226845;border-radius:16px;padding:20px 24px;text-align:center;width:280px}.b{color:#226845;font-weight:700;letter-spacing:.04em}
      .c{font:600 16px ui-monospace,monospace;letter-spacing:.12em;margin-top:10px}.s{font-size:11px;color:#545952;margin-top:6px}svg{width:220px;height:220px}</style>
      <div class="l"><div class="b">RETHREAD${title ? " · " + title.replace(/</g, "") : ""}</div>${svg}<div class="c">${code}</div>
      <div class="s">${caption ?? "Scan to see this product's material passport"}</div></div><script>onload=()=>{print()}</script>`);
    w.document.close();
  };

  const copy = async () => {
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const btn = "inline-flex items-center gap-1 rounded-lg border border-sand-200 bg-white px-2 py-1 text-[11px] font-medium text-charcoal-600 transition hover:border-forest-300 hover:text-forest-700";
  return (
    <div className={cx("flex flex-col items-center gap-2 rounded-2xl border border-sand-200 bg-white p-4 text-center shadow-card", compact && "p-3")}>
      {title && <div className="text-xs font-semibold uppercase tracking-wider text-forest-700">{title}</div>}
      <div ref={svgWrap} className="rounded-xl bg-white p-1.5 ring-1 ring-sand-100">
        <QRCodeSVG value={url} size={compact ? 112 : 168} level="M" marginSize={1} fgColor="#17432f" />
      </div>
      <div ref={canvasWrap} className="hidden"><QRCodeCanvas value={url} size={720} level="M" marginSize={2} fgColor="#17432f" /></div>
      <div className="font-mono text-sm font-semibold tracking-[0.12em] text-charcoal-900">{code}</div>
      {caption && !compact && <div className="max-w-[14rem] text-xs text-charcoal-400">{caption}</div>}
      <Link to={target} className="text-xs font-medium text-forest-700 underline underline-offset-2">{path ? "Open link" : "Open material passport"}</Link>
      {actions && (
        <div className="mt-1 flex flex-wrap justify-center gap-1.5">
          <button type="button" className={btn} onClick={() => download("png")}><IconDownload size={13} />PNG</button>
          <button type="button" className={btn} onClick={() => download("svg")}><IconDownload size={13} />SVG</button>
          <button type="button" className={btn} onClick={printLabel}><IconPrinter size={13} />Print label</button>
          <button type="button" className={btn} onClick={copy}>{copied ? <IconCheck size={13} /> : <IconCopy size={13} />}{copied ? "Copied" : "Copy link"}</button>
        </div>
      )}
    </div>
  );
}
