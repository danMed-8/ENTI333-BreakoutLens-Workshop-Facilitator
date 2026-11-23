import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Sparkles, MessagesSquare, Coins, Hand } from "lucide-react";
import { useRunDemoRound, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Workshop } from "@workspace/api-client-react";
import { btnAccent } from "@/components/shell";
import { roomColor, timeAgo } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

const GUIDANCE = [
  "Stage 1 — participants generate initial ideas from their own perspective.",
  "Stage 2 — participants challenge and revise proposals already on the board.",
  "Stage 3 — participants assign owners, name risks and propose success metrics.",
];

export function apiErrorMessage(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  if (d && typeof d.error === "string" && d.error) return d.error;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

export function DemoPanel({ workshop, onUpdate, onBusyChange }: { workshop: Workshop; onUpdate: (w: Workshop) => void; onBusyChange?: (busy: boolean) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const run = useRunDemoRound();
  const [failure,setFailure]=useState<string|null>(null);
  const demo = workshop.demo;
  if (!demo) return null;

  const stage = workshop.currentStage;
  const rounds = demo.rounds;
  const curCurveballs = workshop.curveballs.length;
  const answeredCurrent = rounds.some((r) => r.stage === stage && r.curveballCount === curCurveballs);

  const go = () => {
    setFailure(null);
    onBusyChange?.(true);
    run.mutate({ code: workshop.code }, {
      onSuccess: (w) => {
        onUpdate(w);
        qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() });
        const last = w.demo?.rounds[w.demo.rounds.length - 1];
        toast({ title: "Participants responded", description: last ? `${last.responseCount} new AI-generated contributions in round ${last.number}.` : "New contributions added." });
      },
      onError: (e) => {
        const message=apiErrorMessage(e,"The AI participants could not respond. No submissions were added.");
        setFailure(message);
        toast({ title: "Live AI round failed", description: message, variant: "destructive" });
      },
      onSettled: () => onBusyChange?.(false),
    });
  };

  return (
    <section data-testid="panel-demo" className="rise rounded-3xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-accent"><Sparkles className="h-3.5 w-3.5" />Live AI rehearsal</div>
          <h3 className="font-display text-2xl font-bold mt-1">Six simulated students</h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-2xl">All six AI voices are generated together in one round and disagree constructively. Rounds run only when you ask — they never advance stages or send curveballs on their own.</p>
        </div>
        <div className="text-right">
          <div className="font-display text-3xl font-extrabold" data-testid="text-demo-rounds">{rounds.length}</div>
          <div className="text-[11px] font-mono uppercase tracking-wide text-muted-foreground">rounds completed</div>
        </div>
      </div>

      <div className="mt-5 grid sm:grid-cols-3 gap-3">
        {workshop.rooms.map((room, i) => {
          const ps = demo.participants.filter((p) => p.roomId === room.id);
          if (!ps.length) return null;
          return (
            <div key={room.id} className="rounded-2xl border bg-background/60 p-3.5" data-testid={`group-demo-room-${room.id}`}>
              <div className="flex items-center gap-2 text-sm font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: roomColor(i) }} />{room.name}</div>
              <ul className="mt-2.5 space-y-2">
                {ps.map((p) => (
                  <li key={p.id} data-testid={`text-demo-participant-${p.id}`}>
                    <div className="text-sm font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground leading-snug">{p.perspective}</div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="mt-5 rounded-2xl bg-secondary/60 p-4 flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 text-sm">
          <div className="flex items-center gap-2 font-medium"><MessagesSquare className="h-4 w-4 text-accent" /><span data-testid="text-demo-guidance">{GUIDANCE[Math.min(stage, 2)]}</span></div>
          <div className="mt-1 text-xs text-muted-foreground" data-testid="status-demo-current">
            {answeredCurrent ? `Already responded to stage ${stage + 1} with ${curCurveballs} constraint${curCurveballs === 1 ? "" : "s"}. Another round adds further replies.` : `Not yet responded to stage ${stage + 1}${curCurveballs ? ` with the latest constraint (${curCurveballs} total)` : ""}.`}
          </div>
          <div className="mt-1 text-xs text-muted-foreground flex items-center gap-1"><Coins className="h-3.5 w-3.5" />Each round makes a live AI call and uses AI credits.</div>
        </div>
        <button data-testid="button-run-demo-round" className={`${btnAccent} py-3`} disabled={run.isPending} onClick={go}>
          {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hand className="h-4 w-4" />}
          {run.isPending ? "Participants are thinking…" : "Ask participants to respond"}
        </button>
      </div>

      {failure && <p role="alert" data-testid="error-demo-round" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{failure}</p>}
      <div className="mt-5">
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Round history</div>
        {rounds.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground rounded-xl border border-dashed p-4" data-testid="state-demo-empty">No rounds yet. The board is empty until you ask the participants to respond.</p>
        ) : (
          <ol className="mt-2 divide-y rounded-xl border">
            {[...rounds].reverse().map((r) => (
              <li key={r.number} data-testid={`row-demo-round-${r.number}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <span className="font-mono font-semibold">#{r.number}</span>
                <span>Stage {r.stage + 1}{workshop.stages[r.stage] ? ` · ${workshop.stages[r.stage]}` : ""}</span>
                <span className="text-muted-foreground">{r.responseCount} responses</span>
                <span className="text-muted-foreground">{r.curveballCount} constraint{r.curveballCount === 1 ? "" : "s"}</span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">{timeAgo(r.createdAt)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
