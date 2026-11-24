import { useMemo, useRef, useState } from "react";
import { Download, Braces } from "lucide-react";
import type { BrainstormFlowchart, Workshop } from "@workspace/api-client-react";
import { EvidenceList } from "@/components/evidence";
import { btnGhost } from "@/components/shell";
import { layoutFlowchart, serializeSvg, downloadText, FLOW_NODE_W, FLOW_NODE_H } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

const INK = "#1f2a44", ACCENT = "#e5603c", PAPER = "#fbf8f3", LINE = "#a9a29a", CARD = "#fffdf9";

export function Flowchart({ w, f, filename }: { w: Workshop; f: BrainstormFlowchart; filename: string }) {
  const { toast } = useToast();
  const svgRef = useRef<SVGSVGElement>(null);
  const L = useMemo(() => layoutFlowchart(f), [f]);
  const [sel, setSel] = useState<string | null>(null);
  const node = f.nodes.find((n) => n.id === sel);

  const exportSvg = () => {
    if (!svgRef.current) return;
    try { downloadText(`${filename}.svg`, serializeSvg(svgRef.current), "image/svg+xml"); toast({ title: "SVG downloaded" }); } catch { toast({ title: "Export failed", variant: "destructive" }); }
  };
  const exportJson = () => downloadText(`${filename}.json`, JSON.stringify(f, null, 2), "application/json");

  if (!f.nodes.length) return <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">The flowchart has no ideas to show.</p>;

  return (
    <div data-testid="flowchart">
      <div className="no-print flex flex-wrap gap-2 mb-3">
        <button onClick={exportSvg} className={`${btnGhost} py-2`} data-testid="button-download-svg"><Download className="h-4 w-4" />SVG</button>
        <button onClick={exportJson} className={`${btnGhost} py-2`} data-testid="button-download-json"><Braces className="h-4 w-4" />JSON</button>
        <span className="self-center text-xs text-muted-foreground">Tap an idea for detail and sources. Scroll sideways on small screens.</span>
      </div>
      <div className="overflow-x-auto rounded-3xl border" style={{ background: PAPER }}>
        <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" width={L.w} height={L.h} viewBox={`0 0 ${L.w} ${L.h}`} role="img" aria-label="Brainstorming flowchart" style={{ display: "block", minWidth: L.w }} fontFamily="Helvetica, Arial, sans-serif">
          <rect x={0} y={0} width={L.w} height={L.h} fill={PAPER} />
          <defs>
            <marker id="bl-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill={LINE} /></marker>
          </defs>
          {L.edges.map((e, i) => (
            <g key={i}>
              <path d={e.d} fill="none" stroke={LINE} strokeWidth={1.6} markerEnd="url(#bl-arrow)" />
              {e.label && <g><rect x={e.lx - Math.min(e.label.length, 22) * 3.3 - 6} y={e.ly - 9} width={Math.min(e.label.length, 22) * 6.6 + 12} height={18} rx={9} fill={PAPER} stroke={LINE} strokeWidth={0.8} /><text x={e.lx} y={e.ly + 4} textAnchor="middle" fontSize={10.5} fill={INK}>{e.label.length > 22 ? e.label.slice(0, 20) + "..." : e.label}</text></g>}
            </g>
          ))}
          {L.nodes.map((n) => {
            const on = sel === n.id; const root = n.level === 0;
            return (
              <g key={n.id} onClick={() => setSel(on ? null : n.id)} style={{ cursor: "pointer" }} data-testid={`flow-node-${n.id}`}>
                <rect x={n.x} y={n.y} width={FLOW_NODE_W} height={FLOW_NODE_H} rx={16} fill={root ? INK : CARD} stroke={on ? ACCENT : root ? INK : LINE} strokeWidth={on ? 2.5 : 1.2} />
                {n.lines.map((ln, li) => <text key={li} x={n.x + FLOW_NODE_W / 2} y={n.y + FLOW_NODE_H / 2 + (li - (n.lines.length - 1) / 2) * 17 + 5} textAnchor="middle" fontSize={13.5} fontWeight={600} fill={root ? PAPER : INK}>{ln}</text>)}
              </g>
            );
          })}
        </svg>
      </div>
      {node && (
        <div className="rise mt-3 rounded-2xl border bg-card p-4" data-testid="panel-flow-node">
          <h4 className="font-semibold">{node.label}</h4>
          <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{node.detail}</p>
          <EvidenceList w={w} refs={node.evidence} />
        </div>
      )}
      <details className="mt-3 rounded-2xl border bg-card px-4 py-3 text-sm" data-testid="details-flow-text">
        <summary className="cursor-pointer font-medium">All ideas as text ({f.nodes.length})</summary>
        <ol className="mt-3 space-y-3">{f.nodes.map((n) => (
          <li key={n.id} className="border-l-2 pl-3"><p className="font-medium">{n.label}</p><p className="text-muted-foreground">{n.detail}</p>
            {f.edges.filter((e) => e.from === n.id).map((e, i) => <p key={i} className="text-xs text-accent">leads to {f.nodes.find((x) => x.id === e.to)?.label ?? e.to}{e.label ? ` (${e.label})` : ""}</p>)}
            <EvidenceList w={w} refs={n.evidence} /></li>
        ))}</ol>
      </details>
    </div>
  );
}
