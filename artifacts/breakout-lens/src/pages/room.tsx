import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Send, Sparkles, Loader2, Zap, HelpCircle, Target, ArrowLeft, User } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey, useSubmitIdea, useFacilitateRoom, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Workshop } from "@workspace/api-client-react";
import { Shell, Skel, ErrorState, SourceBadge, btnPrimary, btnAccent, field } from "@/components/shell";
import { usePageTitle, getParticipantId, getName, setName, roomColor, timeAgo, setLastContext } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

export default function Room() {
  const { code = "", roomId = "" } = useParams();
  const qc = useQueryClient();
  const { toast } = useToast();
  const ws = useGetWorkshop(code, { query: { refetchInterval: 3000, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  const idx = w?.rooms.findIndex((r) => r.id === roomId) ?? -1;
  const room = w && idx >= 0 ? w.rooms[idx] : undefined;
  usePageTitle(room ? `${room.name} · ${w!.title}` : "Breakout room", "Contribute ideas and get AI facilitation in your breakout room.");

  const [content, setContent] = useState("");
  const [name, setNm] = useState(getName());
  const pid = useMemo(getParticipantId, []);
  const submit = useSubmitIdea();
  const facilitate = useFacilitateRoom();

  useEffect(() => { if (w && room) setLastContext({ code: w.code, roomId: room.id, role: "participant", title: w.title }); }, [w?.code, room?.id]); // eslint-disable-line

  const apply = (nw: Workshop) => { qc.setQueryData(getGetWorkshopQueryKey(code), nw); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); };

  if (ws.isLoading) return <Shell><div className="grid lg:grid-cols-[1fr_380px] gap-6"><Skel className="h-96" /><Skel className="h-96" /></div></Shell>;
  if (ws.isError || !w) return <Shell><ErrorState title="Workshop not found" onRetry={() => ws.refetch()}><Link href="/join" className={btnPrimary}>Back to join</Link></ErrorState></Shell>;
  if (!room) return <Shell><ErrorState title="That room does not exist"><Link href={`/join?code=${w.code}`} className={btnPrimary} data-testid="link-pick-room">Pick a room</Link></ErrorState></Shell>;

  const color = roomColor(idx);
  const stageSubs = room.submissions.filter((s) => s.stage === w.currentStage);
  const note = [...room.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const counts = Object.values(room.submissions.reduce<Record<string, { name: string; n: number; me: boolean }>>((acc, s) => {
    const k = s.participantId || `anon:${s.contributor}`;
    acc[k] ??= { name: s.contributor || "Anonymous", n: 0, me: s.participantId === pid };
    acc[k].n++; return acc;
  }, {})).sort((a, b) => b.n - a.n);
  const maxN = Math.max(1, ...counts.map((c) => c.n));
  const latestCurve = w.curveballs[w.curveballs.length - 1];
  const isFinal = w.currentStage >= w.stages.length - 1;

  const send = () => {
    if (!content.trim()) return;
    setName(name.trim());
    submit.mutate({ code, roomId, data: { content: content.trim(), contributor: name.trim() || undefined, participantId: pid } }, {
      onSuccess: (nw) => { apply(nw); setContent(""); },
      onError: () => toast({ title: "Idea not sent", description: "Try again in a moment.", variant: "destructive" }),
    });
  };

  return (
    <Shell crumb={<><Link href={`/workshops/${w.code}`} className="hover:text-foreground">{w.title}</Link> / {room.name}</>}>
      <div className="rounded-3xl border bg-card overflow-hidden rise">
        <div className="h-1.5" style={{ background: color }} />
        <div className="p-6 flex flex-wrap gap-6 items-start">
          <div className="flex-1 min-w-[260px]">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest" style={{ color }}><span className="h-2 w-2 rounded-full pulse-dot" style={{ background: color }} />{room.name} · live</div>
            <h1 className="font-display text-3xl font-extrabold mt-2" data-testid="text-topic">{w.topic}</h1>
            <p className="text-xs text-muted-foreground mt-2 line-clamp-2" title={w.persona}><b>Facilitator persona:</b> {w.persona}</p>
          </div>
          <div className="min-w-[220px]">
            <div className="text-xs text-muted-foreground">Stage {w.currentStage + 1} of {w.stages.length}{isFinal ? " · final" : ""}</div>
            <div className="font-display text-xl font-bold" data-testid="text-stage">{w.stages[w.currentStage]}</div>
            <div className="flex gap-1 mt-2">{w.stages.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= w.currentStage ? "bg-primary" : "bg-muted"}`} />)}</div>
          </div>
        </div>
      </div>

      {latestCurve && (
        <div className="mt-4 rise rounded-2xl border-2 border-dashed p-4 flex gap-3 items-start" style={{ borderColor: "hsl(44 90% 46%)", background: "hsl(44 90% 52% / .08)" }} data-testid="banner-curveball">
          <Zap className="h-5 w-5 shrink-0" style={{ color: "hsl(44 90% 40%)" }} />
          <div><div className="text-xs font-mono uppercase tracking-widest" style={{ color: "hsl(44 90% 36%)" }}>Curveball from facilitator · {timeAgo(latestCurve.createdAt)}</div><div className="font-medium mt-0.5">{latestCurve.content}</div></div>
        </div>
      )}

      <div className="mt-6 grid lg:grid-cols-[1fr_400px] gap-6">
        <div className="space-y-6">
          <form className="rounded-3xl border bg-card p-5" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <textarea data-testid="input-idea" rows={3} maxLength={5000} value={content} onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }}
              placeholder={`Add an idea for "${w.stages[w.currentStage]}"`} className={`${field} resize-none text-base border-0 focus:ring-0 px-0 bg-transparent`} />
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground"><User className="h-4 w-4" />
                <input data-testid="input-contributor" maxLength={80} value={name} onChange={(e) => setNm(e.target.value)} placeholder="Anonymous" className="bg-transparent outline-none w-36 text-foreground" /></div>
              <span className="text-[11px] text-muted-foreground hidden sm:inline">Ctrl/Cmd + Enter</span>
              <button data-testid="button-submit-idea" disabled={!content.trim() || submit.isPending} className={`${btnPrimary} ml-auto`}>{submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Submit idea</button>
            </div>
          </form>

          <section>
            <h2 className="font-display text-xl font-bold flex items-baseline gap-2">This stage <span className="text-sm font-mono text-muted-foreground">{stageSubs.length}</span></h2>
            <div className="mt-3 space-y-2">
              {stageSubs.length === 0 && <div className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground text-center" data-testid="state-empty-ideas">No ideas yet for this stage. Start with the assumption you are least sure about.</div>}
              {[...stageSubs].reverse().map((s) => (
                <div key={s.id} className="rise rounded-2xl border bg-card p-4" data-testid={`card-idea-${s.id}`}>
                  <p className="text-[15px] leading-relaxed whitespace-pre-line">{s.content}</p>
                  <div className="mt-2 text-xs text-muted-foreground">{s.contributor || "Anonymous"}{s.participantId === pid && " (you)"} · {timeAgo(s.createdAt)}</div>
                </div>
              ))}
            </div>
          </section>

          {w.stages.map((st, si) => {
            if (si === w.currentStage) return null;
            const subs = room.submissions.filter((s) => s.stage === si);
            if (!subs.length) return null;
            return (
              <details key={si} className="rounded-2xl border bg-card/60 p-4 group" data-testid={`history-stage-${si}`}>
                <summary className="cursor-pointer text-sm font-medium list-none flex justify-between">Stage {si + 1}: {st}<span className="font-mono text-muted-foreground">{subs.length}</span></summary>
                <ul className="mt-3 space-y-2 text-sm">{subs.map((s) => <li key={s.id} className="border-l-2 pl-3"><span className="whitespace-pre-line">{s.content}</span> <span className="text-xs text-muted-foreground">— {s.contributor || "Anonymous"}</span></li>)}</ul>
              </details>
            );
          })}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 self-start">
          <div className="rounded-3xl bg-primary text-primary-foreground p-5">
            <button data-testid="button-facilitate" disabled={facilitate.isPending || room.submissions.length === 0} className={`${btnAccent} w-full py-3`}
              onClick={() => facilitate.mutate({ code, roomId }, { onSuccess: (nw) => { apply(nw); toast({ title: "Facilitator notes updated" }); }, onError: () => toast({ title: "Facilitation failed", description: "Try again.", variant: "destructive" }) })}>
              {facilitate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{facilitate.isPending ? "Reading the room..." : "Run AI Breakout Facilitator"}
            </button>
            {room.submissions.length === 0 && <p className="text-xs opacity-70 mt-2 text-center">Add at least one idea first.</p>}
            {facilitate.isPending && <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-3 rounded bg-primary-foreground/15 animate-pulse" style={{ width: `${90 - i * 18}%` }} />)}</div>}
            {!facilitate.isPending && note && (
              <div className="mt-5 space-y-4 rise" data-testid="panel-facilitation">
                <div className="flex items-center justify-between"><span className="text-xs font-mono uppercase opacity-70">Stage {note.stage + 1} · {timeAgo(note.createdAt)}</span><span className="bg-primary-foreground/90 rounded-full"><SourceBadge source={note.source} /></span></div>
                <p className="text-sm leading-relaxed" data-testid="text-summary">{note.summary}</p>
                <div className="rounded-xl bg-primary-foreground/10 p-3 text-sm"><div className="text-xs font-mono uppercase opacity-70 mb-1">Coaching</div>{note.coaching}</div>
                <div className="space-y-2">{note.questions.slice(0, 2).map((q, i) => <div key={i} className="flex gap-2 text-sm font-medium" data-testid={`text-question-${i}`}><HelpCircle className="h-4 w-4 shrink-0 mt-0.5 text-accent" />{q}</div>)}</div>
                {note.keyPoints.length > 0 && <div><div className="text-xs font-mono uppercase opacity-70 mb-1.5">Key points</div><ul className="space-y-1 text-sm">{note.keyPoints.map((k, i) => <li key={i} className="flex gap-2"><Target className="h-3.5 w-3.5 mt-1 shrink-0 opacity-60" />{k}</li>)}</ul></div>}
              </div>
            )}
            {!facilitate.isPending && !note && room.submissions.length > 0 && <p className="text-sm opacity-70 mt-4">No facilitation yet. Run it to get a summary, coaching and two sharp questions.</p>}
          </div>

          <div className="rounded-3xl border bg-card p-5">
            <h3 className="font-display font-bold">Participation</h3>
            <p className="text-xs text-muted-foreground">Unique contributors across all stages</p>
            <div className="mt-3 space-y-2.5" data-testid="list-participation">
              {counts.length === 0 && <p className="text-sm text-muted-foreground">Nobody has contributed yet.</p>}
              {counts.map((c, i) => (
                <div key={i}>
                  <div className="flex justify-between text-sm"><span>{c.name}{c.me && <span className="text-muted-foreground"> (you)</span>}</span><span className="font-mono">{c.n}</span></div>
                  <div className="h-1.5 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full rounded-full origin-left transition-transform duration-500" style={{ background: color, transform: `scaleX(${c.n / maxN})` }} /></div>
                </div>
              ))}
            </div>
          </div>
          <Link href="/join" className="text-xs text-muted-foreground inline-flex items-center gap-1 hover:text-foreground" data-testid="link-switch-room"><ArrowLeft className="h-3.5 w-3.5" />Switch room</Link>
        </aside>
      </div>
    </Shell>
  );
}
