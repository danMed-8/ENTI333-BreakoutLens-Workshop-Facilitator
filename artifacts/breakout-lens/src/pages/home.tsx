import { useState,useEffect } from "react";
import { PasswordReveal, type Reveal } from "@/components/room-security";
import { useAccount, activeOrgs } from "@/lib/auth";
import type { Workshop } from "@workspace/api-client-react";
import { Library } from "@/components/library";
import { OrgSelect, TagInput, invalidateKnowledge } from "@/components/session-meta";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Minus, Plus, X, Loader2, History, ChevronDown, SlidersHorizontal, Mic, Sparkles, FileText } from "lucide-react";
import { useCreateWorkshop, useLoadSampleWorkshop, useLoadVentureSample, useCreateDemoWorkshop } from "@workspace/api-client-react";
import type { WorkshopInputReportFormat } from "@workspace/api-client-react";
import { Shell, btnPrimary, btnAccent, btnGhost, field } from "@/components/shell";
import { PERSONAS, PLAYBOOKS, GENERAL_PERSONA, REPORT_FORMATS, TOPIC_EXAMPLES, usePageTitle, getLastContext, setLastContext, roomColor } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/components/demo-panel";

const OPEN = PLAYBOOKS.findIndex((p) => p.id === "open-workshop");

export default function Home() {
  usePageTitle("Sessions", "A calm workshop companion: it listens to each room, coaches when asked, and turns many rooms into one useful summary.");
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const initialOrg = new URLSearchParams(useSearch()).get("org") ?? "";
  const [libOrg, setLibOrgState] = useState(initialOrg);
  const account = useAccount();
  const ownActive = activeOrgs(account.data?.organizations);
  const [orgId, setOrgId] = useState<string | null>(null);
  useEffect(() => { if (orgId && ownActive.some((o) => o.id === orgId)) return; const pick = ownActive.find((o) => o.id === initialOrg) ?? ownActive[0]; setOrgId(pick?.id ?? null); }, [ownActive.map((o) => o.id).join(",")]); // eslint-disable-line
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const setLibOrg = (o: string) => { setLibOrgState(o); if (o && ownActive.some((x) => x.id === o)) setOrgId(o); nav(o ? `/dashboard?org=${encodeURIComponent(o)}` : "/dashboard", { replace: true }); };
  const create = useCreateWorkshop();
  const sample = useLoadSampleWorkshop();
  const venture = useLoadVentureSample();
  const demoCreate = useCreateDemoWorkshop();
  const last = getLastContext();
  const [,refreshContext]=useState(0);
  useEffect(()=>{
    const changed=()=>refreshContext(v=>v+1);
    window.addEventListener("bl-context-changed",changed);
    return ()=>window.removeEventListener("bl-context-changed",changed);
  },[]);

  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [rooms, setRooms] = useState(3);
  const [format, setFormat] = useState<WorkshopInputReportFormat>("auto");
  const [pb, setPb] = useState(OPEN);
  const [persona, setPersona] = useState(GENERAL_PERSONA);
  const [stages, setStages] = useState<string[]>(PLAYBOOKS[OPEN].stages);
  const [context, setContext] = useState("");
  const [goal, setGoal] = useState("");
  const [code, setCode] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const derivedTitle = title.trim() || topic.trim().split(/[.?!\n]/)[0].slice(0, 80).trim();
  const valid = !!orgId && !!topic.trim() && !!derivedTitle && persona.trim() && stages.length > 0 && stages.every((s) => s.trim());
  const choosePb = (i: number) => { setPb(i); setStages(PLAYBOOKS[i].stages); setPersona(i === OPEN ? GENERAL_PERSONA : PLAYBOOKS[i].persona); };

  const done = (full: Workshop) => {
    // Passwords are returned once: keep them only in component state, never in caches, storage or the URL.
    const { initialRoomPasswords, ...w } = full;
    create.reset(); sample.reset(); venture.reset(); demoCreate.reset();
    invalidateKnowledge(qc);
    setLastContext({ code: w.code, role: "facilitator", title: w.title });
    if (initialRoomPasswords?.length) { setReveal({ code: w.code, title: w.title, rooms: initialRoomPasswords.map((p) => ({ ...p, name: w.rooms.find((r) => r.id === p.roomId)?.name ?? p.roomId })) }); return; }
    nav(`/workshops/${w.code}`);
  };
  const fail = (what: string) => (e: unknown) => toast({ title: `Could not ${what}`, description: apiErrorMessage(e, "The server did not accept the request. Try again."), variant: "destructive" });
  const submit = () => {
    if (!valid) return;
    setCreateError(null);
    create.mutate({ data: { title: derivedTitle, topic: topic.trim(), persona: persona.trim(), roomCount: rooms, stages: stages.map((s) => s.trim()), playbook: PLAYBOOKS[pb].id, reportFormat: format, context: context.trim() || undefined, successCriteria: goal.trim() || undefined, organizationId: orgId, tags, status: "active" } }, { onSuccess: done, onError: (error) => {
      setCreateError(apiErrorMessage(error, "The session could not be started. Please try again."));
      fail("start the session")(error);
    } });
  };

  return (
    <Shell>
      <div className="mx-auto max-w-5xl grid lg:grid-cols-[1.25fr_1fr] gap-10">
        <section className="rise">
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold leading-[1.02]">Let the rooms talk.<br /><span className="text-accent">We'll keep the thread.</span></h1>
          <p className="mt-3 text-muted-foreground max-w-lg">One shared microphone per room. A coach when you ask for one. A summary shaped to what your session was for.</p>

          <form className="mt-7 rounded-3xl border bg-card p-5 sm:p-6 space-y-5 shadow-[0_20px_60px_-34px_hsl(222_52%_20%/0.4)]" onSubmit={(e) => { e.preventDefault(); submit(); }} data-testid="form-create">
            <label className="block">
              <span className="text-sm font-semibold">What will the rooms discuss?</span>
              <textarea data-testid="input-topic" maxLength={4000} rows={3} className={`${field} mt-1.5 resize-none text-base`} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Any topic or question, in your own words." />
            </label>
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground" data-testid="toggle-topic-examples">Need an example?</summary>
              <div className="mt-2 flex flex-wrap gap-1.5">{TOPIC_EXAMPLES.map((t, i) => <button type="button" key={i} data-testid={`button-example-topic-${i}`} onClick={() => setTopic(t)} className="press rounded-full border px-3 py-1 text-left hover:bg-secondary">{t}</button>)}</div>
            </details>
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">Session name <span className="opacity-70">(optional)</span></span>
              <input data-testid="input-title" maxLength={160} className={`${field} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={derivedTitle || "Taken from the topic if left blank"} />
            </label>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">Rooms</div>
                <div className="flex gap-1 mt-1">{Array.from({ length: rooms }).map((_, i) => <span key={i} className="h-2 w-5 rounded-full" style={{ background: roomColor(i) }} />)}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Fewer rooms" data-testid="button-rooms-minus" className="press h-10 w-10 grid place-items-center rounded-xl border bg-card disabled:opacity-40" disabled={rooms <= 2} onClick={() => setRooms(rooms - 1)}><Minus className="h-4 w-4" /></button>
                <span className="font-mono w-6 text-center text-lg" data-testid="text-room-count">{rooms}</span>
                <button type="button" aria-label="More rooms" data-testid="button-rooms-plus" className="press h-10 w-10 grid place-items-center rounded-xl border bg-card disabled:opacity-40" disabled={rooms >= 6} onClick={() => setRooms(rooms + 1)}><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <label className="block">
              <span className="text-sm font-semibold">Organization</span>
              <div className="mt-1.5"><OrgSelect value={orgId} onChange={setOrgId} testId="select-create-organization" /></div>
            </label>
            <div>
              <div className="text-sm font-semibold">What should the summary be?</div>
              <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup">
                {REPORT_FORMATS.map((f) => (
                  <button type="button" role="radio" aria-checked={format === f.id} key={f.id} data-testid={`button-format-${f.id}`} onClick={() => setFormat(f.id)} title={f.hint}
                    className={`press rounded-full border px-3 py-1.5 text-xs transition-colors ${format === f.id ? "bg-primary text-primary-foreground border-primary" : "hover:bg-secondary"}`}>{f.label}</button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{REPORT_FORMATS.find((f) => f.id === format)?.hint}</p>
            </div>

            {createError && <div role="alert" data-testid="error-create-workshop" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <p>{createError}</p>
              <p className="mt-1 text-xs">Your form has been kept. Check the session library below before retrying in case the session was saved.</p>
            </div>}
            <details className="group rounded-2xl bg-secondary/50 px-4 py-3" data-testid="details-customize">
              <summary className="cursor-pointer list-none flex items-center gap-2 text-sm font-medium"><SlidersHorizontal className="h-4 w-4" />Customize goal, coach, stages and tags<ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" /></summary>
              <div className="mt-4 space-y-4">
                <label className="block"><span className="text-xs font-medium text-muted-foreground">Goal (optional)</span>
                  <textarea data-testid="input-success-criteria" maxLength={2000} rows={2} className={`${field} mt-1 resize-none`} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should each room leave with?" /></label>
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Structure</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">{PLAYBOOKS.map((p, i) => <button type="button" key={p.id} data-testid={`button-playbook-${p.id}`} onClick={() => choosePb(i)} title={p.blurb} className={`press rounded-full border px-3 py-1 text-xs ${pb === i ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`}>{p.name}</button>)}</div>
                </div>
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Coach persona</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <button type="button" data-testid="button-persona-general" onClick={() => setPersona(GENERAL_PERSONA)} className={`press rounded-full border px-3 py-1 text-xs ${persona === GENERAL_PERSONA ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`}>General expert-informed</button>
                    {PERSONAS.map((p, i) => <button type="button" key={p.name} data-testid={`button-persona-${i}`} onClick={() => setPersona(p.text)} className={`press rounded-full border px-3 py-1 text-xs ${persona === p.text ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`}>{p.name}</button>)}
                  </div>
                  <textarea data-testid="input-persona" maxLength={2000} rows={3} className={`${field} mt-2 resize-none text-xs`} value={persona} onChange={(e) => setPersona(e.target.value)} />
                  <p className="text-[11px] text-muted-foreground mt-1">The coach draws on general expertise. It is not a certified professional.</p>
                </div>
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Stages</span>
                  <div className="mt-1 space-y-1.5">
                    {stages.map((s, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="font-mono text-xs w-5 text-muted-foreground">{i + 1}.</span>
                        <input data-testid={`input-stage-${i}`} maxLength={150} className={`${field} py-2`} value={s} onChange={(e) => setStages(stages.map((x, j) => (j === i ? e.target.value : x)))} />
                        <button type="button" aria-label="Remove stage" data-testid={`button-remove-stage-${i}`} disabled={stages.length <= 1} onClick={() => setStages(stages.filter((_, j) => j !== i))} className="press p-2 rounded-lg hover:bg-card disabled:opacity-30"><X className="h-4 w-4" /></button>
                      </div>
                    ))}
                  </div>
                  {stages.length < 10 && <button type="button" data-testid="button-add-stage" onClick={() => setStages([...stages, ""])} className="mt-2 text-xs text-accent font-medium inline-flex items-center gap-1 hover:underline"><Plus className="h-3.5 w-3.5" />Add stage</button>}
                </div>
                <div><span className="text-xs font-medium text-muted-foreground">Tags</span><div className="mt-1"><TagInput tags={tags} onChange={setTags} /></div></div>
                <label className="block"><span className="text-xs font-medium text-muted-foreground flex justify-between">Background material (optional)<span className="font-mono">{context.length}/12000</span></span>
                  <textarea data-testid="input-context" maxLength={12000} rows={3} className={`${field} mt-1 resize-y text-xs`} value={context} onChange={(e) => setContext(e.target.value)} placeholder="Paste notes, a brief or an excerpt. Treated as unverified organizer material." /></label>
              </div>
            </details>

            <button data-testid="button-create-workshop" type="submit" disabled={!valid || create.isPending} className={`${btnPrimary} w-full py-3.5 text-base`}>
              {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}Start session
            </button>
          </form>
        </section>

        <aside className="rise space-y-6 lg:pt-2" style={{ animationDelay: "80ms" }}>
          <form className="rounded-3xl bg-primary text-primary-foreground p-5" onSubmit={(e) => { e.preventDefault(); if (code.trim()) nav(`/join?code=${encodeURIComponent(code.trim().toUpperCase())}`); }}>
            <div className="flex items-center gap-2 font-display text-lg font-bold"><Mic className="h-4 w-4 text-accent" />Join a room</div>
            <p className="text-sm opacity-75 mt-0.5">Enter the code your facilitator shared.</p>
            <div className="mt-3 flex gap-2">
              <input data-testid="input-quick-code" aria-label="Session code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7Q2XM" className={`${field} font-mono tracking-widest uppercase text-foreground`} />
              <button data-testid="button-quick-join" aria-label="Join" className={btnAccent} disabled={!code.trim()}><ArrowRight className="h-4 w-4" /></button>
            </div>
          </form>

          {last && (
            <Link href={last.role === "participant" && last.roomId ? `/workshops/${last.code}/rooms/${last.roomId}` : `/workshops/${last.code}`} data-testid="link-resume" className="lift flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3 text-sm">
              <History className="h-4 w-4 text-muted-foreground" />
              <span className="min-w-0 truncate">Resume <b>{last.title ?? last.code}</b> <span className="text-muted-foreground">as {last.role === "participant" ? "room" : "host"}</span></span>
              <ArrowRight className="h-4 w-4 ml-auto shrink-0" />
            </Link>
          )}

          <details className="group rounded-2xl border bg-card/60 p-4" data-testid="details-examples">
            <summary className="cursor-pointer list-none flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4 text-accent" />Examples and rehearsal<ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" /></summary>
            <p className="mt-2 text-xs text-muted-foreground">Prefilled sessions for trying things out, created in your first active organization. Not required for your own topic.</p>
            <div className="mt-3 space-y-2">
              <button data-testid="button-start-live-demo" disabled={demoCreate.isPending || ownActive.length === 0} onClick={() => demoCreate.mutate(undefined, { onSuccess: done, onError: fail("start the rehearsal") })} className={`${btnGhost} w-full justify-start`}>
                {demoCreate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Rehearse with simulated participants
              </button>
              <button data-testid="button-load-venture-sample" disabled={venture.isPending || ownActive.length === 0} onClick={() => venture.mutate(undefined, { onSuccess: done, onError: fail("load the venture sample") })} className={`${btnGhost} w-full justify-start`}>
                {venture.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}Sample: startup validation lab
              </button>
              <button data-testid="button-load-sample" disabled={sample.isPending || ownActive.length === 0} onClick={() => sample.mutate(undefined, { onSuccess: done, onError: fail("load the campus sample") })} className={`${btnGhost} w-full justify-start`}>
                {sample.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}Sample: campus mobility workshop
              </button>
            </div>
          </details>
        </aside>
      </div>
      <div className="mx-auto max-w-5xl"><Library org={libOrg} setOrg={setLibOrg} /></div>
      {reveal && <PasswordReveal reveal={reveal} onOpen={() => { const c = reveal.code; setReveal(null); nav(`/workshops/${c}`); }} />}
    </Shell>
  );
}
