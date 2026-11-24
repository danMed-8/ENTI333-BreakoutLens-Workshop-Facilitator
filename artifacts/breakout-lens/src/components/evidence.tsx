import { useState } from "react";
import { Mic } from "lucide-react";
import { Link } from "wouter";
import { Quote, ArrowUpRight, Bot } from "lucide-react";
import type { EvidenceRef, Workshop } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { isVoice, findSubmission, roomColor, roomIndex, roomName, isSimulated, subPath, timeAgo } from "@/lib/bl";

export function SimBadge() {
  return <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-muted-foreground" data-testid="badge-simulated"><Bot className="h-3 w-3" />Simulated</span>;
}

export function EvidenceChip({ w, ev, index }: { w: Workshop; ev: EvidenceRef; index: number }) {
  const [open, setOpen] = useState(false);
  const found = findSubmission(w, ev.submissionId);
  const ri = found ? found.roomIndex : roomIndex(w, ev.roomId);
  const color = roomColor(ri);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid={`button-evidence-${ev.submissionId}`}
        className="press group inline-flex max-w-full items-center gap-1.5 rounded-lg border bg-background/70 px-2 py-1 text-left text-xs hover:bg-secondary transition-colors">
        <span className="font-mono text-[10px] rounded px-1 text-accent-foreground" style={{ background: color }}>{index + 1}</span>
        <span className="truncate max-w-[16rem] italic text-muted-foreground group-hover:text-foreground">"{ev.quote || found?.submission.content}"</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />Evidence from {found?.room.name ?? roomName(w, ev.roomId)}</DialogTitle>
            <DialogDescription>Cited submission <span className="font-mono">{ev.submissionId}</span></DialogDescription>
          </DialogHeader>
          {ev.quote && <blockquote className="rounded-xl border-l-4 bg-secondary/60 p-3 text-sm italic" style={{ borderColor: color }}><Quote className="mb-1 h-3.5 w-3.5 opacity-50" />{ev.quote}</blockquote>}
          {found ? (
            <div className="rounded-xl border p-4" data-testid="panel-evidence-source">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground inline-flex items-center gap-1">{isVoice(found.submission) && <Mic className="h-3 w-3" />}{found.submission.contributor || "Anonymous"}{isVoice(found.submission) && " · transcript"}</span>
                {isSimulated(found.submission) && <SimBadge />}
                <span>Stage {found.submission.stage + 1} · {w.stages[found.submission.stage] ?? ""}</span>
                <span className="ml-auto font-mono">{timeAgo(found.submission.createdAt)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{found.submission.content}</p>
            </div>
          ) : <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">The original submission is no longer in this workshop. Only the quoted excerpt is available.</p>}
          {found && <Link href={subPath(w.code, found.room.id, ev.submissionId)} onClick={() => setOpen(false)} data-testid="link-evidence-room" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">Open in room<ArrowUpRight className="h-4 w-4" /></Link>}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EvidenceList({ w, refs, label = "Evidence" }: { w: Workshop; refs?: EvidenceRef[]; label?: string }) {
  if (!refs?.length) return null;
  return (
    <div className="mt-3">
      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">{label} · {refs.length}</div>
      <div className="flex flex-wrap gap-1.5">{refs.map((r, i) => <EvidenceChip key={`${r.submissionId}-${i}`} w={w} ev={r} index={i} />)}</div>
    </div>
  );
}

export function EvidenceToggle({ w, refs, label = "Sources" }: { w: Workshop; refs?: EvidenceRef[]; label?: string }) {
  const [open, setOpen] = useState(false);
  if (!refs?.length) return null;
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="button-toggle-sources" className="no-print text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 decoration-dotted">
        {open ? "Hide" : "Show"} {label.toLowerCase()} ({refs.length})
      </button>
      <div className={open ? "" : "hidden print:block"}><EvidenceList w={w} refs={refs} label={label} /></div>
    </div>
  );
}
