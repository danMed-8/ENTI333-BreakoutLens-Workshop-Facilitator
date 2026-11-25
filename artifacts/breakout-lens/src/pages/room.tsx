import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Send, Sparkles, Loader2, Zap, HelpCircle, Target, User, CornerDownRight, MessageSquareReply, Mic, Keyboard, ChevronDown, FileText, ClipboardPaste } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey, useSubmitIdea, useFacilitateRoom, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Workshop, Submission } from "@workspace/api-client-react";
import { SimBadge } from "@/components/evidence";
import { CoachControls } from "@/components/coach-controls";
import { ImportNotes } from "@/components/import-notes";
import { apiErrorMessage } from "@/components/demo-panel";
import { Shell, Skel, ErrorState, SourceBadge, btnPrimary, btnAccent, field } from "@/components/shell";
import { WorkshopNav } from "@/components/workshop-nav";
import { RoomListeningCard } from "@/components/room-listening";
import { useRoomListening } from "@/hooks/use-room-listening";
import { usePageTitle, getParticipantId, getName, setName, roomColor, timeAgo, setLastContext, stageGuidance, isSimulated, isVoice, isExternal, subAnchor } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";
import { UnlockRoom } from "@/components/room-security";
import { AccessState, retryPolicy } from "@/lib/auth";

export default function Room() {
  const { code = "", roomId = "" } = useParams();
  return <RoomGate key={`${code}:${roomId}`} code={code} roomId={roomId} />;
}

/** Gate: nothing that touches the microphone, coach or contributions mounts until the server says this login has unlocked the room. */
function RoomGate({ code, roomId }: { code: string; roomId: string }) {
  const ws = useGetWorkshop(code, { query: { refetchInterval: q=>q.state.error?false:3000, retry: retryPolicy, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  const idx = w?.rooms.findIndex((r) => r.id === roomId) ?? -1;
  const room = w && idx >= 0 ? w.rooms[idx] : undefined;
  usePageTitle(room ? `${room.name} · ${w!.title}` : "Room", "Listen to the room, ask the coach, keep the notes.");
  if (ws.isLoading) return <Shell><Skel className="h-12 w-64" /><div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-6"><Skel className="h-80" /><Skel className="h-80" /></div></Shell>;
  if (ws.isError || !w) return <Shell><AccessState error={ws.error} what="this session" onRetry={() => ws.refetch()} /></Shell>;
  if (!room) return <Shell><ErrorState title="That room does not exist"><Link href={`/join?code=${w.code}`} className={btnPrimary} data-testid="link-pick-room">Pick a room</Link></ErrorState></Shell>;
  if (room.locked) return <Shell><WorkshopNav w={w} active="rooms" roomId={room.id} /><UnlockRoom w={w} roomId={room.id} roomName={room.name} color={roomColor(idx)} /></Shell>;
  return <UnlockedRoom code={code} roomId={roomId} />;
}

function UnlockedRoom({ code, roomId }: { code: string; roomId: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const ws = useGetWorkshop(code, { query: { refetchInterval: q=>q.state.error?false:3000, retry: retryPolicy, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  const idx = w?.rooms.findIndex((r) => r.id === roomId) ?? -1;
  const room = w && idx >= 0 ? w.rooms[idx] : undefined;

  const [content, setContent] = useState("");
  const [name, setNm] = useState(getName());
  const [coachErr, setCoachErr] = useState<string | null>(null);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const pid = useMemo(getParticipantId, []);
  const submit = useSubmitIdea();
  const facilitate = useFacilitateRoom();

  const [mode, setMode] = useState<"type" | "paste">("type");
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const [openStages, setOpenStages] = useState<Set<number>>(new Set());
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => { const h = () => setHash(window.location.hash); window.addEventListener("hashchange", h); const t = setInterval(h, 500); return () => { window.removeEventListener("hashchange", h); clearInterval(t); }; }, []);
  const handled = useRef("");
  const hasRoom = !!room;
  useEffect(() => {
    if (!room || !w || !hash.startsWith("#submission-") || handled.current === hash) return;
    const id = hash.slice("#submission-".length);
    const sub = room.submissions.find((x) => x.id === id);
    if (!sub) return;
    handled.current = hash;
    if (sub.stage !== w.currentStage) setOpenStages((o) => new Set(o).add(sub.stage));
    setTimeout(() => { const el = document.getElementById(subAnchor(id)); if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("flash-target"); setTimeout(() => el.classList.remove("flash-target"), 2600); } }, 160);
  }, [hash, hasRoom, w?.currentStage, room?.submissions.length]); // eslint-disable-line

  useEffect(() => { if (w && room) setLastContext({ code: w.code, roomId: room.id, role: "participant", title: w.title }); }, [w?.code, room?.id]); // eslint-disable-line

  const apply = (nw: Workshop) => { qc.setQueryData(getGetWorkshopQueryKey(code), nw); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); };

  const myQs = useMemo(() => [...(w?.interventions ?? [])].filter((iv) => room && iv.roomIds.includes(room.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [w?.interventions, room?.id]); // eslint-disable-line
  const latestOpen = myQs.find((iv) => iv.status !== "addressed");
  const activeTarget = target === undefined ? latestOpen?.id ?? null : target;
  const activeQ = myQs.find((iv) => iv.id === activeTarget);

  const listening = useRoomListening({ code, roomId, stage: w?.currentStage ?? 0, interventionId: activeTarget ?? undefined, onUpdate: apply });

  if (ws.isLoading) return <Shell><Skel className="h-12 w-64" /><div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-6"><Skel className="h-80" /><Skel className="h-80" /></div></Shell>;
  if (ws.isError || !w) return <Shell><ErrorState title="Session not found" onRetry={() => ws.refetch()}><Link href="/join" className={btnPrimary}>Back to join</Link></ErrorState></Shell>;
  if (!room) return <Shell><ErrorState title="That room does not exist"><Link href={`/join?code=${w.code}`} className={btnPrimary} data-testid="link-pick-room">Pick a room</Link></ErrorState></Shell>;

  const color = roomColor(idx);
  const stageSubs = room.submissions.filter((s) => s.stage === w.currentStage);
  const note = [...room.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const typed = room.submissions.filter((s) => !isVoice(s) && !isExternal(s));
  const extN = room.submissions.filter(isExternal).length;
  const voiceN = room.submissions.filter(isVoice).length;
  const counts = Object.values(typed.reduce<Record<string, { name: string; n: number; me: boolean }>>((acc, s) => {
    const k = s.participantId || `anon:${s.contributor}`;
    acc[k] ??= { name: s.contributor || "Anonymous", n: 0, me: s.participantId === pid };
    acc[k].n++; return acc;
  }, {})).sort((a, b) => b.n - a.n);
  const latestCurve = w.curveballs[w.curveballs.length - 1];
  const qById = new Map(myQs.map((iv) => [iv.id, iv]));
  const short = (t: string, n = 70) => (t.length > n ? t.slice(0, n) + "..." : t);

  const row = (s: Submission, compact?: boolean) => {
    const q = s.interventionId ? qById.get(s.interventionId) : undefined;
    const voice = isVoice(s);
    const ext = isExternal(s);
    return (
      <div key={s.id} id={subAnchor(s.id)} className={`scroll-mt-24 ${compact ? "border-l-2 pl-3 rounded-r-lg" : `rise rounded-2xl p-4 ${voice ? "bg-card border-l-4" : ext ? "bg-secondary/50 border" : "border border-dashed bg-background"}`}`} style={voice && !compact ? { borderLeftColor: color } : undefined} data-testid={`card-idea-${s.id}`}>
        {q && <div className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-accent/10 px-2 py-0.5 text-[11px] text-accent" data-testid={`label-responds-${s.id}`}><CornerDownRight className="h-3 w-3" />About: {short(q.question)}</div>}
        <p className={compact ? "text-sm whitespace-pre-line" : "text-[15px] leading-relaxed whitespace-pre-line"}>{s.content}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {ext ? <span className="inline-flex items-center gap-1" data-testid={`badge-imported-${s.id}`}><FileText className="h-3 w-3" />Imported: {s.sourceLabel || "Call / meeting notes"}{s.importParts && s.importParts > 1 ? ` · part ${s.importPart ?? 1} of ${s.importParts}` : ""}</span> : voice ? <span className="inline-flex items-center gap-1" data-testid={`badge-voice-${s.id}`}><Mic className="h-3 w-3" />Room transcript</span> : <span className="inline-flex items-center gap-1"><Keyboard className="h-3 w-3" />Typed by {s.contributor || "Anonymous"}{s.participantId === pid && " (you)"}</span>}
          {isSimulated(s) && <SimBadge />}<span>· {timeAgo(s.createdAt)}</span>
        </div>
      </div>
    );
  };

  const send = () => {
    if (!content.trim()) return;
    setName(name.trim()); setSubmitErr(null);
    submit.mutate({ code, roomId, data: { content: content.trim(), contributor: name.trim() || undefined, participantId: pid, interventionId: activeTarget ?? undefined } }, {
      onSuccess: (nw) => { apply(nw); setContent(""); },
      onError: (e) => { const m = apiErrorMessage(e, "Try again in a moment."); setSubmitErr(m); toast({ title: "Note not saved", description: m, variant: "destructive" }); },
    });
  };
  const askCoach = () => { setCoachErr(null); facilitate.mutate({ code, roomId }, { onSuccess: (nw) => { apply(nw); }, onError: (e) => setCoachErr(apiErrorMessage(e, "The coach could not respond. Try again.")) }); };

  return (
    <Shell>
      <WorkshopNav w={w} active="rooms" roomId={room.id} />

      <header className="rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest" style={{ color }}><span className="h-2 w-2 rounded-full" style={{ background: color }} />{room.name} · stage {w.currentStage + 1} of {w.stages.length}</div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1" data-testid="text-stage">{w.stages[w.currentStage]}</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl line-clamp-2" data-testid="text-topic" title={w.topic}>{w.topic}</p>
        </div>
      </header>

      {latestCurve && (
        <div className="mt-4 rise rounded-2xl border-2 border-dashed p-3.5 flex gap-3 items-start text-sm" style={{ borderColor: "hsl(44 90% 46%)", background: "hsl(44 90% 52% / .08)" }} data-testid="banner-curveball">
          <Zap className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "hsl(44 90% 40%)" }} />
          <div><span className="text-xs text-muted-foreground">What if... · {timeAgo(latestCurve.createdAt)}</span><div className="font-medium">{latestCurve.content}</div></div>
        </div>
      )}

      {myQs.length > 0 && (
        <section className="mt-4 rise rounded-2xl border-2 border-accent/40 bg-accent/5 p-4" data-testid="panel-room-questions">
          <div className="flex items-start gap-3">
            <MessageSquareReply className="h-4 w-4 text-accent shrink-0 mt-1" />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-accent font-medium">Question from your host</div>
              <p className="font-medium mt-0.5" data-testid="text-active-question">{(activeQ ?? latestOpen ?? myQs[0]).question}</p>
              <label className="mt-2 inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" className="accent-[hsl(12_82%_56%)]" data-testid="checkbox-link-question" checked={!!activeQ} onChange={(e) => setTarget(e.target.checked ? (latestOpen ?? myQs[0]).id : null)} />
                Link what we say and type next to this question
              </label>
              {myQs.length > 1 && (
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Earlier questions ({myQs.length - 1})</summary>
                  <div className="mt-2 space-y-1.5">{myQs.filter((iv) => iv.id !== (activeQ ?? latestOpen ?? myQs[0]).id).map((iv) => (
                    <button type="button" key={iv.id} onClick={() => setTarget(iv.id)} data-testid={`button-respond-to-${iv.id}`} className="press block w-full text-left rounded-lg border bg-card px-3 py-2 hover:bg-secondary">{iv.question}<span className="block text-[11px] text-muted-foreground">{iv.status === "addressed" ? "Host marked addressed" : "Open"} · {timeAgo(iv.createdAt)}</span></button>
                  ))}</div>
                </details>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="mt-6 grid lg:grid-cols-[1fr_380px] gap-6">
        <div className="space-y-6 min-w-0">
          <RoomListeningCard room={room} l={listening} color={color} questionLabel={activeQ ? short(activeQ.question, 48) : undefined} />

          <section>
            <div className="flex items-baseline gap-2">
              <h2 className="font-display text-xl font-bold">Notes this stage</h2>
              <span className="text-sm font-mono text-muted-foreground" data-testid="count-stage-notes">{stageSubs.length}</span>
            </div>
            <div className="mt-3 space-y-2">
              {stageSubs.length === 0 && <div className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground text-center" data-testid="state-empty-ideas">Nothing yet. Start listening and talk naturally; the transcript appears here every so often.</div>}
              {[...stageSubs].reverse().map((s) => row(s))}
            </div>
          </section>

          <details className="group rounded-2xl border bg-card p-4" data-testid="details-type-note">
            <summary className="cursor-pointer list-none flex items-center gap-2 text-sm font-medium"><Keyboard className="h-4 w-4" />Type or paste notes<span className="text-xs font-normal text-muted-foreground">optional</span><ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" /></summary>
            <div className="mt-3 inline-flex rounded-xl bg-secondary p-1" role="tablist">
              <button type="button" role="tab" aria-selected={mode === "type"} onClick={() => setMode("type")} className={((on: boolean) => `press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${on ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`)(mode === "type")} data-testid="tab-mode-type"><Keyboard className="h-3.5 w-3.5" />Type a note</button>
              <button type="button" role="tab" aria-selected={mode === "paste"} onClick={() => setMode("paste")} className={((on: boolean) => `press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${on ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`)(mode === "paste")} data-testid="tab-mode-paste"><ClipboardPaste className="h-3.5 w-3.5" />Paste Call / Meeting Notes</button>
            </div>
            <div className="mt-3">
            {mode === "type" ? (
            <form onSubmit={(e) => { e.preventDefault(); send(); }}>
              <textarea aria-label="Note" data-testid="input-idea" rows={3} maxLength={5000} value={content} onChange={(e) => setContent(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }}
                placeholder={activeQ ? `About: ${activeQ.question}` : `A thought for "${w.stages[w.currentStage]}"`} className={`${field} resize-none text-base`} />
              {submitErr && <p role="alert" className="mt-2 text-sm text-destructive" data-testid="error-submit">{submitErr}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground"><User className="h-4 w-4" />
                  <input aria-label="Your name" data-testid="input-contributor" maxLength={80} value={name} onChange={(e) => setNm(e.target.value)} placeholder="Name (optional)" className="bg-transparent outline-none w-36 text-foreground" /></div>
                <button data-testid="button-submit-idea" disabled={!content.trim() || submit.isPending} className={`${btnPrimary} ml-auto`}>{submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Add note</button>
              </div>
            </form>
            ) : <ImportNotes code={code} roomId={roomId} interventionId={activeTarget ?? undefined} questionLabel={activeQ ? short(activeQ.question, 60) : undefined} onUpdate={apply} />}
            </div>
          </details>

          {w.stages.map((st, si) => {
            if (si === w.currentStage) return null;
            const subs = room.submissions.filter((s) => s.stage === si);
            if (!subs.length) return null;
            return (
              <details key={si} open={openStages.has(si)} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setOpenStages((prev) => { if (prev.has(si) === o) return prev; const n = new Set(prev); if (o) n.add(si); else n.delete(si); return n; }); }} className="rounded-2xl border bg-card/60 p-4" data-testid={`history-stage-${si}`}>
                <summary className="cursor-pointer text-sm font-medium list-none flex justify-between">Earlier: {st}<span className="font-mono text-muted-foreground">{subs.length}</span></summary>
                <div className="mt-3 space-y-3">{subs.map((s) => row(s, true))}</div>
              </details>
            );
          })}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 self-start" id="coach">
          <div className="rounded-3xl bg-primary text-primary-foreground p-5" data-testid="panel-coach">
            <div className="flex items-center gap-2 font-display text-lg font-bold"><Sparkles className="h-4 w-4 text-accent" />Coach</div>
            <p className="text-xs opacity-70 mt-0.5">Reads this room's notes and offers a nudge when you ask.</p>
            <button data-testid="button-facilitate" disabled={facilitate.isPending || room.submissions.length === 0} className={`${btnAccent} w-full py-3 mt-4`} onClick={askCoach}>
              {facilitate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{facilitate.isPending ? "Reading the room..." : note ? "Ask again" : "Ask the coach"}
            </button>
            {room.submissions.length === 0 && <p className="text-xs opacity-70 mt-2 text-center">The coach needs something to read first.</p>}
            <div className="mt-4 border-t border-primary-foreground/15 pt-4"><CoachControls w={w} room={room} onUpdate={apply} tone="dark" /></div>
            {coachErr && <p role="alert" className="mt-3 rounded-xl bg-primary-foreground/10 p-2.5 text-sm" data-testid="error-coach">{coachErr}</p>}
            {facilitate.isPending && <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-3 rounded bg-primary-foreground/15 animate-pulse" style={{ width: `${90 - i * 18}%` }} />)}</div>}
            {!facilitate.isPending && note && (
              <div className="mt-5 space-y-4 rise" data-testid="panel-facilitation">
                <div className="flex items-center justify-between gap-2"><span className="text-xs font-mono uppercase opacity-70">Stage {note.stage + 1} · {timeAgo(note.createdAt)}</span><span className="bg-primary-foreground/90 rounded-full"><SourceBadge source={note.source} /></span></div>
                <div className="space-y-2">{note.questions.slice(0, 2).map((q, i) => <div key={i} className="flex gap-2 font-medium" data-testid={`text-question-${i}`}><HelpCircle className="h-4 w-4 shrink-0 mt-1 text-accent" />{q}</div>)}</div>
                <p className="text-sm leading-relaxed opacity-90" data-testid="text-summary">{note.summary}</p>
                <div className="rounded-xl bg-primary-foreground/10 p-3 text-sm"><div className="text-xs font-mono uppercase opacity-70 mb-1">Coaching</div>{note.coaching}</div>
                {note.keyPoints.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-xs opacity-70">Key points ({note.keyPoints.length})</summary><ul className="mt-2 space-y-1">{note.keyPoints.map((k, i) => <li key={i} className="flex gap-2"><Target className="h-3.5 w-3.5 mt-1 shrink-0 opacity-60" />{k}</li>)}</ul></details>}
              </div>
            )}
            <details className="mt-4 text-xs opacity-80"><summary className="cursor-pointer">About this coach</summary><p className="mt-1.5 leading-relaxed">{w.persona}</p><p className="mt-1.5 opacity-80">Expert-informed AI guidance, not a certified professional. Tip for this stage: {stageGuidance(w)}</p></details>
          </div>

          <details className="rounded-2xl border bg-card p-4 text-sm" data-testid="details-participation">
            <summary className="cursor-pointer font-medium">Participation</summary>
            <p className="mt-2 text-xs text-muted-foreground">{voiceN} transcript segment{voiceN === 1 ? "" : "s"} from the room microphone (one shared source, speakers not identified).</p>
            {extN > 0 && <p className="mt-1 text-xs text-muted-foreground">{extN} imported part{extN === 1 ? "" : "s"} from pasted call or meeting notes. Not voice, and names in them are not verified identities.</p>}
            <div className="mt-3 space-y-1.5" data-testid="list-participation">
              {counts.length === 0 ? <p className="text-xs text-muted-foreground">No typed notes yet.</p> : counts.map((c, i) => <div key={i} className="flex justify-between"><span>{c.name}{c.me && <span className="text-muted-foreground"> (you)</span>}</span><span className="font-mono">{c.n}</span></div>)}
            </div>
          </details>
        </aside>
      </div>
    </Shell>
  );
}
