import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, Sparkles, ArrowLeft, MessageCircleQuestion, Printer, FlaskConical, ArrowRight } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey, useGenerateSynthesis, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Insight, Workshop } from "@workspace/api-client-react";
import { EvidenceList, SimBadge } from "@/components/evidence";
import { STATUS_META } from "@/components/interventions-panel";
import { apiErrorMessage } from "@/components/demo-panel";
import { Shell, Skel, ErrorState, SourceBadge, CopyButton, btnAccent, btnGhost, btnPrimary } from "@/components/shell";
import { usePageTitle, synthesisMarkdown, roomColor, totalSubs, findSubmission, responsesFor, roomName, roomIndex, isSimulated, playbookOf } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

function Section({ n, title, items, tone, roomIdx, w }: { n: string; title: string; items: Insight[]; tone: string; roomIdx: (name: string) => number; w: Workshop }) {
  return (
    <section className="rise" data-testid={`section-${n}`}>
      <div className="flex items-baseline gap-3 border-b pb-2"><span className="font-mono text-sm" style={{ color: tone }}>{n}</span><h2 className="font-display text-2xl font-bold">{title}</h2><span className="ml-auto font-mono text-xs text-muted-foreground">{items.length}</span></div>
      {items.length === 0 ? <p className="py-4 text-sm text-muted-foreground">None identified.</p> : (
        <div className="mt-4 grid md:grid-cols-2 gap-3">
          {items.map((it, i) => (
            <article key={i} className="lift rounded-2xl border bg-card p-5" style={{ borderLeft: `4px solid ${tone}` }}>
              <h3 className="font-semibold text-lg">{it.title}</h3>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{it.description}</p>
              <div className="mt-3 rounded-xl bg-secondary/60 p-3 text-sm"><span className="text-xs font-mono uppercase text-muted-foreground block mb-0.5">Why it matters</span>{it.whyItMatters}</div>
              {it.rooms.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{it.rooms.map((r) => <span key={r} className="inline-flex items-center gap-1.5 text-xs rounded-full border px-2 py-0.5"><span className="h-2 w-2 rounded-full" style={{ background: roomColor(Math.max(0, roomIdx(r))) }} />{r}</span>)}</div>}
              <EvidenceList w={w} refs={it.evidence} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function SynthesisPage() {
  const { code = "" } = useParams();
  const qc = useQueryClient();
  const { toast } = useToast();
  const ws = useGetWorkshop(code, { query: { refetchInterval: 3000, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  usePageTitle(w ? `Synthesis · ${w.title}` : "Synthesis", "Cross-room themes, tensions, blind spots and debrief prompts.");
  const gen = useGenerateSynthesis();
  const run = () => gen.mutate({ code }, {
    onSuccess: (s) => { qc.setQueryData(getGetWorkshopQueryKey(code), (o: typeof w) => (o ? { ...o, synthesis: s } : o)); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); qc.invalidateQueries({ queryKey: getGetWorkshopQueryKey(code) }); toast({ title: "Validation brief ready" }); },
    onError: (e) => toast({ title: "Brief generation failed", description: apiErrorMessage(e, "Try again."), variant: "destructive" }),
  });

  if (ws.isLoading) return <Shell><Skel className="h-32" /><div className="mt-6 space-y-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-48" />)}</div></Shell>;
  if (ws.isError || !w) return <Shell><ErrorState title="Workshop not found" onRetry={() => ws.refetch()} /></Shell>;
  const s = w.synthesis;
  const roomIdx = (name: string) => w.rooms.findIndex((r) => r.name === name);
  const md = s ? synthesisMarkdown(w, s) : "";

  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
      const a = document.createElement("a"); a.href = url; a.download = `breakoutlens-${w.code}-synthesis.md`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: "Markdown downloaded" });
    } catch { toast({ title: "Download failed", variant: "destructive" }); }
  };

  return (
    <Shell crumb={<><Link href={`/workshops/${w.code}`} className="hover:text-foreground">{w.title}</Link> / Synthesis</>}>
      <Link href={`/workshops/${w.code}`} className="text-sm text-muted-foreground inline-flex items-center gap-1 hover:text-foreground" data-testid="link-back-monitor"><ArrowLeft className="h-4 w-4" />Facilitator view</Link>
      <header className="mt-3 no-print-wrap flex flex-wrap items-end gap-4 rise">
        <div className="flex-1 min-w-[260px]">
          <div className="text-xs font-mono uppercase tracking-widest text-accent">Validation brief · cross-room synthesis</div>
          <h1 className="font-display text-4xl font-extrabold mt-1">{w.title}</h1>
          {s && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><SourceBadge source={s.source} /><span>{s.submissionCount} submissions · {new Date(s.generatedAt).toLocaleString()}</span>{s.submissionCount !== totalSubs(w) && <span className="text-accent">{totalSubs(w) - s.submissionCount} new since generated</span>}</div>}
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {s && <button data-testid="button-print" onClick={() => window.print()} className={btnGhost}><Printer className="h-4 w-4" />Print / PDF</button>}
          {s && <CopyButton text={md} label="Copy markdown" testId="button-copy-markdown" className="py-2.5 rounded-xl" />}
          {s && <button data-testid="button-download-markdown" onClick={download} className={btnGhost}><Download className="h-4 w-4" />Download .md</button>}
          <button data-testid="button-generate-synthesis" onClick={run} disabled={gen.isPending || totalSubs(w) === 0} className={btnAccent}>{gen.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{s ? "Regenerate" : "Generate brief"}</button>
        </div>
      </header>

      {gen.isPending && <div className="mt-8 space-y-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-40" />)}</div>}
      {!gen.isPending && !s && (
        <div className="mt-10 rounded-3xl border border-dashed p-10 text-center" data-testid="state-empty-synthesis">
          <h2 className="font-display text-2xl font-bold">No brief yet</h2>
          <p className="text-muted-foreground mt-1">{totalSubs(w) === 0 ? "Rooms need ideas before there is anything to synthesize." : `${totalSubs(w)} ideas are waiting to be read across rooms.`}</p>
          {totalSubs(w) === 0 && <Link href={`/workshops/${w.code}`} className={`${btnPrimary} mt-4`}>Go to monitor</Link>}
        </div>
      )}
      {!gen.isPending && s && (
        <div className="mt-10 space-y-12">
          <Brief w={w} />
          <Section n="01" title="Converging Themes" items={s.themes} tone="hsl(174 52% 34%)" roomIdx={roomIdx} w={w} />
          <Section n="02" title="Tensions & Trade-Offs" items={s.tensions} tone="hsl(12 82% 56%)" roomIdx={roomIdx} w={w} />
          <Section n="03" title="Blind Spots & Gaps (why each matters)" items={s.gaps} tone="hsl(44 90% 46%)" roomIdx={roomIdx} w={w} />
          <section className="rise rounded-3xl bg-primary text-primary-foreground p-6" data-testid="section-04">
            <div className="flex items-baseline gap-3"><span className="font-mono text-sm text-accent">04</span><h2 className="font-display text-2xl font-bold">Recommended Debrief Prompts</h2></div>
            <ol className="mt-4 space-y-3">{s.debriefPrompts.map((p, i) => <li key={i} className="flex gap-3 text-lg"><MessageCircleQuestion className="h-5 w-5 mt-1 shrink-0 text-accent" />{p}</li>)}</ol>
          </section>
        </div>
      )}
    </Shell>
  );
}

function Brief({ w }: { w: Workshop }) {
  const s = w.synthesis!;
  const b = s.validationBrief;
  const ivs = w.interventions ?? [];
  const sim = w.rooms.reduce((a, r) => a + r.submissions.filter(isSimulated).length, 0);
  const lims = [...(b?.limitations ?? [])];
  if (sim) lims.push(`${sim} contribution${sim === 1 ? "" : "s"} came from simulated AI teammates, not real participants.`);
  if (w.context) lims.push("Workshop context was pasted by the organizer and has not been independently verified.");
  const H = ({ n, t, extra }: { n: string; t: string; extra?: string }) => <div className="flex items-baseline gap-3 border-b pb-2"><span className="font-mono text-sm text-accent">{n}</span><h2 className="font-display text-2xl font-bold">{t}</h2>{extra && <span className="ml-auto text-xs text-muted-foreground">{extra}</span>}</div>;
  return (
    <div className="space-y-12">
      {b ? (
        <section className="rise grid lg:grid-cols-[1.3fr_1fr] gap-4" data-testid="section-brief-summary">
          <div className="rounded-3xl bg-primary text-primary-foreground p-6">
            <div className="text-xs font-mono uppercase tracking-widest text-accent">Executive summary</div>
            <p className="mt-2 text-lg leading-relaxed" data-testid="text-executive-summary">{b.executiveSummary}</p>
          </div>
          <div className="rounded-3xl border bg-card p-6">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Evidence assessment</div>
            <p className="mt-2 text-sm leading-relaxed" data-testid="text-evidence-assessment">{b.evidenceAssessment}</p>
          </div>
        </section>
      ) : <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground" data-testid="state-brief-legacy">This report was generated before validation briefs existed. Regenerate to add a summary, experiments and proposal shifts. The synthesis below is unchanged.</p>}

      {(w.successCriteria || w.context) && (
        <section className="rise grid md:grid-cols-2 gap-4" data-testid="section-context">
          {w.successCriteria && <div className="rounded-2xl border bg-card p-5"><div className="text-[10px] font-mono uppercase text-muted-foreground">Success criteria · {playbookOf(w)?.name ?? "workshop"}</div><p className="mt-1 text-sm">{w.successCriteria}</p></div>}
          {w.context && <details className="rounded-2xl border bg-card p-5"><summary className="cursor-pointer text-[10px] font-mono uppercase text-muted-foreground">Organizer context · unverified · {w.context.length} chars</summary><p className="mt-2 whitespace-pre-line text-xs max-h-72 overflow-auto">{w.context}</p></details>}
        </section>
      )}

      {b && (
        <section className="rise" data-testid="section-experiments">
          <H n="A" t="Proposed validation experiments" extra="Owners are proposed roles, not assignments" />
          {b.experiments.length === 0 ? <p className="py-4 text-sm text-muted-foreground">The brief did not propose experiments.</p> : (
            <ol className="mt-4 space-y-3">
              {b.experiments.map((x, i) => (
                <li key={i} className="rounded-2xl border bg-card p-5" data-testid={`card-experiment-${i}`}>
                  <div className="flex items-start gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><FlaskConical className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1"><h3 className="font-semibold text-lg">{x.title}</h3><p className="text-sm mt-0.5"><span className="text-muted-foreground">Hypothesis: </span>{x.hypothesis}</p></div></div>
                  <dl className="mt-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-2 text-sm">
                    {[["Method", x.method], ["Proposed owner", x.owner], ["Timeframe", x.timeframe], ["Success metric", x.successMetric], ["Risk", x.risk]].map(([k, v]) => <div key={k} className="rounded-xl bg-secondary/60 p-2.5"><dt className="text-[10px] font-mono uppercase text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}
                  </dl>
                  <EvidenceList w={w} refs={x.evidence} />
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {b && b.shifts.length > 0 && (
        <section className="rise" data-testid="section-shifts">
          <H n="B" t="How proposals shifted" />
          <div className="mt-4 space-y-3">
            {b.shifts.map((sh, i) => {
              const before = findSubmission(w, sh.beforeSubmissionId)?.submission, after = findSubmission(w, sh.afterSubmissionId)?.submission;
              const iv = sh.interventionId ? ivs.find((x) => x.id === sh.interventionId) : undefined;
              const c = roomColor(roomIndex(w, sh.roomId));
              return (
                <article key={i} className="rounded-2xl border bg-card p-5" style={{ borderLeft: `4px solid ${c}` }} data-testid={`card-shift-${i}`}>
                  <div className="font-semibold">{roomName(w, sh.roomId)}</div>
                  <p className="text-sm text-muted-foreground">{sh.description}</p>
                  <div className="mt-3 grid md:grid-cols-[1fr_auto_1fr] gap-2 items-stretch text-sm">
                    <div className="rounded-xl bg-secondary/60 p-3"><div className="text-[10px] font-mono uppercase text-muted-foreground">Before · stage {before ? before.stage + 1 : "?"}</div>{before ? before.content : <span className="text-muted-foreground">Source submission not found.</span>}</div>
                    <ArrowRight className="h-5 w-5 self-center justify-self-center text-accent" />
                    <div className="rounded-xl border-2 border-accent/30 p-3"><div className="text-[10px] font-mono uppercase text-muted-foreground">After · stage {after ? after.stage + 1 : "?"}</div>{after ? after.content : <span className="text-muted-foreground">Source submission not found.</span>}</div>
                  </div>
                  {iv && <p className="mt-2 text-xs text-muted-foreground">Prompted by targeted question: "{iv.question}"</p>}
                  <EvidenceList w={w} label="Sources" refs={[{ submissionId: sh.beforeSubmissionId, roomId: sh.roomId, quote: before?.content.slice(0, 120) ?? "" }, { submissionId: sh.afterSubmissionId, roomId: sh.roomId, quote: after?.content.slice(0, 120) ?? "" }]} />
                </article>
              );
            })}
          </div>
        </section>
      )}

      {ivs.length > 0 && (
        <section className="rise" data-testid="section-interventions">
          <H n="C" t="Targeted questions & follow-through" extra="Statuses are facilitator assessments, not AI verification" />
          <div className="mt-4 grid md:grid-cols-2 gap-3">
            {ivs.map((iv) => {
              const rs = responsesFor(w, iv.id); const m = STATUS_META[iv.status];
              return (
                <article key={iv.id} className="rounded-2xl border bg-card p-5" data-testid={`card-brief-intervention-${iv.id}`}>
                  <span className="text-[10px] font-mono uppercase rounded-full px-2 py-0.5" style={{ background: `hsl(${m.color} / .12)`, color: `hsl(${m.color})` }}>{m.label}</span>
                  <p className="mt-2 font-medium">{iv.question}</p>
                  <p className="text-xs text-muted-foreground">Sent to {iv.roomIds.map((r) => roomName(w, r)).join(", ")} · stage {iv.stage + 1}</p>
                  {iv.reviewNote && <p className="mt-2 rounded-xl bg-secondary/60 p-2.5 text-sm"><span className="block text-[10px] font-mono uppercase text-muted-foreground">Facilitator note</span>{iv.reviewNote}</p>}
                  <ul className="mt-3 space-y-1.5 text-sm">{rs.length === 0 ? <li className="text-muted-foreground">No linked replies.</li> : rs.map(({ room, submission: x }) => <li key={x.id} className="border-l-2 pl-2.5" style={{ borderColor: roomColor(roomIndex(w, room.id)) }}>{x.content}<div className="flex items-center gap-2 text-xs text-muted-foreground">{room.name} · {x.contributor || "Anonymous"}{isSimulated(x) && <SimBadge />}</div></li>)}</ul>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="rise" data-testid="section-coverage">
        <H n="D" t="Coverage" />
        <div className="mt-4 overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left"><th className="p-3 font-medium">Room</th>{w.stages.map((st, i) => <th key={i} className="p-3 font-medium">{i + 1}. {st}</th>)}<th className="p-3 font-medium">Simulated</th></tr></thead>
            <tbody>{w.rooms.map((r, i) => <tr key={r.id} className="border-b last:border-0"><td className="p-3"><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: roomColor(i) }} />{r.name}</span></td>{w.stages.map((_, si) => { const n = r.submissions.filter((x) => x.stage === si).length; return <td key={si} className={`p-3 font-mono ${n === 0 ? "text-muted-foreground/60" : ""}`}>{n}</td>; })}<td className="p-3 font-mono text-muted-foreground">{r.submissions.filter(isSimulated).length}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      {lims.length > 0 && (
        <section className="rise rounded-2xl border border-dashed p-5" data-testid="section-limitations">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Limitations</div>
          <ul className="mt-2 list-disc pl-5 space-y-1 text-sm">{lims.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
