import { useState } from "react";
import { Link } from "wouter";
import { Loader2, CheckCircle2, AlertTriangle, RotateCcw, MessagesSquare, ClipboardCheck } from "lucide-react";
import { useReviewIntervention } from "@workspace/api-client-react";
import type { Intervention, InterventionReviewStatus, Workshop } from "@workspace/api-client-react";
import { btn, btnGhost, field } from "@/components/shell";
import { EvidenceList, SimBadge } from "@/components/evidence";
import { apiErrorMessage } from "@/components/demo-panel";
import { isSimulated, responsesFor, roomColor, roomIndex, roomName, subPath, timeAgo } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

export const STATUS_META: Record<InterventionReviewStatus, { label: string; color: string }> = {
  open: { label: "Open", color: "222 20% 46%" },
  addressed: { label: "Facilitator assessed: addressed", color: "174 52% 30%" },
  "needs-work": { label: "Facilitator assessed: needs work", color: "12 82% 48%" },
};

function Card({ w, iv, onUpdate, locked }: { w: Workshop; iv: Intervention; onUpdate: (w: Workshop) => void; locked?: boolean }) {
  const { toast } = useToast();
  const review = useReviewIntervention();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const rs = responsesFor(w, iv.id);
  const meta = STATUS_META[iv.status];
  const submit = (status: InterventionReviewStatus) => {
    setErr(null);
    review.mutate({ code: w.code, interventionId: iv.id, data: { status, note: note.trim() } }, {
      onSuccess: (nw) => { onUpdate(nw); setNote(""); setOpen(false); toast({ title: status === "open" ? "Reopened" : STATUS_META[status].label }); },
      onError: (e) => setErr(apiErrorMessage(e, "The review was not saved.")),
    });
  };
  return (
    <article className="rounded-2xl border bg-card p-4" data-testid={`card-intervention-${iv.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full px-2 py-0.5 text-[10px] font-mono uppercase tracking-wide" style={{ background: `hsl(${meta.color} / .12)`, color: `hsl(${meta.color})` }} data-testid={`status-intervention-${iv.id}`}>{meta.label}</span>
        <span className="text-xs text-muted-foreground">stage {iv.stage + 1} · {timeAgo(iv.createdAt)}</span>
        <span className="ml-auto inline-flex items-center gap-1 text-xs font-mono" data-testid={`count-responses-${iv.id}`}><MessagesSquare className="h-3.5 w-3.5" />{rs.length} repl{rs.length === 1 ? "y" : "ies"}</span>
      </div>
      <p className="mt-2 font-medium leading-snug">{iv.question}</p>
      {iv.rationale && <p className="text-xs text-muted-foreground mt-1">{iv.rationale}</p>}
      <div className="mt-2 flex flex-wrap gap-1">{iv.roomIds.map((r) => {
        const n = rs.filter((x) => x.room.id === r).length;
        return <span key={r} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"><span className="h-1.5 w-1.5 rounded-full" style={{ background: roomColor(roomIndex(w, r)) }} />{roomName(w, r)} · {n}</span>;
      })}</div>
      <EvidenceList w={w} refs={iv.evidence} label="Finding evidence" />
      {iv.reviewNote && <div className="mt-3 rounded-xl bg-secondary/60 p-3 text-sm" data-testid={`text-review-note-${iv.id}`}><span className="block text-[10px] font-mono uppercase text-muted-foreground mb-0.5">Facilitator note {iv.reviewedAt ? `· ${timeAgo(iv.reviewedAt)}` : ""}</span>{iv.reviewNote}</div>}

      {!open ? (
        <button data-testid={`button-review-${iv.id}`} disabled={locked} onClick={() => setOpen(true)} className={`${btnGhost} mt-3 w-full py-2`}><ClipboardCheck className="h-4 w-4" />{iv.status === "open" ? "Review replies" : "Update assessment"}</button>
      ) : (
        <div className="mt-3 rise rounded-xl border p-3 bg-background/60">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Linked replies</div>
          {rs.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">No room has replied to this question yet. You can mark it as needing work, but not addressed.</p> : (
            <ul className="mt-2 space-y-2 max-h-64 overflow-auto pr-1">
              {rs.map(({ room, submission: s }) => (
                <li key={s.id} className="border-l-2 pl-3 text-sm" style={{ borderColor: roomColor(roomIndex(w, room.id)) }} data-testid={`reply-${s.id}`}>
                  <p className="whitespace-pre-line">{s.content}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{room.name} · {s.contributor || "Anonymous"}{isSimulated(s) && <SimBadge />}<Link href={subPath(w.code, room.id, s.id)} className="text-accent hover:underline">open</Link></div>
                </li>
              ))}
            </ul>
          )}
          <textarea data-testid={`input-review-note-${iv.id}`} rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-3 resize-y`} placeholder="Your assessment of the replies (at least 5 characters)" />
          {err && <p role="alert" className="mt-2 text-sm text-destructive" data-testid={`error-review-${iv.id}`}>{err}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button data-testid={`button-mark-addressed-${iv.id}`} disabled={note.trim().length < 5 || rs.length === 0 || review.isPending} onClick={() => submit("addressed")} className={`${btn} bg-[hsl(174_52%_30%)] text-white hover:opacity-90`}>
              {review.isPending && review.variables?.data.status === "addressed" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Addressed
            </button>
            <button data-testid={`button-mark-needs-work-${iv.id}`} disabled={note.trim().length < 5 || review.isPending} onClick={() => submit("needs-work")} className={`${btn} border border-accent/50 text-accent hover:bg-accent/10`}>
              <AlertTriangle className="h-4 w-4" />Needs work
            </button>
            {iv.status !== "open" && <button data-testid={`button-reopen-${iv.id}`} disabled={note.trim().length < 5 || review.isPending} onClick={() => submit("open")} className={btnGhost}><RotateCcw className="h-4 w-4" />Reopen</button>}
            <button onClick={() => setOpen(false)} className="ml-auto text-xs text-muted-foreground hover:text-foreground" data-testid={`button-close-review-${iv.id}`}>Close</button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">This is your judgement as facilitator. BreakoutLens does not verify replies automatically.</p>
        </div>
      )}
    </article>
  );
}

export function InterventionsPanel({ workshop: w, onUpdate, locked }: { workshop: Workshop; onUpdate: (w: Workshop) => void; locked?: boolean }) {
  const ivs = [...(w.interventions ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <section className="rise rounded-3xl border bg-card p-5 sm:p-6" data-testid="panel-interventions">
      <div className="flex items-baseline gap-3">
        <h2 className="font-display text-xl font-bold">Targeted questions</h2>
        <span className="text-xs text-muted-foreground">sent to selected rooms only · follow-through</span>
        <span className="ml-auto font-mono text-xs text-muted-foreground">{ivs.filter((i) => i.status === "addressed").length}/{ivs.length} addressed</span>
      </div>
      {ivs.length === 0 ? <p className="mt-3 rounded-2xl border border-dashed p-5 text-sm text-muted-foreground" data-testid="state-interventions-empty">No targeted questions yet. Pick a Lens finding, choose which rooms need it, and send.</p> : (
        <div className="mt-4 grid md:grid-cols-2 gap-3">{ivs.map((iv) => <Card key={iv.id} w={w} iv={iv} onUpdate={onUpdate} locked={locked} />)}</div>
      )}
    </section>
  );
}
