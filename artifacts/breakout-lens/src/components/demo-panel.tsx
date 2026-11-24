import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Bot, Hand, ChevronDown } from "lucide-react";
import { useRunDemoRound, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Workshop } from "@workspace/api-client-react";
import { btnAccent } from "@/components/shell";
import { roomColor, timeAgo } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

export function apiErrorMessage(e: unknown, fallback: string) {
  const d = (e as { data?: { error?: unknown } } | null)?.data;
  if (d && typeof d.error === "string" && d.error) return d.error;
  if (e instanceof Error && /failed to fetch|fetch failed|networkerror|network request failed|load failed/i.test(e.message)) {
    return "Could not connect to the server. Check your connection and try again in a moment.";
  }
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

/** Compact rehearsal bar: one primary action, roster and history tucked away. */
export function DemoPanel({ workshop, onUpdate, onBusyChange }: { workshop: Workshop; onUpdate: (w: Workshop) => void; onBusyChange?: (busy: boolean) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const run = useRunDemoRound();
  const [failure, setFailure] = useState<string | null>(null);
  const demo = workshop.demo;
  if (!demo) return null;

  const stage = workshop.currentStage;
  const rounds = demo.rounds;
  const answeredCurrent = rounds.some((r) => r.stage === stage && r.curveballCount === workshop.curveballs.length);

  const go = () => {
    setFailure(null);
    onBusyChange?.(true);
    run.mutate({ code: workshop.code }, {
      onSuccess: (w) => {
        onUpdate(w);
        qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() });
        const last = w.demo?.rounds[w.demo.rounds.length - 1];
        toast({ title: "Simulated participants responded", description: last ? `${last.responseCount} simulated contributions added.` : "New contributions added." });
      },
      onError: (e) => {
        const message = apiErrorMessage(e, "The simulated participants could not respond. Nothing was added.");
        setFailure(message);
        toast({ title: "Rehearsal round failed", description: message, variant: "destructive" });
      },
      onSettled: () => onBusyChange?.(false),
    });
  };

  return (
    <section data-testid="panel-demo" className="rise rounded-2xl border border-dashed bg-card/70 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-secondary"><Bot className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">Rehearsal with simulated participants</div>
          <div className="text-xs text-muted-foreground" data-testid="status-demo-current">
            {answeredCurrent ? `Already responded to stage ${stage + 1}. Asking again adds more.` : `Not yet responded to stage ${stage + 1}.`} One AI call per round, uses credits.
          </div>
        </div>
        <button data-testid="button-run-demo-round" className={btnAccent} disabled={run.isPending} onClick={go}>
          {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hand className="h-4 w-4" />}
          {run.isPending ? "Responding..." : "Ask participants"}
        </button>
      </div>
      {failure && <p role="alert" data-testid="error-demo-round" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{failure}</p>}
      <details className="mt-3 group">
        <summary className="cursor-pointer list-none inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" data-testid="toggle-demo-details">
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />Who is simulated, and round history ({rounds.length})
        </summary>
        <div className="mt-3 grid sm:grid-cols-3 gap-2">
          {workshop.rooms.map((room, i) => {
            const ps = demo.participants.filter((p) => p.roomId === room.id);
            if (!ps.length) return null;
            return (
              <div key={room.id} className="rounded-xl border bg-background/60 p-3" data-testid={`group-demo-room-${room.id}`}>
                <div className="flex items-center gap-2 text-xs font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: roomColor(i) }} />{room.name}</div>
                <ul className="mt-1.5 space-y-1.5">{ps.map((p) => <li key={p.id} data-testid={`text-demo-participant-${p.id}`} className="text-xs"><b className="font-medium">{p.name}</b> <span className="text-muted-foreground">{p.perspective}</span></li>)}</ul>
              </div>
            );
          })}
        </div>
        {rounds.length === 0 ? <p className="mt-2 text-xs text-muted-foreground" data-testid="state-demo-empty">No rounds yet.</p> : (
          <ol className="mt-2 divide-y rounded-xl border text-xs">
            {[...rounds].reverse().map((r) => (
              <li key={r.number} data-testid={`row-demo-round-${r.number}`} className="flex flex-wrap gap-x-3 px-3 py-2">
                <span className="font-mono font-semibold">#{r.number}</span><span>Stage {r.stage + 1}</span><span className="text-muted-foreground">{r.responseCount} responses</span>
                <span className="ml-auto font-mono text-muted-foreground">{timeAgo(r.createdAt)}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </section>
  );
}
