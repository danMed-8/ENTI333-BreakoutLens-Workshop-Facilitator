import { useState } from "react";
import { Hand, Loader2, Eye, X, AlertTriangle, Clock, Radar, CircleDollarSign } from "lucide-react";
import { useUpdateRoomCoach, useDismissCoachNudge } from "@workspace/api-client-react";
import type { Workshop, Room, CoachNudgeCategory } from "@workspace/api-client-react";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { EvidenceList } from "@/components/evidence";
import { apiErrorMessage } from "@/components/demo-panel";
import { btnPrimary, btnGhost } from "@/components/shell";
import { isAI, timeAgo } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

const CAT: Record<CoachNudgeCategory, string> = {
  "new-input": "New input",
  drift: "Drifting from the stage",
  repetition: "Going in circles",
  assumption: "Untested assumption",
  "missing-angle": "Missing angle",
};

/** Shared proactive-coach toggle + raised-hand nudge. Used in the room and on the host view. */
export function CoachControls({ w, room, onUpdate, tone = "light", compact }: { w: Workshop; room: Room; onUpdate: (nw: Workshop) => void; tone?: "light" | "dark"; compact?: boolean }) {
  const { toast } = useToast();
  const toggle = useUpdateRoomCoach();
  const dismiss = useDismissCoachNudge();
  const [confirm, setConfirm] = useState(false);
  const [inspect, setInspect] = useState(false);
  const c = room.coach;
  const enabled = !!c?.enabled;
  const nudge = c?.nudge && !c.nudge.dismissedAt ? c.nudge : undefined;
  const muted = tone === "dark" ? "opacity-70" : "text-muted-foreground";
  const box = tone === "dark" ? "bg-primary-foreground/10" : "bg-secondary/60";

  const set = (on: boolean) => toggle.mutate({ code: w.code, roomId: room.id, data: { enabled: on } }, {
    onSuccess: (nw) => { onUpdate(nw); setConfirm(false); toast({ title: on ? `Proactive coach on for ${room.name}` : `Proactive coach off for ${room.name}` }); },
    onError: (e) => toast({ title: "Could not change the coach setting", description: apiErrorMessage(e, "Try again."), variant: "destructive" }),
  });
  const doDismiss = () => nudge && dismiss.mutate({ code: w.code, roomId: room.id, data: { nudgeId: nudge.id } }, {
    onSuccess: (nw) => { onUpdate(nw); setInspect(false); },
    onError: (e) => toast({ title: "Could not dismiss", description: apiErrorMessage(e, "Try again."), variant: "destructive" }),
  });

  let status: { icon: typeof Clock; text: string; spin?: boolean; err?: boolean } | null = null;
  if (enabled) {
    if (c?.status === "pending") status = { icon: Clock, text: "New notes noticed. Checks wait 15s and respect the two-minute cooldown." };
    else if (c?.status === "analyzing") status = { icon: Loader2, text: "Reading the latest notes...", spin: true };
    else if (c?.status === "error") status = { icon: AlertTriangle, text: c.error ? `Last check failed: ${c.error}` : "Last check failed. It will retry on new notes.", err: true };
    else status = { icon: Radar, text: c?.checkedAt ? `Watching. Last checked ${timeAgo(c.checkedAt)}.` : "Watching for new notes." };
  }

  return (
    <div className="space-y-2" data-testid={`coach-controls-${room.id}`}>
      <label className="flex items-center gap-3 cursor-pointer">
        <Switch checked={enabled} disabled={toggle.isPending} onCheckedChange={(v) => (v ? setConfirm(true) : set(false))} data-testid={`switch-coach-${room.id}`} aria-label="Proactive coach" />
        <span className="min-w-0 flex-1">
          <span className="text-sm font-medium block">Proactive coach{toggle.isPending && <Loader2 className="inline h-3 w-3 ml-1 animate-spin" />}</span>
          {!compact && <span className={`text-xs ${muted} block`}>{enabled ? "Raises a hand when it notices something." : "Off. The coach only speaks when asked."}</span>}
        </span>
      </label>
      {status && (
        <p className={`flex items-start gap-1.5 text-xs ${status.err ? "text-destructive" : muted}`} role="status" data-testid={`status-coach-${room.id}`}>
          <status.icon className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${status.spin ? "animate-spin" : ""}`} />{status.text}
        </p>
      )}
      {nudge && (
        <div className={`rise rounded-xl ${box} p-3`} data-testid={`card-nudge-${room.id}`}>
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wide text-accent"><Hand className="h-3.5 w-3.5" />AI Coach Raised Hand</div>
          <p className="mt-1 text-sm font-medium" data-testid={`text-nudge-title-${room.id}`}>{nudge.title}</p>
          <p className={`text-xs mt-0.5 line-clamp-2 ${muted}`}>{nudge.preview}</p>
          {(nudge.stale || c?.status === "pending" || c?.status === "analyzing") && <p className={`text-[11px] mt-1 italic ${muted}`}>Raised before the latest notes. A newer check may replace it.</p>}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => setInspect(true)} className="press inline-flex items-center gap-1 rounded-lg bg-accent text-accent-foreground px-2.5 py-1 text-xs font-medium" data-testid={`button-inspect-nudge-${room.id}`}><Eye className="h-3.5 w-3.5" />Inspect nudge</button>
            <button type="button" onClick={doDismiss} disabled={dismiss.isPending} className={`press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${tone === "dark" ? "border-primary-foreground/30" : "bg-card"}`} data-testid={`button-dismiss-nudge-${room.id}`}>{dismiss.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}Dismiss</button>
          </div>
        </div>
      )}

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Turn on the proactive coach?</DialogTitle>
            <DialogDescription>For {room.name}. You can switch it off at any time.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2"><CircleDollarSign className="h-4 w-4 mt-0.5 shrink-0 text-accent" /><span><b>Uses paid AI credits.</b> Each automatic check is an AI request billed to this workspace.</span></li>
            <li className="flex gap-2"><Clock className="h-4 w-4 mt-0.5 shrink-0 text-accent" /><span>New notes wait 15 seconds before a check, with at most one check every 2 minutes per room.</span></li>
            <li className="flex gap-2"><Hand className="h-4 w-4 mt-0.5 shrink-0 text-accent" /><span>It never interrupts. It raises a small hand you can inspect or dismiss.</span></li>
          </ul>
          <DialogFooter className="gap-2">
            <button type="button" className={btnGhost} onClick={() => setConfirm(false)} data-testid="button-cancel-coach">Keep it off</button>
            <button type="button" className={btnPrimary} disabled={toggle.isPending} onClick={() => set(true)} data-testid="button-confirm-coach">{toggle.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Turn on</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {nudge && (
        <Dialog open={inspect} onOpenChange={setInspect}>
          <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-display flex items-center gap-2"><Hand className="h-4 w-4 text-accent" />{nudge.title}</DialogTitle>
              <DialogDescription>{CAT[nudge.category]} · {timeAgo(nudge.createdAt)} · {isAI(nudge.source) ? "AI-generated" : "Rule-based check, not verified by AI"}</DialogDescription>
            </DialogHeader>
            <div className="rounded-xl bg-accent/10 p-3"><div className="text-[11px] font-mono uppercase text-accent">Question for the room</div><p className="font-medium mt-0.5" data-testid="text-nudge-question">{nudge.question}</p></div>
            <div><div className="text-xs text-muted-foreground">Why it raised a hand</div><p className="text-sm mt-0.5" data-testid="text-nudge-rationale">{nudge.rationale}</p></div>
            {nudge.evidence.length > 0 ? <EvidenceList w={w} refs={nudge.evidence} /> : <p className="text-xs text-muted-foreground">No specific notes were cited.</p>}
            {nudge.stale && <p className="text-xs text-muted-foreground italic">Notes have changed since this nudge was raised.</p>}
            <DialogFooter className="gap-2">
              <button type="button" className={btnGhost} onClick={() => setInspect(false)}>Close</button>
              <button type="button" className={btnPrimary} onClick={doDismiss} disabled={dismiss.isPending} data-testid="button-dismiss-nudge-dialog">{dismiss.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}Dismiss</button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
