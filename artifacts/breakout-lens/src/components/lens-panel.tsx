import { useEffect, useRef, useState } from "react";
import { ScanSearch, Loader2, Send, X, Coins, RefreshCw, PenLine, CircleDot } from "lucide-react";
import { useScanWorkshop, useSendIntervention } from "@workspace/api-client-react";
import type { LensFinding, Workshop } from "@workspace/api-client-react";
import { Switch } from "@/components/ui/switch";
import { SourceBadge, btnAccent, btnGhost, btnPrimary, field } from "@/components/shell";
import { EvidenceList } from "@/components/evidence";
import { apiErrorMessage } from "@/components/demo-panel";
import { CATEGORY, lensFreshness, roomColor, roomIndex, roomName, timeAgo, totalSubs } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

type Draft = { findingId?: string; title: string; question: string; roomIds: string[] };

export function LensPanel({ workshop: w, onUpdate, locked }: { workshop: Workshop; onUpdate: (w: Workshop) => void; locked?: boolean }) {
  const { toast } = useToast();
  const scan = useScanWorkshop();
  const send = useSendIntervention();
  const [live, setLive] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [scanErr, setScanErr] = useState<string | null>(null);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const inflight = useRef(false);
  const total = totalSubs(w);
  const ls = w.lensScan;
  const fr = lensFreshness(w);

  const runScan = (auto: boolean) => {
    if (inflight.current) return;
    inflight.current = true;
    setScanErr(null);
    scan.mutate({ code: w.code }, {
      onSuccess: (nw) => { onUpdate(nw); if (!auto) toast({ title: "Lens scan complete", description: `${nw.lensScan?.findings.length ?? 0} findings. Nothing was sent to rooms.` }); },
      onError: (e) => { const m = apiErrorMessage(e, "The Lens could not scan the rooms."); setScanErr(m); if (!auto) toast({ title: "Scan failed", description: m, variant: "destructive" }); },
      onSettled: () => { inflight.current = false; },
    });
  };
  const runRef = useRef(runScan);
  runRef.current = runScan;

  useEffect(() => {
    if (!live || total === 0) return;
    if (ls && lensFreshness(w).state === "fresh") return;
    const t = setTimeout(() => runRef.current(true), 30000);
    return () => clearTimeout(t);
  }, [live, total, w.currentStage, ls?.submissionCount, ls?.stage, fr.state]); // eslint-disable-line

  const pick = (f: LensFinding) => {
    setSendErr(null);
    setDraft({ findingId: f.id, title: f.title, question: f.question, roomIds: f.roomIds.length ? [...f.roomIds] : w.rooms.map((r) => r.id) });
  };
  const doSend = () => {
    if (!draft) return;
    setSendErr(null);
    send.mutate({ code: w.code, data: { question: draft.question.trim(), roomIds: draft.roomIds, findingId: draft.findingId } }, {
      onSuccess: (nw) => { onUpdate(nw); setDraft(null); toast({ title: "Targeted question sent", description: `Delivered only to ${draft.roomIds.map((r) => roomName(w, r)).join(", ")}.` }); },
      onError: (e) => setSendErr(apiErrorMessage(e, "The question was not sent.")),
    });
  };
  const sentFindings = new Set((w.interventions ?? []).map((i) => i.findingId).filter(Boolean));

  return (
    <section className="rise rounded-3xl border bg-card overflow-hidden" data-testid="panel-lens">
      <div className="p-5 sm:p-6 border-b bg-[linear-gradient(120deg,hsl(222_52%_20%/.04),hsl(12_82%_56%/.06))]">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-mono uppercase tracking-widest text-accent flex items-center gap-2"><ScanSearch className="h-3.5 w-3.5" />Lens · cross-room findings</div>
            <h2 className="font-display text-2xl font-bold mt-1">What no single room can see</h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">The Lens reads every room against the brief, context and success criteria. Scanning never messages participants — you choose the rooms, edit the question, then send.</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <button data-testid="button-scan-rooms" disabled={total === 0 || scan.isPending || locked} onClick={() => runScan(false)} className={btnAccent}>
              {scan.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}{scan.isPending ? "Reading rooms…" : ls ? "Rescan rooms" : "Scan rooms"}
            </button>
            <label className="flex items-center gap-2 text-xs" data-testid="toggle-live-lens">
              <Switch checked={live} onCheckedChange={setLive} data-testid="switch-live-lens" />Live Lens
            </label>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {ls ? (
            <span data-testid="status-lens-freshness" className={`inline-flex items-center gap-1.5 font-medium ${fr.state === "fresh" ? "text-[hsl(174_52%_30%)]" : "text-[hsl(38_92%_38%)]"}`}>
              <CircleDot className="h-3.5 w-3.5" />
              {fr.state === "fresh" ? "Up to date with every room" : `Stale since scan: ${[fr.newSubs > 0 ? `${fr.newSubs} new contribution${fr.newSubs === 1 ? "" : "s"}` : "", fr.stageChanged ? "stage changed" : "", fr.ivChanged ? "a question was sent or reviewed" : ""].filter(Boolean).join(", ") || "room activity changed"}`}
            </span>
          ) : <span>Not scanned yet</span>}
          {ls && <span className="inline-flex items-center gap-2"><SourceBadge source={ls.source} />{ls.submissionCount} submissions · stage {ls.stage + 1} · {timeAgo(ls.generatedAt)}</span>}
          <span className="inline-flex items-center gap-1"><Coins className="h-3.5 w-3.5" />{live ? "Live Lens on: rescans about 30s after submissions or stage change. Each changed scan is one AI call and uses credits; unchanged rooms reuse the cached scan." : "Each scan of changed rooms is one AI call and uses credits."}</span>
        </div>
        {scanErr && <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="error-scan">{scanErr}</p>}
      </div>

      <div className="p-5 sm:p-6">
        {scan.isPending && !ls && <div className="grid md:grid-cols-2 gap-3">{[0, 1].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-muted" />)}</div>}
        {!ls && !scan.isPending && (
          <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="state-lens-empty">
            {total === 0 ? "Rooms are empty. Once teams contribute, scan to find gaps, unsupported claims and tensions across rooms." : `${total} contributions ready. Scan to see what the rooms are missing together.`}
          </div>
        )}
        {ls && ls.findings.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="state-lens-nofindings">No findings in this scan. The rooms look well covered for now.</p>}
        {ls && ls.findings.length > 0 && (
          <div className={`grid md:grid-cols-2 gap-3 transition-opacity ${fr.state === "stale" ? "opacity-80" : ""}`}>
            {ls.findings.map((f, i) => {
              const c = CATEGORY[f.category] ?? CATEGORY["not-discussed"];
              const active = draft?.findingId === f.id;
              return (
                <article key={f.id} data-testid={`card-finding-${f.id}`} style={{ animationDelay: `${i * 50}ms`, borderTopColor: `hsl(${c.color})` }}
                  className={`rise rounded-2xl border border-t-4 bg-background/60 p-4 flex flex-col ${active ? "ring-2 ring-accent/50" : ""}`}>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-mono uppercase tracking-wide" style={{ background: `hsl(${c.color} / .12)`, color: `hsl(${c.color})` }} title={c.hint} data-testid={`badge-category-${f.id}`}>{c.label}</span>
                    {sentFindings.has(f.id) && <span className="text-[10px] font-mono uppercase text-muted-foreground">Question sent</span>}
                  </div>
                  <h3 className="mt-2 font-semibold leading-snug">{f.title}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{f.observation}</p>
                  <p className="text-sm mt-2"><span className="text-[10px] font-mono uppercase text-muted-foreground mr-1">Why it matters</span>{f.whyItMatters}</p>
                  <p className="text-[11px] text-muted-foreground mt-1 italic">{c.hint}</p>
                  {f.evidence.length > 0 && <p className="text-[10px] text-muted-foreground mt-1">Quotes are extracted verbatim from submissions by the server, not written by the AI.</p>}
                  <div className="mt-2 flex flex-wrap gap-1">{f.roomIds.map((r) => <span key={r} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"><span className="h-1.5 w-1.5 rounded-full" style={{ background: roomColor(roomIndex(w, r)) }} />{roomName(w, r)}</span>)}</div>
                  <EvidenceList w={w} refs={f.evidence} />
                  {f.evidence.length === 0 && f.category === "not-discussed" && <p className="mt-3 text-[11px] text-muted-foreground">No quotes: this is about what is absent from the rooms.</p>}
                  <div className="mt-auto pt-3">
                    <button data-testid={`button-draft-question-${f.id}`} onClick={() => pick(f)} disabled={locked || fr.state === "stale"} className={`${btnGhost} w-full py-2`}><PenLine className="h-4 w-4" />Review & target question</button>
                    {fr.state === "stale" && <p className="mt-1 text-center text-[11px] text-muted-foreground">Rescan before sending, so the question reflects the rooms now.</p>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <button type="button" data-testid="button-custom-question" onClick={() => { setSendErr(null); setDraft({ title: "Custom question", question: "", roomIds: [] }); }} className="mt-3 text-xs text-accent font-medium hover:underline">Or write your own targeted question</button>

        {draft && (
          <form className="mt-5 rise rounded-2xl border-2 border-accent/40 bg-accent/5 p-4" data-testid="form-intervention" onSubmit={(e) => { e.preventDefault(); doSend(); }}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-mono uppercase tracking-widest text-accent">Targeted question · draft, not sent</div>
                <div className="font-semibold">{draft.title}</div>
              </div>
              <button type="button" onClick={() => setDraft(null)} className="press p-1 rounded-lg hover:bg-secondary" data-testid="button-cancel-draft" aria-label="Cancel"><X className="h-4 w-4" /></button>
            </div>
            <textarea data-testid="input-intervention-question" rows={3} maxLength={2000} value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} className={`${field} mt-3 resize-y`} placeholder="What do you want these rooms to answer?" />
            <div className="mt-3 text-xs font-medium text-muted-foreground">Send only to</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {w.rooms.map((r, i) => {
                const on = draft.roomIds.includes(r.id);
                return (
                  <button type="button" key={r.id} data-testid={`toggle-target-room-${r.id}`} onClick={() => setDraft({ ...draft, roomIds: on ? draft.roomIds.filter((x) => x !== r.id) : [...draft.roomIds, r.id] })}
                    className={`press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors ${on ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`}>
                    <span className="h-2 w-2 rounded-full" style={{ background: roomColor(i) }} />{r.name}
                  </button>
                );
              })}
            </div>
            {sendErr && (
              <div role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive flex flex-wrap items-center gap-2" data-testid="error-send-intervention">
                <span className="flex-1">{sendErr}</span>
                {draft.findingId && <button type="button" className={`${btnGhost} py-1.5 text-foreground`} onClick={() => { setDraft(null); runScan(false); }} data-testid="button-refresh-scan"><RefreshCw className="h-3.5 w-3.5" />Refresh scan</button>}
              </div>
            )}
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-muted-foreground flex-1">{draft.findingId ? "Evidence from the finding stays attached." : "No finding attached."} Other rooms will not see it.</span>
              <button data-testid="button-send-intervention" disabled={draft.question.trim().length < 5 || draft.roomIds.length === 0 || send.isPending || locked} className={btnPrimary}>
                {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send to {draft.roomIds.length} room{draft.roomIds.length === 1 ? "" : "s"}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
