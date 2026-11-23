import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, Sparkles, ArrowLeft, MessageCircleQuestion } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey, useGenerateSynthesis, getListWorkshopsQueryKey } from "@workspace/api-client-react";
import type { Insight } from "@workspace/api-client-react";
import { Shell, Skel, ErrorState, SourceBadge, CopyButton, btnAccent, btnGhost, btnPrimary } from "@/components/shell";
import { usePageTitle, synthesisMarkdown, roomColor, totalSubs } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

function Section({ n, title, items, tone, roomIdx }: { n: string; title: string; items: Insight[]; tone: string; roomIdx: (name: string) => number }) {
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
    onSuccess: (s) => { qc.setQueryData(getGetWorkshopQueryKey(code), (o: typeof w) => (o ? { ...o, synthesis: s } : o)); qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() }); toast({ title: "Synthesis ready" }); },
    onError: () => toast({ title: "Synthesis failed", description: "Try again.", variant: "destructive" }),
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
      <Link href={`/workshops/${w.code}`} className="text-sm text-muted-foreground inline-flex items-center gap-1 hover:text-foreground" data-testid="link-back-monitor"><ArrowLeft className="h-4 w-4" />Monitor</Link>
      <header className="mt-3 flex flex-wrap items-end gap-4 rise">
        <div className="flex-1 min-w-[260px]">
          <div className="text-xs font-mono uppercase tracking-widest text-accent">Cross-room report</div>
          <h1 className="font-display text-4xl font-extrabold mt-1">{w.title}</h1>
          {s && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><SourceBadge source={s.source} /><span>{s.submissionCount} submissions · {new Date(s.generatedAt).toLocaleString()}</span>{s.submissionCount !== totalSubs(w) && <span className="text-accent">{totalSubs(w) - s.submissionCount} new since generated</span>}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {s && <CopyButton text={md} label="Copy markdown" testId="button-copy-markdown" className="py-2.5 rounded-xl" />}
          {s && <button data-testid="button-download-markdown" onClick={download} className={btnGhost}><Download className="h-4 w-4" />Download .md</button>}
          <button data-testid="button-generate-synthesis" onClick={run} disabled={gen.isPending || totalSubs(w) === 0} className={btnAccent}>{gen.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{s ? "Regenerate" : "Generate synthesis"}</button>
        </div>
      </header>

      {gen.isPending && <div className="mt-8 space-y-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-40" />)}</div>}
      {!gen.isPending && !s && (
        <div className="mt-10 rounded-3xl border border-dashed p-10 text-center" data-testid="state-empty-synthesis">
          <h2 className="font-display text-2xl font-bold">No synthesis yet</h2>
          <p className="text-muted-foreground mt-1">{totalSubs(w) === 0 ? "Rooms need ideas before there is anything to synthesize." : `${totalSubs(w)} ideas are waiting to be read across rooms.`}</p>
          {totalSubs(w) === 0 && <Link href={`/workshops/${w.code}`} className={`${btnPrimary} mt-4`}>Go to monitor</Link>}
        </div>
      )}
      {!gen.isPending && s && (
        <div className="mt-10 space-y-12">
          <Section n="01" title="Converging Themes" items={s.themes} tone="hsl(174 52% 34%)" roomIdx={roomIdx} />
          <Section n="02" title="Tensions & Trade-Offs" items={s.tensions} tone="hsl(12 82% 56%)" roomIdx={roomIdx} />
          <Section n="03" title="Blind Spots & Gaps (why each matters)" items={s.gaps} tone="hsl(44 90% 46%)" roomIdx={roomIdx} />
          <section className="rise rounded-3xl bg-primary text-primary-foreground p-6" data-testid="section-04">
            <div className="flex items-baseline gap-3"><span className="font-mono text-sm text-accent">04</span><h2 className="font-display text-2xl font-bold">Recommended Debrief Prompts</h2></div>
            <ol className="mt-4 space-y-3">{s.debriefPrompts.map((p, i) => <li key={i} className="flex gap-3 text-lg"><MessageCircleQuestion className="h-5 w-5 mt-1 shrink-0 text-accent" />{p}</li>)}</ol>
          </section>
        </div>
      )}
    </Shell>
  );
}
