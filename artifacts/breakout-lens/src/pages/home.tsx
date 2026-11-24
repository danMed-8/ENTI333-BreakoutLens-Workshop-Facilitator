import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Rocket, FileText, Minus, Plus, X, Users, Layers, Loader2, History, Sparkles } from "lucide-react";
import { useListWorkshops, getListWorkshopsQueryKey, useCreateWorkshop, useLoadSampleWorkshop, useLoadVentureSample, useCreateDemoWorkshop, useHealthCheck } from "@workspace/api-client-react";
import { Shell, Skel, btnPrimary, btnAccent, btnGhost, field, LensMark } from "@/components/shell";
import { PERSONAS, PLAYBOOKS, usePageTitle, timeAgo, totalSubs, getLastContext, setLastContext, roomColor } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/components/demo-panel";

export default function Home() {
  usePageTitle("Workshop dashboard", "Run breakout workshops where AI facilitation challenges assumptions and synthesizes overlooked perspectives across rooms.");
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const list = useListWorkshops();
  const health = useHealthCheck();
  const create = useCreateWorkshop();
  const sample = useLoadSampleWorkshop();
  const venture = useLoadVentureSample();
  const demoCreate = useCreateDemoWorkshop();
  const last = getLastContext();

  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [pb, setPb] = useState(0);
  const [preset, setPreset] = useState(-1);
  const [persona, setPersona] = useState(PLAYBOOKS[0].persona);
  const [rooms, setRooms] = useState(3);
  const [stages, setStages] = useState<string[]>(PLAYBOOKS[0].stages);
  const [context, setContext] = useState("");
  const [criteria, setCriteria] = useState("");
  const choosePb = (i: number) => { setPb(i); setPersona(PLAYBOOKS[i].persona); setStages(PLAYBOOKS[i].stages); setPreset(-1); };
  const [code, setCode] = useState("");

  const valid = title.trim() && topic.trim() && persona.trim() && stages.every((s) => s.trim()) && stages.length > 0;

  const done = (w: { code: string; title: string }) => {
    qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() });
    setLastContext({ code: w.code, role: "facilitator", title: w.title });
    nav(`/workshops/${w.code}`);
  };
  const fail = (what: string) => (e: unknown) => toast({ title: `Could not ${what}`, description: apiErrorMessage(e, "The server did not accept the request. Try again."), variant: "destructive" });

  return (
    <Shell>
      <div className="grid lg:grid-cols-[1.35fr_1fr] gap-8">
        <section className="rise">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className={`h-2 w-2 rounded-full ${health.isError ? "bg-destructive" : "bg-[hsl(174_52%_34%)] pulse-dot"}`} />
            {health.isError ? "API unreachable" : health.data ? "Live" : "Connecting"}
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold mt-3 leading-[1.02]">A mentor's eye in every room.<br /><span className="text-accent">Evidence for every claim.</span></h1>
          <p className="mt-3 text-muted-foreground max-w-xl">For venture programmes and accelerators running more teams than mentors. BreakoutLens coaches each room, finds the gaps, unsupported claims and tensions across them, lets you send a targeted question to exactly the teams who need it, and ends with an evidence-linked validation brief.</p>

          <div className="mt-6 grid sm:grid-cols-2 gap-3">
            <button data-testid="button-load-venture-sample" disabled={venture.isPending} onClick={() => venture.mutate(undefined, { onSuccess: done, onError: fail("load the venture sample") })}
              className="lift press text-left rounded-2xl p-5 bg-primary text-primary-foreground relative overflow-hidden">
              <div className="absolute -right-6 -bottom-6 opacity-30"><LensMark size={110} /></div>
              {venture.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Rocket className="h-5 w-5" />}
              <div className="font-display text-xl font-bold mt-3">Load venture sample</div>
              <div className="text-sm opacity-75 mt-1">Startup teams mid-workshop, ideas already on the board. Scan right away.</div>
            </button>
            <form className="rounded-2xl p-5 border bg-card" onSubmit={(e) => { e.preventDefault(); if (code.trim()) nav(`/join?code=${encodeURIComponent(code.trim().toUpperCase())}`); }}>
              <Users className="h-5 w-5 text-accent" />
              <div className="font-display text-xl font-bold mt-3">Join with a code</div>
              <div className="mt-3 flex gap-2">
                <input data-testid="input-quick-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. K7Q2XM" className={`${field} font-mono tracking-widest uppercase`} />
                <button data-testid="button-quick-join" className={btnAccent} disabled={!code.trim()}><ArrowRight className="h-4 w-4" /></button>
              </div>
            </form>
          </div>

          <button data-testid="button-start-live-demo" disabled={demoCreate.isPending} onClick={() => demoCreate.mutate(undefined, { onSuccess: done, onError: (e) => toast({ title: "Could not start the live AI demo", description: apiErrorMessage(e, "The server did not accept the request."), variant: "destructive" }) })}
            className="mt-3 lift press w-full text-left rounded-2xl p-5 border-2 border-accent/40 bg-accent/5 flex items-center gap-4">
            <span className="h-11 w-11 shrink-0 grid place-items-center rounded-xl bg-accent text-accent-foreground">{demoCreate.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-bold">Start live AI demo</span>
              <span className="block text-sm text-muted-foreground">An empty venture workshop: three teams, six simulated teammates. You guide each step: get ideas, scan, send a question, collect replies, advance, brief. Each round is one live AI call and uses credits.</span>
            </span>
            <ArrowRight className="h-5 w-5 text-accent" />
          </button>

          <button data-testid="button-load-sample" disabled={sample.isPending} onClick={() => sample.mutate(undefined, { onSuccess: done, onError: fail("load the campus sample") })} className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            {sample.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}Legacy: load the campus mobility sample workshop
          </button>

          {last && (
            <Link href={last.role === "participant" && last.roomId ? `/workshops/${last.code}/rooms/${last.roomId}` : `/workshops/${last.code}`} data-testid="link-resume"
              className="mt-3 lift flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3 text-sm">
              <History className="h-4 w-4 text-muted-foreground" />
              <span>Resume as {last.role} in <b>{last.title ?? last.code}</b> <span className="font-mono text-muted-foreground">{last.code}</span></span>
              <ArrowRight className="h-4 w-4 ml-auto" />
            </Link>
          )}

          <div className="mt-10 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold">Recent workshops</h2>
            <span className="text-xs text-muted-foreground font-mono">{list.data?.length ?? 0} saved</span>
          </div>
          <div className="mt-4 space-y-2.5">
            {list.isLoading && [0, 1, 2].map((i) => <Skel key={i} className="h-20" />)}
            {list.isError && <div className="rounded-2xl border p-5 text-sm flex items-center justify-between">Could not load workshops.<button className={btnGhost} onClick={() => list.refetch()} data-testid="button-retry-list">Retry</button></div>}
            {list.data?.length === 0 && (
              <div className="rounded-2xl border border-dashed p-8 text-center" data-testid="state-empty-workshops">
                <div className="mx-auto w-fit opacity-50"><LensMark size={40} /></div>
                <p className="mt-3 font-medium">No workshops yet</p>
                <p className="text-sm text-muted-foreground">Create one, load the venture sample, or start the guided live demo.</p>
              </div>
            )}
            {[...(list.data ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((w, i) => (
              <Link key={w.id} href={`/workshops/${w.code}`} data-testid={`card-workshop-${w.code}`} style={{ animationDelay: `${i * 40}ms` }}
                className="rise lift group flex items-center gap-4 rounded-2xl border bg-card p-4">
                <div className="flex -space-x-1.5">{w.rooms.slice(0, 6).map((r, j) => <span key={r.id} className="h-3 w-3 rounded-full ring-2 ring-card" style={{ background: roomColor(j) }} />)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{w.title}</div>
                  <div className="text-xs text-muted-foreground truncate">{w.stages[w.currentStage]} · stage {w.currentStage + 1}/{w.stages.length} · {totalSubs(w)} ideas · {timeAgo(w.updatedAt)}</div>
                </div>
                {w.synthesis && <span className="hidden sm:inline text-[11px] font-mono uppercase rounded-full bg-accent/10 text-accent px-2 py-0.5">Synthesized</span>}
                <span className="font-mono text-sm tracking-widest">{w.code}</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
              </Link>
            ))}
          </div>
        </section>

        <section className="rise lg:sticky lg:top-20 self-start rounded-3xl border bg-card p-6 shadow-[0_20px_60px_-30px_hsl(222_52%_20%/0.35)]" style={{ animationDelay: "80ms" }}>
          <h2 className="font-display text-2xl font-bold">New workshop</h2>
          <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); if (!valid) return; create.mutate({ data: { title: title.trim(), topic: topic.trim(), persona: persona.trim(), roomCount: rooms, stages: stages.map((s) => s.trim()), playbook: PLAYBOOKS[pb].id, context: context.trim() || undefined, successCriteria: criteria.trim() || undefined } }, { onSuccess: done, onError: fail("create the workshop") }); }}>
            <div>
              <span className="text-xs font-medium text-muted-foreground">Playbook</span>
              <div className="mt-1 grid gap-1.5">
                {PLAYBOOKS.map((p, i) => (
                  <button type="button" key={p.id} data-testid={`button-playbook-${p.id}`} onClick={() => choosePb(i)}
                    className={`press rounded-xl border px-3 py-2 text-left transition-colors ${pb === i ? "border-accent bg-accent/5 ring-2 ring-accent/20" : "hover:bg-secondary"}`}>
                    <div className="text-sm font-semibold">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.blurb}</div>
                  </button>
                ))}
              </div>
            </div>
            <label className="block"><span className="text-xs font-medium text-muted-foreground">Title</span>
              <input data-testid="input-title" maxLength={160} className={`${field} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Spring Cohort — Week 3 Validation Lab" /></label>
            <label className="block"><span className="text-xs font-medium text-muted-foreground">Topic or prompt</span>
              <textarea data-testid="input-topic" maxLength={4000} rows={3} className={`${field} mt-1 resize-none`} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={PLAYBOOKS[pb].topicHint} /></label>
            <label className="block"><span className="text-xs font-medium text-muted-foreground">Success criteria (optional)</span>
              <textarea data-testid="input-success-criteria" maxLength={2000} rows={2} className={`${field} mt-1 resize-none`} value={criteria} onChange={(e) => setCriteria(e.target.value)} placeholder={PLAYBOOKS[pb].criteriaHint} /></label>
            <label className="block"><span className="text-xs font-medium text-muted-foreground flex justify-between">Context material (optional)<span className="font-mono">{context.length}/12000</span></span>
              <textarea data-testid="input-context" maxLength={12000} rows={3} className={`${field} mt-1 resize-y text-xs`} value={context} onChange={(e) => setContext(e.target.value)} placeholder="Paste a case excerpt, market notes or programme brief. Treated as unverified organizer material, not research." /></label>
            <div>
              <span className="text-xs font-medium text-muted-foreground">Expert persona <span className="opacity-70">· {preset === -1 ? `${PLAYBOOKS[pb].name} default` : "custom"}</span></span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {[...PERSONAS.map((p) => p.name), "Custom"].map((n, i) => (
                  <button type="button" key={n} data-testid={`button-persona-${i}`} onClick={() => { setPreset(i); if (i < PERSONAS.length) setPersona(PERSONAS[i].text); }}
                    className={`press rounded-full border px-3 py-1 text-xs transition-colors ${preset === i ? "bg-primary text-primary-foreground border-primary" : "hover:bg-secondary"}`}>{n}</button>
                ))}
              </div>
              <textarea data-testid="input-persona" maxLength={2000} rows={3} className={`${field} mt-2 resize-none text-xs`} value={persona} onChange={(e) => { setPersona(e.target.value); setPreset(PERSONAS.length); }} />
            </div>
            <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-4 py-3">
              <div><div className="text-sm font-medium">Breakout rooms</div><div className="flex gap-1 mt-1">{Array.from({ length: rooms }).map((_, i) => <span key={i} className="h-2 w-5 rounded-full" style={{ background: roomColor(i) }} />)}</div></div>
              <div className="flex items-center gap-2">
                <button type="button" data-testid="button-rooms-minus" className="press h-8 w-8 grid place-items-center rounded-lg border bg-card disabled:opacity-40" disabled={rooms <= 2} onClick={() => setRooms(rooms - 1)}><Minus className="h-4 w-4" /></button>
                <span className="font-mono w-5 text-center" data-testid="text-room-count">{rooms}</span>
                <button type="button" data-testid="button-rooms-plus" className="press h-8 w-8 grid place-items-center rounded-lg border bg-card disabled:opacity-40" disabled={rooms >= 6} onClick={() => setRooms(rooms + 1)}><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Layers className="h-3.5 w-3.5" />Stages</span>
              <div className="mt-1 space-y-1.5">
                {stages.map((s, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="font-mono text-xs w-5 text-muted-foreground">{i + 1}.</span>
                    <input data-testid={`input-stage-${i}`} maxLength={150} className={`${field} py-2`} value={s} onChange={(e) => setStages(stages.map((x, j) => (j === i ? e.target.value : x)))} />
                    <button type="button" data-testid={`button-remove-stage-${i}`} disabled={stages.length <= 1} onClick={() => setStages(stages.filter((_, j) => j !== i))} className="press p-1.5 rounded-lg hover:bg-secondary disabled:opacity-30"><X className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
              {stages.length < 10 && <button type="button" data-testid="button-add-stage" onClick={() => setStages([...stages, ""])} className="mt-2 text-xs text-accent font-medium inline-flex items-center gap-1 hover:underline"><Plus className="h-3.5 w-3.5" />Add stage</button>}
            </div>
            <button data-testid="button-create-workshop" type="submit" disabled={!valid || create.isPending} className={`${btnPrimary} w-full py-3`}>
              {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Create workshop
            </button>
          </form>
        </section>
      </div>
    </Shell>
  );
}
