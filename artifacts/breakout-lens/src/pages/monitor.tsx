import { useEffect, useState } from "react";
import { Link, useParams, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Zap, Loader2, Share2, Sparkles, FileText, Mic, ArrowRight, ChevronDown, Lightbulb, DoorOpen, Check, Settings2, LockKeyhole, Building2 } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey, useUpdateWorkshop, useFacilitateRoom, useGenerateSynthesis, useSuggestCurveball, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Workshop } from "@workspace/api-client-react";
import { RoomPasswordReset, CollaborationPanel } from "@/components/room-security";
import { Shell, Skel, SourceBadge, CopyButton, btnPrimary, btnAccent, btnGhost, field } from "@/components/shell";
import { WorkshopNav } from "@/components/workshop-nav";
import { CoachControls } from "@/components/coach-controls";
import { MetaEditor, DeleteSessionButton } from "@/components/session-meta";
import { usePageTitle, roomColor, timeAgo, absUrl, totalSubs, setLastContext, stageGuidance, lensFreshness, micLiveElsewhere, formatLabel } from "@/lib/bl";
import { LensPanel } from "@/components/lens-panel";
import { InterventionsPanel } from "@/components/interventions-panel";
import { useToast } from "@/hooks/use-toast";
import { AccessState, retryPolicy, recoveryInterval, terminalAccessError, RecoveryBanner } from "@/lib/auth";
import { DemoPanel, apiErrorMessage } from "@/components/demo-panel";

export default function Monitor() {
  const { code = "" } = useParams();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const search = new URLSearchParams(useSearch());
  const view = search.get("view") === "insights" ? "insights" : "rooms";
  const { toast } = useToast();
  const ws = useGetWorkshop(code, { query: { refetchInterval: recoveryInterval, retry: retryPolicy, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  usePageTitle(w ? `Session · ${w.title}` : "Session", "Host view across all rooms.");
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

  if (ws.isLoading) return <Shell><Skel className="h-12 w-64" /><Skel className="mt-6 h-32" /><div className="mt-6 grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-44" />)}</div></Shell>;
  if ((ws.isError && terminalAccessError(ws.error)) || !w) return <Shell><AccessState error={ws.error} what={`session ${code}`} onRetry={() => ws.refetch()} /></Shell>;
  const host = !!w.canOrganize;

  const isFinal = w.currentStage >= w.stages.length - 1;
  const joinLink = absUrl(`/join?code=${w.code}`);
  const total = totalSubs(w);
  const suggestion = w.curveballSuggestion;
  const curveText = curve ?? suggestion?.content ?? "";
  const suggestionStale = suggestion && (suggestion.submissionCount !== total || suggestion.stage !== w.currentStage || suggestion.curveballCount !== w.curveballs.length);
  const findings = w.lensScan?.findings.length ?? 0;
  const openIvs = (w.interventions ?? []).filter((i) => i.status !== "addressed").length;
  const setView = (v: "rooms" | "insights") => nav(v === "insights" ? `/workshops/${w.code}?view=insights` : `/workshops/${w.code}`);
  const generate = () => synth.mutate({ code }, { onSuccess: (s) => { qc.setQueryData(getGetWorkshopQueryKey(code), (o: Workshop | undefined) => (o ? { ...o, synthesis: s } : o)); qc.invalidateQueries({ queryKey: getGetWorkshopQueryKey(code) }); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); nav(`/workshops/${w.code}/synthesis`); }, onError: err("Summary failed") });
  const seg = (on: boolean) => `press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${on ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`;

  return (
    <Shell>
      <WorkshopNav w={w} active="session" />
      <RecoveryBanner error={ws.error}/>

      <section className="rise grid lg:grid-cols-[1fr_auto] gap-4">
        <div className="rounded-3xl border bg-card p-5 sm:p-6">
          <p className="text-muted-foreground line-clamp-3" data-testid="text-workshop-topic">{w.topic}</p>
          <div className="mt-5 flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">Stage {w.currentStage + 1} of {w.stages.length}</div>
              <div className="font-display text-2xl font-bold" data-testid="text-stage">{w.stages[w.currentStage]}</div>
              <div className="flex gap-1 mt-2 max-w-xs">{w.stages.map((s, i) => <span key={i} title={s} data-testid={`stage-${i}`} className={`h-1.5 flex-1 rounded-full ${i <= w.currentStage ? "bg-accent" : "bg-muted"}`} />)}</div>
            </div>
            {host && <select aria-label="Switch session stage" data-testid="select-session-stage" value={w.currentStage} disabled={update.isPending||demoBusy||!!ws.error} className={field}
              onChange={e=>update.mutate({code,data:{stageIndex:Number(e.target.value),expectedStage:w.currentStage}},{onSuccess:apply,onError:err("Could not switch stage")})}>
              {w.stages.map((s,i)=><option key={i} value={i}>{i+1}. {s}</option>)}
            </select>}
            {host && <button data-testid="button-advance-stage" disabled={isFinal || update.isPending || demoBusy || !!ws.error} className={btnPrimary}
              onClick={() => update.mutate({ code, data: { advanceStage: true,expectedStage:w.currentStage } }, { onSuccess: (nw) => { apply(nw); toast({ title: `Moved to ${nw.stages[nw.currentStage]}` }); }, onError: err("Could not advance") })}>
              {update.isPending && update.variables?.data.advanceStage ? <Loader2 className="h-4 w-4 animate-spin" /> : isFinal ? <Check className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}{isFinal ? "Final stage" : `Next: ${w.stages[w.currentStage + 1]}`}
            </button>}
          </div>
          {(w.successCriteria || w.context) && (
            <details className="mt-4 text-sm" data-testid="details-context">
              <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Goal and background</summary>
              {w.successCriteria && <p className="mt-2"><span className="text-[10px] font-mono uppercase text-muted-foreground block">Goal</span>{w.successCriteria}</p>}
              {w.context && <p className="mt-2 whitespace-pre-line max-h-48 overflow-auto rounded-xl bg-secondary/50 p-3 text-xs">{w.context}</p>}
            </details>
          )}
        </div>
        <div className="rounded-3xl bg-primary text-primary-foreground p-5 lg:w-64">
          <div className="text-xs opacity-70 flex items-center gap-1.5">{host ? "Organizer" : "Participant"} · rooms join with</div>
          <div className="font-mono text-4xl font-semibold tracking-[0.2em]" data-testid="text-join-code">{w.code}</div>
          <div className="mt-3 flex flex-wrap gap-1.5 [&_button]:text-foreground">
            <CopyButton text={joinLink} label="Join link" testId="button-copy-join" />
            {typeof navigator !== "undefined" && "share" in navigator && (
              <button data-testid="button-share" onClick={() => navigator.share({ title: w.title, text: `Join with code ${w.code}`, url: joinLink }).catch(() => undefined)} className="press inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm"><Share2 className="h-3.5 w-3.5" />Share</button>
            )}
          </div>
        </div>
      </section>

      {(w.participantOrganizations?.length ?? 0) > 0 && <p className="mt-3 text-xs text-muted-foreground flex items-center gap-1.5" data-testid="text-partner-orgs"><Building2 className="h-3.5 w-3.5" />Shared with {w.participantOrganizations!.map((p) => p.name).join(", ")}</p>}
      {!host && <p className="mt-3 rounded-2xl bg-secondary/70 px-4 py-3 text-sm" data-testid="text-participant-mode">You are a participant. Unlock a room with its password to listen, type or ask the coach. Session settings, stages, scans and reports belong to the organizer.</p>}
      {host && <details className="group mt-4 rounded-2xl border bg-card/60 px-5 py-3" data-testid="details-session-settings">
        <summary className="cursor-pointer list-none flex items-center gap-2 text-sm font-medium"><Settings2 className="h-4 w-4" />Session details and coaching<span className="text-xs font-normal text-muted-foreground truncate">{(w.status ?? "active")}{w.tags?.length ? ` · ${w.tags.join(", ")}` : ""}</span><ChevronDown className="ml-auto h-4 w-4 shrink-0 transition-transform group-open:rotate-180" /></summary>
        <div className="mt-4 grid md:grid-cols-2 gap-6 pb-2">
          <div><h3 className="text-xs font-mono uppercase text-muted-foreground mb-3">Library details</h3><MetaEditor key={`${w.organizationId}|${w.status}|${(w.tags ?? []).join(",")}`} w={w} /></div>
          <div>
            <h3 className="text-xs font-mono uppercase text-muted-foreground mb-3">Proactive coach per room</h3>
            <p className="text-xs text-muted-foreground mb-3">Off by default. When on, it uses paid AI credits and raises a hand in that room when it spots something.</p>
            <div className="space-y-4">{w.rooms.map((r, i) => <div key={r.id} className="border-l-2 pl-3" style={{ borderColor: roomColor(i) }}><div className="text-xs font-medium mb-1">{r.name}</div><CoachControls w={w} room={r} onUpdate={apply} compact /></div>)}</div>
          </div>
          <div><h3 className="text-xs font-mono uppercase text-muted-foreground mb-3">Room passwords</h3>
            <p className="text-xs text-muted-foreground mb-3">Old passwords cannot be shown. Resetting one revokes every participant's unlock for that room.</p>
            <div className="space-y-4">{w.rooms.map((r, i) => <div key={r.id} className="border-l-2 pl-3" style={{ borderColor: roomColor(i) }}><div className="text-xs font-medium mb-1">{r.name}</div><RoomPasswordReset w={w} roomId={r.id} roomName={r.name} /></div>)}</div>
          </div>
          <div><h3 className="text-xs font-mono uppercase text-muted-foreground mb-3">Collaborating organizations</h3><CollaborationPanel w={w} />
            <div className="mt-6 border-t pt-4"><DeleteSessionButton w={w} onDeleted={() => nav("/dashboard")} /></div>
          </div>
        </div>
      </details>}

      {w.demo && host && <fieldset disabled={update.isPending || synth.isPending || suggest.isPending || busyRoom !== null} className="mt-4 min-w-0"><DemoPanel workshop={w} onUpdate={apply} onBusyChange={setDemoBusy} /></fieldset>}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-2xl bg-secondary p-1" role="tablist">
          <button role="tab" aria-selected={view === "rooms"} data-testid="tab-view-rooms" onClick={() => setView("rooms")} className={seg(view === "rooms")}><DoorOpen className="h-4 w-4" />Rooms</button>
          <button role="tab" aria-selected={view === "insights"} data-testid="tab-view-insights" onClick={() => setView("insights")} className={seg(view === "insights")}><Lightbulb className="h-4 w-4" />Insights{(findings > 0 || openIvs > 0) && <span className="rounded-full bg-accent text-accent-foreground px-1.5 text-[10px] font-mono">{findings + openIvs}</span>}</button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {w.synthesis && w.canReadAllRecords && <Link href={`/workshops/${w.code}/synthesis`} data-testid="link-synthesis" className={btnGhost}><FileText className="h-4 w-4" />View summary</Link>}
          {host && <button data-testid="button-generate-synthesis" disabled={total === 0 || synth.isPending || demoBusy} className={btnAccent} onClick={generate} title={`Summary format: ${formatLabel(w.reportFormat)}`}>
            {synth.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{synth.isPending ? "Summarising..." : w.synthesis ? "Refresh summary" : "Summarise rooms"}
          </button>}
        </div>
      </div>
      {host && w.synthesis && w.synthesis.submissionCount !== total && <p className="mt-2 text-xs text-muted-foreground text-right" data-testid="status-brief-stale">{total - w.synthesis.submissionCount} new notes since the last summary.</p>}

      {view === "rooms" ? (
        <div className="mt-5 grid sm:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="view-rooms">
          {w.rooms.map((r, i) => {
            const note = [...r.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
            const stageN = r.submissions.filter((s) => s.stage === w.currentStage).length;
            const last = r.submissions[r.submissions.length - 1];
            const live = micLiveElsewhere(r);
            const openQs = (w.interventions ?? []).filter((iv) => iv.status !== "addressed" && iv.roomIds.includes(r.id)).length;
            return (
              <article key={r.id} className="rise rounded-3xl border bg-card overflow-hidden flex flex-col" style={{ animationDelay: `${i * 50}ms` }} data-testid={`card-room-${r.id}`}>
                <div className="h-1.5" style={{ background: roomColor(i) }} />
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold flex-1">{r.name}</h3>
                    {live ? <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase rounded-full bg-accent/10 text-accent px-2 py-0.5" data-testid={`status-mic-${r.id}`}><span className="h-1.5 w-1.5 rounded-full bg-accent pulse-dot" />Listening</span>
                      : <span className="text-[11px] font-mono uppercase text-muted-foreground" data-testid={`status-mic-${r.id}`}>Mic off</span>}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground" data-testid={`status-room-${r.id}`}>{stageN} note{stageN === 1 ? "" : "s"} this stage{openQs > 0 && <span className="text-accent"> · {openQs} open question{openQs === 1 ? "" : "s"}</span>}</div>
                  {r.locked ? <p className="mt-3 text-sm text-muted-foreground flex items-center gap-1.5" data-testid={`status-locked-${r.id}`}><LockKeyhole className="h-4 w-4 text-accent" />Locked for you. Open the room and enter its password.</p> : note ? (
                    <div className="mt-3 text-sm">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground"><SourceBadge source={note.source} />{timeAgo(note.createdAt)}</div>
                      <p className="mt-1.5 line-clamp-3">{note.summary}</p>
                    </div>
                  ) : last ? <p className="mt-3 text-sm text-muted-foreground line-clamp-2">Latest: "{last.content}"</p> : <p className="mt-3 text-sm text-muted-foreground">Quiet so far.</p>}
                  {!r.locked && r.coach?.nudge && !r.coach.nudge.dismissedAt && <div className="mt-3"><CoachControls w={w} room={r} onUpdate={apply} compact /></div>}
                  <div className="mt-auto pt-4 flex gap-2">
                    <Link href={`/workshops/${w.code}/rooms/${r.id}`} className={`${btnPrimary} flex-1 py-2`} data-testid={`link-room-${r.id}`}>{r.locked ? <><LockKeyhole className="h-4 w-4" />Unlock</> : <>Open<ArrowRight className="h-4 w-4" /></>}</Link>
                    {!r.locked && <button data-testid={`button-facilitate-${r.id}`} title="Ask the coach to read this room" disabled={stageN === 0 || busyRoom === r.id || demoBusy} className={`${btnGhost} py-2`}
                      onClick={() => { setBusyRoom(r.id); facilitate.mutate({ code, roomId: r.id }, { onSuccess: apply, onError: err("Coach could not respond"), onSettled: () => setBusyRoom(null) }); }}>
                      {busyRoom === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Coach
                    </button>}
                    <CopyButton text={absUrl(`/workshops/${w.code}/rooms/${r.id}`)} label="Link" testId={`button-copy-room-${r.id}`} />
                  </div>
                </div>
              </article>
            );
          })}
          <p className="sm:col-span-2 xl:col-span-3 text-xs text-muted-foreground flex items-center gap-1.5"><Mic className="h-3.5 w-3.5" />Each room uses one shared device to listen. Open the room on that device and start listening there.</p>
        </div>
) : !host ? (
        <div className="mt-5 rounded-3xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="view-insights-locked">Cross-room scans, questions to rooms and curveballs are run by the session organizer. Questions sent to your room appear inside it.</div>
      ) : (
        <div className="mt-5 space-y-6" data-testid="view-insights">
          <p className="text-sm text-muted-foreground max-w-2xl">Look across rooms for gaps, unsupported claims and tensions, then send a question to the rooms that need it.{lensFreshness(w).state === "stale" && " The last scan is out of date."}</p>
          <LensPanel workshop={w} onUpdate={apply} locked={demoBusy} />
          <InterventionsPanel workshop={w} onUpdate={apply} locked={demoBusy} />
          <details className="group rounded-3xl border-2 border-dashed p-5" style={{ borderColor: "hsl(44 90% 46% / .6)" }} data-testid="details-curveball">
            <summary className="cursor-pointer list-none flex items-center gap-2 font-display font-bold"><Zap className="h-4 w-4" style={{ color: "hsl(44 90% 40%)" }} />All-room curveball<span className="text-xs font-sans font-normal text-muted-foreground">optional · {w.curveballs.length} sent</span><ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" /></summary>
            <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (!curveText.trim() || suggest.isPending || demoBusy) return; update.mutate({ code, data: { curveball: curveText.trim() } }, { onSuccess: (nw) => { apply(nw); setCurve(null); toast({ title: "Curveball sent to every room" }); }, onError: err("Curveball not sent") }); }}>
              <p className="text-xs text-muted-foreground">A hypothetical constraint shown to every room at once. Review it before sending.</p>
              <button type="button" data-testid="button-suggest-curveball" disabled={total === 0 || suggest.isPending || update.isPending || demoBusy} className={`${btnGhost} mt-3`}
                onClick={() => suggest.mutate({ code }, { onSuccess: (nw) => { apply(nw); setCurve(null); toast({ title: "Draft ready", description: "Nothing has been sent yet." }); }, onError: err("Could not draft a curveball") })}>
                {suggest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{suggestion ? "Draft another" : "Draft from the rooms"}
              </button>
              {suggestion && <div className="mt-3 space-y-1.5 text-sm" data-testid="curveball-reasoning" aria-live="polite">
                <div className="flex items-center gap-2"><SourceBadge source={suggestion.source} /><span className="text-xs text-muted-foreground">Draft, not sent</span></div>
                <p className="text-muted-foreground">{suggestion.rationale}</p>
                {suggestion.evidence.length > 0 && <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Based on {suggestion.evidence.length} notes{suggestion.rooms.length ? ` from ${suggestion.rooms.join(", ")}` : ""}</summary><ul className="mt-1 space-y-1">{suggestion.evidence.map((e, i) => <li className="border-l-2 pl-2" key={i}>{e}</li>)}</ul></details>}
                {suggestionStale && <p role="status" className="rounded-lg bg-secondary p-2 text-xs">The rooms or stage changed since this draft.</p>}
              </div>}
              <textarea aria-label="Curveball text" data-testid="input-curveball" rows={3} maxLength={2000} value={curveText} onChange={(e) => setCurve(e.target.value)} placeholder="Write a challenge, or draft one from the rooms." className={`${field} mt-3 resize-y`} />
              <button data-testid="button-push-curveball" disabled={!curveText.trim() || update.isPending || suggest.isPending || demoBusy} className={`${btnPrimary} mt-2`}>{update.isPending && update.variables?.data.curveball ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}Send to all rooms</button>
              {w.curveballs.length > 0 && <ul className="mt-4 space-y-2 text-sm">{[...w.curveballs].reverse().slice(0, 4).map((c, i) => <li key={i} className="border-l-2 pl-3" style={{ borderColor: "hsl(44 90% 46%)" }}>{c.content}<div className="text-xs text-muted-foreground">{timeAgo(c.createdAt)}</div></li>)}</ul>}
            </form>
          </details>
        </div>
      )}
      <p className="mt-8 text-xs text-muted-foreground">Coach tip for now: {stageGuidance(w)}</p>
    </Shell>
  );
}
