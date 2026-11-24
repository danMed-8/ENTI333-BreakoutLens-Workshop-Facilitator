import { useEffect, useState } from "react";
import { Link, useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Zap, Loader2, Share2, Telescope, Sparkles, ExternalLink, ShieldAlert, FileText, Check } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey, useUpdateWorkshop, useFacilitateRoom, useGenerateSynthesis, useSuggestCurveball, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Workshop } from "@workspace/api-client-react";
import { Shell, Skel, ErrorState, SourceBadge, CopyButton, btnPrimary, btnAccent, btnGhost, field } from "@/components/shell";
import { usePageTitle, roomColor, timeAgo, absUrl, totalSubs, setLastContext, playbookOf, stageGuidance, lensFreshness } from "@/lib/bl";
import { LensPanel } from "@/components/lens-panel";
import { InterventionsPanel } from "@/components/interventions-panel";
import { useToast } from "@/hooks/use-toast";
import { DemoPanel, apiErrorMessage } from "@/components/demo-panel";

function Journey({ w }: { w: Workshop }) {
  const ivs = w.interventions ?? [];
  const replies = w.rooms.some((r) => r.submissions.some((s) => s.interventionId));
  const steps: [string, string, boolean][] = [
    ["Get ideas", "Ask the simulated teammates to respond", (w.demo?.rounds.length ?? 0) > 0],
    ["Scan", "Run the Lens across all rooms", !!w.lensScan],
    ["Target", "Review a finding, edit, send to chosen rooms", ivs.length > 0],
    ["Respond", "Run another round so teams answer", replies],
    ["Assess", "Review replies and record your judgement", ivs.some((i) => i.status !== "open")],
    ["Advance", "Move teams to the next stage", w.currentStage > 0],
    ["Brief", "Generate the validation brief", !!w.synthesis],
  ];
  const next = steps.findIndex((x) => !x[2]);
  return (
    <ol className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2" data-testid="list-demo-journey">
      {steps.map(([t, d, done], i) => (
        <li key={t} data-testid={`step-journey-${i}`} className={`rounded-xl border p-2.5 text-xs transition-colors ${done ? "bg-[hsl(174_52%_34%/.08)] border-[hsl(174_52%_34%/.35)]" : i === next ? "border-accent bg-accent/5" : "opacity-70"}`}>
          <div className="flex items-center gap-1.5 font-semibold"><span className={`grid h-4 w-4 place-items-center rounded-full text-[9px] font-mono ${done ? "bg-[hsl(174_52%_34%)] text-white" : i === next ? "bg-accent text-accent-foreground" : "bg-muted"}`}>{done ? <Check className="h-2.5 w-2.5" /> : i + 1}</span>{t}</div>
          <div className="mt-1 text-muted-foreground leading-snug">{d}</div>
        </li>
      ))}
    </ol>
  );
}

export default function Monitor() {
  const { code = "" } = useParams();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const ws = useGetWorkshop(code, { query: { refetchInterval: 3000, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  usePageTitle(w ? `Monitor · ${w.title}` : "Facilitator monitor", "Live facilitator view across all breakout rooms.");
  const update = useUpdateWorkshop();
  const facilitate = useFacilitateRoom();
  const synth = useGenerateSynthesis();
  const suggest = useSuggestCurveball();
  const [curve, setCurve] = useState<string | null>(null);
  const [busyRoom, setBusyRoom] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);

  useEffect(() => { if (w) setLastContext({ code: w.code, role: "facilitator", title: w.title }); }, [w?.code]); // eslint-disable-line
  useEffect(() => { setCurve(null); }, [code]);

  const apply = (nw: Workshop) => { qc.setQueryData(getGetWorkshopQueryKey(code), nw); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); };
  const err = (t: string) => (e: unknown) => toast({ title: t, description: apiErrorMessage(e, "Please try again."), variant: "destructive" });

  if (ws.isLoading) return <Shell><Skel className="h-40" /><div className="mt-6 grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-64" />)}</div></Shell>;
  if (ws.isError || !w) return <Shell><ErrorState title={`No workshop "${code}"`} onRetry={() => ws.refetch()}><Link href="/" className={btnGhost}>Dashboard</Link></ErrorState></Shell>;

  const isFinal = w.currentStage >= w.stages.length - 1;
  const joinLink = absUrl(`/join?code=${w.code}`);
  const facLink = absUrl(`/workshops/${w.code}`);
  const total = totalSubs(w);
  const suggestion = w.curveballSuggestion;
  const curveText = curve ?? suggestion?.content ?? "";
  const suggestionStale = suggestion && (suggestion.submissionCount !== total || suggestion.stage !== w.currentStage || suggestion.curveballCount !== w.curveballs.length);

  return (
    <Shell crumb={w.title}>
      <div className="rounded-3xl border bg-card p-6 rise">
        <div className="flex flex-wrap gap-6 items-start">
          <div className="flex-1 min-w-[260px]">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[hsl(174_52%_34%)] pulse-dot" />Facilitator monitor · refreshing every 3s</div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold mt-2" data-testid="text-workshop-title">{w.title}</h1>
            <p className="text-muted-foreground mt-1 max-w-2xl">{w.topic}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {playbookOf(w) && <span className="rounded-full bg-secondary px-2.5 py-1 font-medium" data-testid="badge-playbook">{playbookOf(w)!.name}</span>}
              <span className="rounded-full border px-2.5 py-1 text-muted-foreground" data-testid="text-stage-guidance">Now: {stageGuidance(w)}</span>
            </div>
            {(w.successCriteria || w.context) && (
              <details className="mt-3 max-w-2xl text-sm" data-testid="details-context">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Success criteria & organizer context</summary>
                {w.successCriteria && <p className="mt-2"><span className="text-[10px] font-mono uppercase text-muted-foreground block">Success criteria</span>{w.successCriteria}</p>}
                {w.context && <div className="mt-2"><span className="text-[10px] font-mono uppercase text-muted-foreground block">Context · organizer-provided, unverified</span><p className="whitespace-pre-line max-h-48 overflow-auto rounded-xl bg-secondary/50 p-3 text-xs">{w.context}</p></div>}
              </details>
            )}
          </div>
          <div className="rounded-2xl bg-primary text-primary-foreground p-4 min-w-[230px]">
            <div className="text-xs opacity-70">Join code</div>
            <div className="font-mono text-4xl font-semibold tracking-[0.25em]" data-testid="text-join-code">{w.code}</div>
            <div className="mt-3 flex flex-wrap gap-1.5 [&_button]:text-foreground">
              <CopyButton text={w.code} label="Code" testId="button-copy-code" />
              <CopyButton text={joinLink} label="Join link" testId="button-copy-join" />
              <CopyButton text={facLink} label="Facilitator link" testId="button-copy-facilitator" />
              {typeof navigator !== "undefined" && "share" in navigator && (
                <button data-testid="button-share" onClick={() => navigator.share({ title: w.title, text: `Join with code ${w.code}`, url: joinLink }).catch(() => undefined)} className="press inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm text-foreground"><Share2 className="h-3.5 w-3.5" />Share</button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {w.stages.map((s, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className={`rounded-full px-3 py-1.5 text-sm transition-all ${i === w.currentStage ? "bg-accent text-accent-foreground font-semibold" : i < w.currentStage ? "bg-secondary line-through text-muted-foreground" : "border text-muted-foreground"}`} data-testid={`stage-${i}`}>{i + 1}. {s.replace(/^\d+\.\s*/, "")}</span>
              {i < w.stages.length - 1 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
            </div>
          ))}
          <button data-testid="button-advance-stage" disabled={isFinal || update.isPending || demoBusy} className={`${btnPrimary} ml-auto`}
            onClick={() => update.mutate({ code, data: { advanceStage: true } }, { onSuccess: (nw) => { apply(nw); toast({ title: `Moved to ${nw.stages[nw.currentStage]}` }); }, onError: err("Could not advance") })}>
            {update.isPending && update.variables?.data.advanceStage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronRight className="h-4 w-4" />}{isFinal ? "Final stage reached" : "Advance stage"}
          </button>
        </div>
        <p className="mt-4 text-xs text-muted-foreground flex items-center gap-1.5"><ShieldAlert className="h-3.5 w-3.5" />Demo trust model: anyone with this code can open this facilitator view.</p>
      </div>

      {w.demo && <fieldset disabled={update.isPending || synth.isPending || suggest.isPending || busyRoom !== null} className="mt-6 min-w-0">
        <DemoPanel workshop={w} onUpdate={apply} onBusyChange={setDemoBusy} />
        <Journey w={w} />
      </fieldset>}

      <div className="mt-6 space-y-6">
        <LensPanel workshop={w} onUpdate={apply} locked={demoBusy} />
        <InterventionsPanel workshop={w} onUpdate={apply} locked={demoBusy} />
      </div>
      <h2 className="mt-10 font-display text-xl font-bold">Rooms</h2>

      <div className="mt-3 grid lg:grid-cols-[1fr_340px] gap-6">
        <div className="grid md:grid-cols-2 gap-4 content-start">
          {w.rooms.map((r, i) => {
            const note = [...r.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
            const stageN = r.submissions.filter((s) => s.stage === w.currentStage).length;
            const people = new Set(r.submissions.map((s) => s.participantId || `anon:${s.contributor}`)).size;
            const last = r.submissions[r.submissions.length - 1];
            const openQs = (w.interventions ?? []).filter((iv) => iv.status !== "addressed" && iv.roomIds.includes(r.id)).length;
            const status = r.submissions.length === 0 ? "Quiet" : stageN === 0 ? "Not started this stage" : note && note.stage === w.currentStage ? "Facilitated" : "Active";
            return (
              <article key={r.id} className="rise lift rounded-3xl border bg-card overflow-hidden flex flex-col" style={{ animationDelay: `${i * 50}ms` }} data-testid={`card-room-${r.id}`}>
                <div className="h-1.5" style={{ background: roomColor(i) }} />
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold">{r.name}</h3>
                    <span className="flex gap-1">{openQs > 0 && <span className="text-[11px] font-mono uppercase rounded-full bg-accent/10 text-accent px-2 py-0.5" data-testid={`count-open-questions-${r.id}`}>{openQs} open Q</span>}<span className="text-[11px] font-mono uppercase rounded-full border px-2 py-0.5" data-testid={`status-room-${r.id}`}>{status}</span></span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {[["This stage", stageN], ["All ideas", r.submissions.length], ["People", people]].map(([l, v]) => (
                      <div key={l as string} className="rounded-xl bg-secondary/60 py-2"><div className="font-mono text-xl font-semibold">{v}</div><div className="text-[10px] uppercase tracking-wide text-muted-foreground">{l}</div></div>
                    ))}
                  </div>
                  {note ? (
                    <div className="mt-4 text-sm space-y-2">
                      <div className="flex items-center gap-2"><SourceBadge source={note.source} /><span className="text-xs text-muted-foreground">stage {note.stage + 1} · {timeAgo(note.createdAt)}</span></div>
                      <p className="line-clamp-3">{note.summary}</p>
                      {note.keyPoints.length > 0 && <div className="flex flex-wrap gap-1">{note.keyPoints.slice(0, 4).map((k, j) => <span key={j} className="text-xs rounded-md px-2 py-0.5" style={{ background: `${roomColor(i).replace(")", " / .12)")}` }}>{k}</span>)}</div>}
                    </div>
                  ) : last ? <p className="mt-4 text-sm text-muted-foreground line-clamp-2">Latest: "{last.content}"</p> : <p className="mt-4 text-sm text-muted-foreground">Waiting for the first idea.</p>}
                  <div className="mt-auto pt-4 flex gap-2">
                    <button data-testid={`button-facilitate-${r.id}`} disabled={stageN === 0 || busyRoom === r.id || demoBusy} className={`${btnGhost} flex-1 py-2`}
                      onClick={() => { setBusyRoom(r.id); facilitate.mutate({ code, roomId: r.id }, { onSuccess: apply, onError: err("Facilitation failed"), onSettled: () => setBusyRoom(null) }); }}>
                      {busyRoom === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Facilitate
                    </button>
                    <Link href={`/workshops/${w.code}/rooms/${r.id}`} className={`${btnGhost} py-2`} data-testid={`link-room-${r.id}`}><ExternalLink className="h-4 w-4" /></Link>
                    <CopyButton text={absUrl(`/workshops/${w.code}/rooms/${r.id}`)} label="Link" testId={`button-copy-room-${r.id}`} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 self-start">
          <form className="rounded-3xl border-2 border-dashed p-5" style={{ borderColor: "hsl(44 90% 46%)" }}
            onSubmit={(e) => { e.preventDefault(); if (!curveText.trim() || suggest.isPending || demoBusy) return; update.mutate({ code, data: { curveball: curveText.trim() } }, { onSuccess: (nw) => { apply(nw); setCurve(null); toast({ title: "Curveball pushed to every room" }); }, onError: err("Curveball not sent") }); }}>
            <h3 className="font-display font-bold flex items-center gap-2"><Zap className="h-4 w-4" style={{ color: "hsl(44 90% 40%)" }} />All-room curveball</h3>
            <p className="text-xs text-muted-foreground mt-1">A hypothetical constraint broadcast to every room at once. For a question aimed at specific rooms, use the Lens above. Review first, then push to all {w.rooms.length} rooms.</p>
            <button type="button" data-testid="button-suggest-curveball" disabled={total === 0 || suggest.isPending || update.isPending || demoBusy}
              className={`${btnAccent} w-full mt-3`}
              onClick={() => suggest.mutate({ code }, {
                onSuccess: (nw) => { apply(nw); setCurve(null); toast({ title: "Curveball ready for review", description: "Nothing has been sent to participants yet." }); },
                onError: (error) => toast({ title: "Could not generate a curveball", description: (error as { data?: { error?: string } }).data?.error ?? "Please try again.", variant: "destructive" }),
              })}>
              {suggest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {suggest.isPending ? "Reading all rooms…" : suggestion ? "Generate another curveball" : "Generate from room insights"}
            </button>
            {total === 0 && <p className="text-xs text-muted-foreground mt-2">Collect at least one room idea to generate a relevant challenge.</p>}
            {suggestion && <div className="mt-4 space-y-2 text-sm" data-testid="curveball-reasoning" aria-live="polite">
              <div className="flex items-center gap-2"><SourceBadge source={suggestion.source} /><span className="text-xs text-muted-foreground">Draft · not sent</span></div>
              <h4 className="font-semibold text-xs uppercase tracking-wide">Why this curveball</h4>
              <p>{suggestion.rationale}</p>
              {suggestion.rooms.length > 0 && <p className="text-xs text-muted-foreground">Based on {suggestion.rooms.join(", ")}</p>}
              <ul className="space-y-1 text-xs text-muted-foreground">{suggestion.evidence.map((e, i) => <li className="border-l-2 pl-2" key={i}>{e}</li>)}</ul>
              {suggestionStale && <p role="status" className="rounded-lg bg-secondary p-2 text-xs">Room activity or the stage changed since this draft. Generate again to use the latest discussion.</p>}
            </div>}
            <label htmlFor="curveball-draft" className="block text-xs font-medium mt-4">{suggestion ? "Review or edit the suggested challenge" : "Or write your own challenge"}</label>
            <textarea id="curveball-draft" data-testid="input-curveball" rows={4} maxLength={2000} value={curveText} onChange={(e) => setCurve(e.target.value)} placeholder="Generate a challenge from the room discussion, or enter your own." className={`${field} mt-2 resize-y`} />
            {suggestion && curveText !== suggestion.content && <p className="text-xs text-muted-foreground mt-1">Edited by you. The reasoning above describes the original suggestion.</p>}
            <button data-testid="button-push-curveball" disabled={!curveText.trim() || update.isPending || suggest.isPending || demoBusy} className={`${btnPrimary} w-full mt-2`}>{update.isPending && update.variables?.data.curveball ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}Push to all rooms</button>
            {w.curveballs.length > 0 && <ul className="mt-4 space-y-2 text-sm">{[...w.curveballs].reverse().slice(0, 4).map((c, i) => <li key={i} className="border-l-2 pl-3" style={{ borderColor: "hsl(44 90% 46%)" }}>{c.content}<div className="text-xs text-muted-foreground">{timeAgo(c.createdAt)}</div></li>)}</ul>}
          </form>

          <div className="rounded-3xl bg-primary text-primary-foreground p-5">
            <Telescope className="h-5 w-5 text-accent" />
            <h3 className="font-display text-lg font-bold mt-2">Validation brief</h3>
            <p className="text-sm opacity-75">{total} ideas across {w.rooms.length} rooms. {w.synthesis ? `Last generated ${timeAgo(w.synthesis.generatedAt)}.` : "Not generated yet."}</p>
            <button data-testid="button-generate-synthesis" disabled={total === 0 || synth.isPending || demoBusy} className={`${btnAccent} w-full mt-4`}
              onClick={() => synth.mutate({ code }, { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetWorkshopQueryKey(code) }); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); nav(`/workshops/${w.code}/synthesis`); }, onError: err("Synthesis failed") })}>
              {synth.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{w.synthesis ? "Regenerate brief" : "Generate brief"}
            </button>
            {w.synthesis && <Link href={`/workshops/${w.code}/synthesis`} data-testid="link-synthesis" className="mt-2 flex items-center justify-center gap-1 text-sm underline underline-offset-4 opacity-90"><FileText className="h-4 w-4" />View brief</Link>}
            {w.synthesis && w.synthesis.submissionCount !== total && <p className="mt-2 text-xs opacity-75" data-testid="status-brief-stale">{total - w.synthesis.submissionCount} contributions since last brief.</p>}
            {lensFreshness(w).state === "stale" && <p className="mt-1 text-xs opacity-75">Lens scan is stale; consider rescanning first.</p>}
          </div>
        </aside>
      </div>
    </Shell>
  );
}
