import { useEffect } from "react";
import { Flowchart } from "@/components/flowchart";
import { Link, useParams, useSearch, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateKnowledge } from "@/components/session-meta";
import { Download, Loader2, Sparkles, MessageCircleQuestion, Printer, ArrowRight, ChevronDown, RefreshCw, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useGetWorkshop, getGetWorkshopQueryKey, useGenerateWorkshopOutput } from "@workspace/api-client-react";
import type { Insight, Workshop, Synthesis, SavedOutput, OutputDocument, OutputFormat } from "@workspace/api-client-react";
import { EvidenceToggle, EvidenceList, SimBadge } from "@/components/evidence";
import { STATUS_META } from "@/components/interventions-panel";
import { apiErrorMessage } from "@/components/demo-panel";
import { Shell, Skel, SourceBadge, CopyButton, btnAccent, btnGhost, btnPrimary } from "@/components/shell";
import { WorkshopNav } from "@/components/workshop-nav";
import { usePageTitle, synthesisMarkdown, roomColor, totalSubs, findSubmission, responsesFor, roomName, roomIndex, isSimulated, formatLabel, OUTPUT_FORMATS, outputLabel, isOutputFormat, outputMarkdown, downloadText } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";
import { AccessState, retryPolicy, recoveryInterval, terminalAccessError, RecoveryBanner } from "@/lib/auth";

function More({ title, count, children, id }: { title: string; count?: number; children: ReactNode; id: string }) {
  return (
    <details className="group rounded-2xl border bg-card px-5 py-4" data-testid={`details-${id}`}>
      <summary className="cursor-pointer list-none flex items-center gap-2 font-medium">{title}{count != null && <span className="font-mono text-xs text-muted-foreground">{count}</span>}<ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" /></summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}

function Insights({ items, tone, w }: { items: Insight[]; tone: string; w: Workshop }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">None identified.</p>;
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <article key={i} className="border-l-4 pl-4" style={{ borderColor: tone }}>
          <h4 className="font-semibold">{it.title}</h4>
          <p className="text-sm text-muted-foreground mt-0.5">{it.description}</p>
          <p className="text-sm mt-1"><span className="text-muted-foreground">Why it matters: </span>{it.whyItMatters}</p>
          {it.rooms.length > 0 && <p className="text-xs text-muted-foreground mt-1">Rooms: {it.rooms.join(", ")}</p>}
          <EvidenceToggle w={w} refs={it.evidence} />
        </article>
      ))}
    </div>
  );
}

function AdaptiveBody({ w, s }: { w: Workshop; s: Synthesis }) {
  const rp = s.report;
  const b = rp ? undefined : s.validationBrief;
  const ivs = w.interventions ?? [];
  const sim = w.rooms.reduce((a, r) => a + r.submissions.filter(isSimulated).length, 0);
  const lims = [...(rp ? rp.limitations : b?.limitations ?? [])];
  if (sim) lims.push(`${sim} contribution${sim === 1 ? "" : "s"} came from simulated participants, not real people.`);
  if (w.context) lims.push("Background material was pasted by the organizer and has not been independently verified.");
  return (
        <div className="mt-8 space-y-8">
          {rp ? (
            <>
              <section className="rise rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8" data-testid="section-executive-summary">
                <p className="text-lg sm:text-xl leading-relaxed whitespace-pre-line" data-testid="text-executive-summary">{rp.executiveSummary}</p>
              </section>
              <div className="space-y-6">
                {rp.sections.map((sec, i) => (
                  <section key={i} className="rise" data-testid={`section-report-${i}`}>
                    <h2 className="font-display text-2xl font-bold border-b pb-2">{sec.heading}</h2>
                    <p className="mt-3 leading-relaxed whitespace-pre-line max-w-3xl">{sec.body}</p>
                    <EvidenceToggle w={w} refs={sec.evidence} />
                  </section>
                ))}
              </div>
              <section className="rise" data-testid="section-next-steps">
                <div className="flex flex-wrap items-baseline gap-3 border-b pb-2"><h2 className="font-display text-2xl font-bold">Next steps</h2><span className="text-xs text-muted-foreground">Owners are proposed, not agreed</span></div>
                {rp.nextSteps.length === 0 ? <p className="py-3 text-sm text-muted-foreground">No next steps proposed.</p> : (
                  <ol className="mt-3 space-y-2">
                    {rp.nextSteps.map((n, i) => (
                      <li key={i} className="rounded-2xl border bg-card p-4 flex gap-3" data-testid={`card-next-step-${i}`}>
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/10 text-accent font-mono text-xs">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{n.action}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">Proposed owner: {n.owner} · {n.timeframe}</p>
                          <EvidenceToggle w={w} refs={n.evidence} />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </>
          ) : b ? (
            <>
              <section className="rise rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8" data-testid="section-brief-summary">
                <p className="text-lg leading-relaxed" data-testid="text-executive-summary">{b.executiveSummary}</p>
                <p className="mt-4 text-sm opacity-80" data-testid="text-evidence-assessment">{b.evidenceAssessment}</p>
              </section>
              <section className="rise" data-testid="section-experiments">
                <div className="flex flex-wrap items-baseline gap-3 border-b pb-2"><h2 className="font-display text-2xl font-bold">Proposed experiments</h2><span className="text-xs text-muted-foreground">Owners are proposed, not agreed</span></div>
                {b.experiments.length === 0 ? <p className="py-3 text-sm text-muted-foreground">None proposed.</p> : (
                  <ol className="mt-3 space-y-2">{b.experiments.map((x, i) => (
                    <li key={i} className="rounded-2xl border bg-card p-4" data-testid={`card-experiment-${i}`}>
                      <p className="font-semibold">{x.title}</p>
                      <p className="text-sm mt-0.5">{x.hypothesis}</p>
                      <p className="text-xs text-muted-foreground mt-1">Method: {x.method} · Metric: {x.successMetric} · Proposed owner: {x.owner} · {x.timeframe} · Risk: {x.risk}</p>
                      <EvidenceToggle w={w} refs={x.evidence} />
                    </li>
                  ))}</ol>
                )}
              </section>
            </>
          ) : (
            <section className="rise" data-testid="state-brief-legacy">
              <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">This summary was made with an older format. Regenerate for a report shaped to your session.</p>
              <h2 className="mt-6 font-display text-2xl font-bold border-b pb-2">Converging themes</h2>
              <div className="mt-3"><Insights items={s.themes} tone="hsl(174 52% 34%)" w={w} /></div>
            </section>
          )}

          <div className="space-y-3">
            {(rp || b) && <More id="themes" title="Themes, tensions and gaps" count={s.themes.length + s.tensions.length + s.gaps.length}>
              <h3 className="text-xs font-mono uppercase text-muted-foreground mb-2">Themes</h3><Insights items={s.themes} tone="hsl(174 52% 34%)" w={w} />
              <h3 className="text-xs font-mono uppercase text-muted-foreground mt-5 mb-2">Tensions</h3><Insights items={s.tensions} tone="hsl(12 82% 56%)" w={w} />
              <h3 className="text-xs font-mono uppercase text-muted-foreground mt-5 mb-2">Gaps</h3><Insights items={s.gaps} tone="hsl(44 90% 46%)" w={w} />
            </More>}
            {!rp && !b && <More id="tensions" title="Tensions and gaps" count={s.tensions.length + s.gaps.length}>
              <Insights items={s.tensions} tone="hsl(12 82% 56%)" w={w} /><div className="mt-5"><Insights items={s.gaps} tone="hsl(44 90% 46%)" w={w} /></div>
            </More>}
            {s.debriefPrompts.length > 0 && <More id="debrief" title="Debrief prompts" count={s.debriefPrompts.length}>
              <ol className="space-y-2">{s.debriefPrompts.map((p, i) => <li key={i} className="flex gap-2"><MessageCircleQuestion className="h-4 w-4 mt-1 shrink-0 text-accent" />{p}</li>)}</ol>
            </More>}
            {b && b.shifts.length > 0 && <More id="shifts" title="How proposals shifted" count={b.shifts.length}>
              <div className="space-y-3">{b.shifts.map((sh, i) => {
                const before = findSubmission(w, sh.beforeSubmissionId)?.submission, after = findSubmission(w, sh.afterSubmissionId)?.submission;
                return (
                  <article key={i} className="border-l-4 pl-4" style={{ borderColor: roomColor(roomIndex(w, sh.roomId)) }} data-testid={`card-shift-${i}`}>
                    <p className="font-medium">{roomName(w, sh.roomId)}: <span className="font-normal text-muted-foreground">{sh.description}</span></p>
                    <div className="mt-2 grid md:grid-cols-[1fr_auto_1fr] gap-2 text-sm items-center">
                      <div className="rounded-xl bg-secondary/60 p-2.5">{before?.content ?? "Source not found."}</div><ArrowRight className="h-4 w-4 text-accent justify-self-center" /><div className="rounded-xl border p-2.5">{after?.content ?? "Source not found."}</div>
                    </div>
                    <EvidenceToggle w={w} refs={[{ submissionId: sh.beforeSubmissionId, roomId: sh.roomId, quote: before?.content.slice(0, 120) ?? "" }, { submissionId: sh.afterSubmissionId, roomId: sh.roomId, quote: after?.content.slice(0, 120) ?? "" }]} />
                  </article>
                );
              })}</div>
            </More>}
            {ivs.length > 0 && <More id="interventions" title="Host questions and follow-through" count={ivs.length}>
              <p className="text-xs text-muted-foreground mb-3">Statuses are host assessments, not AI verification.</p>
              <div className="space-y-4">{ivs.map((iv) => {
                const rs = responsesFor(w, iv.id); const m = STATUS_META[iv.status];
                return (
                  <article key={iv.id} data-testid={`card-brief-intervention-${iv.id}`}>
                    <span className="text-[10px] font-mono uppercase" style={{ color: `hsl(${m.color})` }}>{m.label}</span>
                    <p className="font-medium">{iv.question}</p>
                    <p className="text-xs text-muted-foreground">Sent to {iv.roomIds.map((r) => roomName(w, r)).join(", ")} · stage {iv.stage + 1}{iv.reviewNote ? ` · Note: ${iv.reviewNote}` : ""}</p>
                    {rs.length > 0 && <EvidenceList w={w} label="Replies" refs={rs.map(({ room, submission: x }) => ({ submissionId: x.id, roomId: room.id, quote: x.content.slice(0, 120) }))} />}
                    {rs.some(({ submission: x }) => isSimulated(x)) && <div className="mt-1"><SimBadge /></div>}
                  </article>
                );
              })}</div>
            </More>}
            <More id="coverage" title="Coverage by room">
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="border-b text-left"><th className="p-2 font-medium">Room</th>{w.stages.map((st, i) => <th key={i} className="p-2 font-medium">{i + 1}. {st}</th>)}<th className="p-2 font-medium">Simulated</th></tr></thead>
                <tbody>{w.rooms.map((r, i) => <tr key={r.id} className="border-b last:border-0"><td className="p-2"><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: roomColor(i) }} />{r.name}</span></td>{w.stages.map((_, si) => <td key={si} className="p-2 font-mono">{r.submissions.filter((x) => x.stage === si).length}</td>)}<td className="p-2 font-mono text-muted-foreground">{r.submissions.filter(isSimulated).length}</td></tr>)}</tbody>
              </table></div>
            </More>
            {(w.successCriteria || w.context) && <More id="context" title="Goal and background">
              {w.successCriteria && <p className="text-sm"><span className="text-xs text-muted-foreground block">Goal</span>{w.successCriteria}</p>}
              {w.context && <p className="mt-3 whitespace-pre-line text-xs max-h-72 overflow-auto">{w.context}</p>}
            </More>}
            {lims.length > 0 && <More id="limitations" title="Limitations" count={lims.length}>
              <ul className="list-disc pl-5 space-y-1 text-sm" data-testid="section-limitations">{lims.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </More>}
          </div>
        </div>
  );
}

function StandardBody({ w, s }: { w: Workshop; s: Synthesis }) {
  return (
    <div className="mt-8 space-y-10" data-testid="body-standard">
      <section className="rise"><h2 className="font-display text-2xl font-bold border-b pb-2">Converging themes</h2><div className="mt-4"><Insights items={s.themes} tone="hsl(174 52% 34%)" w={w} /></div></section>
      <section className="rise"><h2 className="font-display text-2xl font-bold border-b pb-2">Tensions and trade-offs</h2><div className="mt-4"><Insights items={s.tensions} tone="hsl(12 82% 56%)" w={w} /></div></section>
      <section className="rise"><h2 className="font-display text-2xl font-bold border-b pb-2">Gaps and blind spots</h2><div className="mt-4"><Insights items={s.gaps} tone="hsl(44 90% 46%)" w={w} /></div></section>
      <section className="rise"><h2 className="font-display text-2xl font-bold border-b pb-2">Debrief prompts</h2>
        {s.debriefPrompts.length === 0 ? <p className="py-3 text-sm text-muted-foreground">None proposed.</p> : <ol className="mt-4 space-y-2">{s.debriefPrompts.map((p, i) => <li key={i} className="flex gap-2"><MessageCircleQuestion className="h-4 w-4 mt-1 shrink-0 text-accent" />{p}</li>)}</ol>}
      </section>
    </div>
  );
}

function DocBody({ w, d, hideSteps }: { w: Workshop; d: OutputDocument; hideSteps?: boolean }) {
  return (
    <div className="mt-8 space-y-8" data-testid="body-document">
      {d.executiveSummary && <section className="rise rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8"><p className="text-lg leading-relaxed whitespace-pre-line" data-testid="text-executive-summary">{d.executiveSummary}</p></section>}
      {d.sections.map((sec, i) => (
        <section key={i} className="rise" data-testid={`section-doc-${i}`}>
          <h2 className="font-display text-2xl font-bold border-b pb-2">{sec.heading}</h2>
          <p className="mt-3 leading-relaxed whitespace-pre-line max-w-3xl">{sec.body}</p>
          <EvidenceToggle w={w} refs={sec.evidence} />
        </section>
      ))}
      {!hideSteps && <section className="rise" data-testid="section-next-steps">
        <div className="flex flex-wrap items-baseline gap-3 border-b pb-2"><h2 className="font-display text-2xl font-bold">Next steps</h2><span className="text-xs text-muted-foreground">Owners are proposed, not agreed</span></div>
        {d.nextSteps.length === 0 ? <p className="py-3 text-sm text-muted-foreground">No next steps proposed.</p> : (
          <ol className="mt-3 space-y-2">{d.nextSteps.map((n, i) => (
            <li key={i} className="rounded-2xl border bg-card p-4 flex gap-3" data-testid={`card-next-step-${i}`}>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/10 text-accent font-mono text-xs">{i + 1}</span>
              <div className="min-w-0 flex-1"><p className="font-medium">{n.action}</p><p className="text-xs text-muted-foreground mt-0.5">Proposed owner: {n.owner} · {n.timeframe}</p><EvidenceToggle w={w} refs={n.evidence} /></div>
            </li>
          ))}</ol>
        )}
      </section>}
      {d.limitations.length > 0 && <More id="doc-limitations" title="Limitations" count={d.limitations.length}><ul className="list-disc pl-5 space-y-1 text-sm">{d.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul></More>}
    </div>
  );
}

const latest = (w: Workshop, f: OutputFormat): SavedOutput | undefined => [...(w.outputs ?? [])].filter((o) => o.format === f).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0];

export default function SynthesisPage() {
  const { code = "" } = useParams();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, nav] = useLocation();
  const fp = new URLSearchParams(useSearch()).get("format");
  const fmt: OutputFormat = isOutputFormat(fp) ? fp : "adaptive";
  const setFmt = (f: OutputFormat) => nav(`/workshops/${code}/synthesis?format=${f}`, { replace: true });
  const ws = useGetWorkshop(code, { query: { refetchInterval: recoveryInterval, retry: retryPolicy, queryKey: getGetWorkshopQueryKey(code) } });
  const w = ws.data;
  usePageTitle(w ? `Summary · ${w.title}` : "Summary", "A summary across every room, shaped to the session's purpose.");
  const gen = useGenerateWorkshopOutput();
  const pendingFmt = gen.isPending ? gen.variables?.data.format : undefined;
  const run = () => gen.mutate({ code, data: { format: fmt } }, {
    onSuccess: (o) => {
      qc.setQueryData(getGetWorkshopQueryKey(code), (old: Workshop | undefined) => old ? { ...old, outputs: [...(old.outputs ?? []).filter((x) => x.format !== o.format), o], ...(o.format === "adaptive" && o.analysis ? { synthesis: o.analysis } : {}) } : old);
      qc.invalidateQueries({ queryKey: getGetWorkshopQueryKey(code) });
      invalidateKnowledge(qc);
      toast({ title: `${outputLabel(o.format)} ready` });
    },
    onError: (e) => toast({ title: "Generation failed", description: apiErrorMessage(e, "Nothing was overwritten. Try again."), variant: "destructive" }),
  });

  useEffect(() => {
    const opened: HTMLDetailsElement[] = [];
    const before = () => document.querySelectorAll("details").forEach((d) => { if (!d.open) { d.open = true; opened.push(d); } });
    const after = () => { opened.forEach((d) => (d.open = false)); opened.length = 0; };
    window.addEventListener("beforeprint", before); window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);

  if (ws.isLoading) return <Shell><Skel className="h-12 w-64" /><Skel className="mt-6 h-40" /><Skel className="mt-4 h-64" /></Shell>;
  if ((ws.isError && terminalAccessError(ws.error)) || !w) return <Shell><AccessState error={ws.error} what="this session" onRetry={() => ws.refetch()} /></Shell>;
  if (!w.canReadAllRecords) return (
    <Shell><WorkshopNav w={w} active="summary" />
      <div className="mx-auto max-w-lg text-center py-12 rise" data-testid="state-summary-locked">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-secondary"><Lock className="h-6 w-6 text-accent" /></div>
        <h2 className="font-display text-2xl font-bold mt-4">Cross-room summaries need every room</h2>
        <p className="mt-2 text-sm text-muted-foreground">Summaries quote all rooms, so they open only for the organizer or for someone who has unlocked every room with its password. Unlock the rooms you are missing from the Rooms menu.</p>
        <Link href={`/workshops/${w.code}`} className={`${btnPrimary} mt-5`}>Back to session</Link>
      </div>
    </Shell>
  );
  const canGen = !!w.canOrganize;

  const total = totalSubs(w);
  const saved = latest(w, fmt);
  // Legacy w.synthesis (e.g. refreshed from the Session page) wins for Adaptive when it is newer.
  const legacyNewer = fmt === "adaptive" && !!w.synthesis && (!saved || w.synthesis.generatedAt > saved.generatedAt);
  const out = legacyNewer ? undefined : saved;
  const legacy = legacyNewer ? w.synthesis : undefined;
  const adaptiveS = fmt === "adaptive" ? out?.analysis ?? legacy : undefined;
  const has = !!out || !!legacy;
  const meta = out ?? (legacy ? { source: legacy.source, submissionCount: legacy.submissionCount, generatedAt: legacy.generatedAt, stale: !!legacy.stale } : undefined);
  const newSince = meta ? total - meta.submissionCount : 0;
  const stale = !!meta && (meta.stale || newSince !== 0);
  const md = out ? outputMarkdown(w, out) : legacy ? synthesisMarkdown(w, legacy) : "";
  const busy = pendingFmt === fmt;
  const rp = adaptiveS?.report;
  const kicker = fmt === "adaptive" ? (rp ? `Adaptive · ${formatLabel(rp.format)}` : adaptiveS?.validationBrief ? "Adaptive · Validation brief" : "Adaptive") : outputLabel(fmt);
  const title = out?.document?.title ?? rp?.title ?? w.title;
  const fname = `breakoutlens-${w.code}-${fmt}`;
  const download = () => { try { downloadText(`${fname}.md`, md); toast({ title: "Markdown downloaded" }); } catch { toast({ title: "Download failed", variant: "destructive" }); } };

  return (
    <Shell>
      <WorkshopNav w={w} active="summary" />
      <RecoveryBanner error={ws.error}/>

      <div className="no-print -mx-1 px-1 mb-6 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Output format" data-testid="tabs-output-format">
        {OUTPUT_FORMATS.map((f) => {
          const saved = !!latest(w, f.id) || (f.id === "adaptive" && !!w.synthesis);
          return (
            <button key={f.id} role="tab" aria-selected={fmt === f.id} title={f.hint} onClick={() => setFmt(f.id)} data-testid={`tab-format-${f.id}`}
              className={`press shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${fmt === f.id ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`}>
              {saved && <span className={`h-1.5 w-1.5 rounded-full ${fmt === f.id ? "bg-accent" : "bg-accent/70"}`} aria-label="saved" />}{f.label}{pendingFmt === f.id && <Loader2 className="h-3 w-3 animate-spin" />}
            </button>
          );
        })}
      </div>

      <header className="rise flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[240px]">
          <div className="text-xs font-mono uppercase tracking-widest text-accent" data-testid="text-output-format">{kicker}</div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold mt-1" data-testid="text-report-title">{title}</h1>
          {meta && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><SourceBadge source={meta.source} /><span>{meta.submissionCount} notes · {new Date(meta.generatedAt).toLocaleString()}</span></div>}
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {has && <button data-testid="button-print" onClick={() => window.print()} className={btnGhost}><Printer className="h-4 w-4" />Print</button>}
          {has && <CopyButton text={md} label="Copy" testId="button-copy-markdown" className="py-2.5 rounded-xl" />}
          {has && <button data-testid="button-download-markdown" onClick={download} className={btnGhost}><Download className="h-4 w-4" />.md</button>}
          {has && canGen && <button data-testid="button-generate-synthesis" onClick={run} disabled={gen.isPending || total === 0} className={btnAccent}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Regenerate</button>}
        </div>
      </header>

      {stale && !busy && (
        <div className="no-print mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-secondary px-4 py-3 text-sm" role="status" data-testid="status-report-stale">
          <RefreshCw className="h-4 w-4 text-accent" />
          <span className="flex-1">{newSince > 0 ? `${newSince} new note${newSince === 1 ? "" : "s"} since this version.` : "The session changed since this version."} It is kept until you regenerate.</span>
          {canGen ? <button onClick={run} disabled={gen.isPending} className="text-sm font-medium text-accent hover:underline" data-testid="button-regenerate-stale">Regenerate</button> : <span className="text-xs text-muted-foreground">Only the organizer can regenerate.</span>}
        </div>
      )}

      {busy && <div className="mt-8 space-y-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-32" />)}</div>}
      {!busy && !has && (
        <div className="mt-10 rounded-3xl border border-dashed p-10 text-center" data-testid="state-empty-synthesis">
          <h2 className="font-display text-2xl font-bold">No {outputLabel(fmt)} yet</h2>
          <p className="text-muted-foreground mt-1 max-w-md mx-auto">{total === 0 ? "The rooms need some conversation first." : `${OUTPUT_FORMATS.find((f) => f.id === fmt)?.hint} Built from ${total} notes across rooms. Other formats you have saved stay as they are.`}</p>
          {total === 0 ? <Link href={`/workshops/${w.code}`} className={`${btnPrimary} mt-4`}>Back to session</Link>
            : !canGen ? <p className="mt-4 text-sm text-muted-foreground" data-testid="text-organizer-only">Only the session organizer can generate summaries. Saved ones appear here read-only.</p>
            : <button onClick={run} disabled={gen.isPending} className={`${btnAccent} mt-5`} data-testid="button-generate-output"><Sparkles className="h-4 w-4" />Generate {outputLabel(fmt)}</button>}
          {pendingFmt && pendingFmt !== fmt && <p className="mt-3 text-xs text-muted-foreground">Another format is generating. Wait for it to finish.</p>}
        </div>
      )}

      {!busy && fmt === "adaptive" && adaptiveS && <AdaptiveBody w={w} s={adaptiveS} />}
      {!busy && fmt === "standard" && out?.analysis && <StandardBody w={w} s={out.analysis} />}
      {!busy && (fmt === "meeting-minutes" || fmt === "technical-docs") && out?.document && <DocBody w={w} d={out.document} />}
      {!busy && fmt === "flowchart" && out && (
        <div className="mt-8 space-y-6">
          {out.document?.executiveSummary && <p className="max-w-3xl text-lg leading-relaxed">{out.document.executiveSummary}</p>}
          {out.flowchart ? <Flowchart w={w} f={out.flowchart} filename={fname} /> : <p className="text-sm text-muted-foreground">No diagram in this output.</p>}
          {out.document && <DocBody w={w} d={{ ...out.document, executiveSummary: "" }} hideSteps={out.document.nextSteps.length === 0} />}
        </div>
      )}
      {!busy && has && !adaptiveS && !out?.analysis && !out?.document && !out?.flowchart && <p className="mt-8 text-sm text-muted-foreground">This output is empty. Try regenerating.</p>}
    </Shell>
  );
}
