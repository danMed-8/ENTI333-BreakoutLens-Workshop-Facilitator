import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Download, Loader2, Sparkles, RefreshCw, ArrowUpRight, Building2, Settings2, Lock } from "lucide-react";
import { useGetOrganization, getGetOrganizationQueryKey, useGenerateOrganizationSummary, useBrowseLibrary, getBrowseLibraryQueryKey } from "@workspace/api-client-react";
import type { Organization, OrganizationFinding, OrganizationSummary } from "@workspace/api-client-react";
import { Shell, Skel, SourceBadge, CopyButton, btnAccent, btnGhost, btnPrimary } from "@/components/shell";
import { invalidateKnowledge } from "@/components/session-meta";
import { apiErrorMessage } from "@/components/demo-panel";
import { usePageTitle, subPath, absUrl, downloadText, isAI, timeAgo } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";
import { AccessState, retryPolicy, recoveryInterval, terminalAccessError, RecoveryBanner } from "@/lib/auth";

const SECTIONS: { key: "recurringThemes" | "openGaps" | "decisionsIdeas" | "evolution"; label: string; tone: string }[] = [
  { key: "recurringThemes", label: "Recurring themes", tone: "hsl(174 52% 34%)" },
  { key: "openGaps", label: "Open gaps", tone: "hsl(44 90% 46%)" },
  { key: "decisionsIdeas", label: "Decisions and ideas", tone: "hsl(12 82% 56%)" },
  { key: "evolution", label: "How thinking evolved", tone: "hsl(222 52% 34%)" },
];

function orgMarkdown(o: Organization, s: OrganizationSummary) {
  const f = (x: OrganizationFinding) => `### ${x.title}\n${x.body}${x.evidence.length ? "\n\nEvidence:\n" + x.evidence.map((e) => `- ${e.workshopTitle} (${e.workshopCode}): "${e.quote}" ${absUrl(subPath(e.workshopCode, e.roomId, e.submissionId))}`).join("\n") : ""}`;
  const out = [`# ${o.name} — ${s.title}`, `Source: ${isAI(s.source) ? "AI" : "Rule-based"} (${s.source}) · ${s.workshopCodes.length} sessions · Generated ${new Date(s.generatedAt).toLocaleString()}`, `## Overview\n\n${s.overview}`];
  SECTIONS.forEach((sec) => out.push(`## ${sec.label}\n\n` + (s[sec.key].length ? s[sec.key].map(f).join("\n\n") : "_None identified._")));
  if (s.limitations.length) out.push(`## Limitations\n\n` + s.limitations.map((l) => `- ${l}`).join("\n"));
  return out.join("\n\n");
}

export default function OrganizationPage() {
  const { organizationId = "" } = useParams();
  const qc = useQueryClient();
  const { toast } = useToast();
  const org = useGetOrganization(organizationId, { query: { queryKey: getGetOrganizationQueryKey(organizationId), refetchOnMount: "always", refetchInterval: q=>recoveryInterval(q,30000), retry: retryPolicy } });
  const libParams = { organizationId, pageSize: 6, page: 1 };
  const lib = useBrowseLibrary(libParams, { query: { queryKey: getBrowseLibraryQueryKey(libParams), retry: retryPolicy } });
  const gen = useGenerateOrganizationSummary();
  const o = org.data;
  usePageTitle(o ? `${o.name} knowledge` : "Organization", "What this group's sessions add up to.");

  if (org.isLoading) return <Shell><Skel className="h-12 w-72" /><Skel className="mt-6 h-40" /><Skel className="mt-4 h-64" /></Shell>;
  if ((org.isError && terminalAccessError(org.error)) || !o) return <Shell><AccessState error={org.error} what="this organization" onRetry={() => org.refetch()} /></Shell>;
  const isAdmin = o.role === "admin";

  const s = o.summaryLocked ? undefined : o.summary;
  const n = o.workshopCount;
  const run = () => gen.mutate({ organizationId }, {
    onSuccess: (no) => { qc.setQueryData(getGetOrganizationQueryKey(organizationId), no); invalidateKnowledge(qc); toast({ title: "Knowledge summary saved" }); },
    onError: (e) => toast({ title: "Summary failed", description: apiErrorMessage(e, "Nothing was changed. Try again."), variant: "destructive" }),
  });
  const md = s ? orgMarkdown(o, s) : "";

  return (
    <Shell>
      <RecoveryBanner error={org.error}/>
      <Link href={`/dashboard?org=${o.id}`} className="no-print inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-library"><ArrowLeft className="h-4 w-4" />Library: {o.name}</Link>
      <header className="rise mt-4 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[240px]">
          <div className="text-xs font-mono uppercase tracking-widest text-accent flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />Organization knowledge</div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold mt-1" data-testid="text-org-name">{o.name}</h1>
          {o.description && <p className="mt-1 text-muted-foreground max-w-2xl">{o.description}</p>}
          <p className="mt-2 text-sm text-muted-foreground" data-testid="text-org-count">{n} session{n === 1 ? "" : "s"}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {s && <CopyButton text={md} label="Copy" testId="button-copy-org" className="py-2.5 rounded-xl" />}
          {s && <button className={btnGhost} onClick={() => downloadText(`breakoutlens-${o.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-knowledge.md`, md)} data-testid="button-download-org"><Download className="h-4 w-4" />.md</button>}
          <Link href={`/organizations/${o.id}/access`} className={btnGhost} data-testid="link-org-access"><Settings2 className="h-4 w-4" />Members and demo</Link>
          {isAdmin && <button className={btnAccent} onClick={run} disabled={gen.isPending || n === 0} data-testid="button-generate-org-summary">{gen.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{s ? "Regenerate" : "Generate knowledge summary"}</button>}
        </div>
      </header>
      {isAdmin && !s && n > 0 && <p className="no-print mt-2 text-xs text-muted-foreground text-right">Uses paid AI credits. Runs only when you click. Only your currently readable rooms are included.</p>}
      {o.coverage && <div className="mt-4 rounded-2xl border p-4 text-sm" data-testid="summary-coverage">
        <strong>{o.coverage.partial?"Partial coverage":"Full room coverage"}</strong>: {o.coverage.includedRooms} included rooms; {o.coverage.excludedRooms} excluded rooms. {o.coverage.includedSessions} included sessions; {o.coverage.excludedSessions} wholly excluded sessions.
        {o.coverage.partial&&<p className="mt-1 text-muted-foreground">Locked rooms are not read or quoted. Generate from available rooms now, or unlock additional rooms from the session library. Findings cannot establish gaps or consensus across excluded rooms.</p>}
      </div>}
      {o.summaryLocked && <div className="mt-6 flex gap-3 rounded-2xl border-2 border-dashed p-4 text-sm" data-testid="state-org-summary-locked"><Lock className="h-4 w-4 mt-0.5 text-accent shrink-0" /><span>The saved knowledge summary quotes rooms you have not unlocked, so it is hidden from you. Unlock those rooms with their passwords{isAdmin ? ", then generate again." : ", or ask an organization admin."}</span></div>}

      {s?.stale && !gen.isPending && (
        <div className="no-print mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-secondary px-4 py-3 text-sm" role="status" data-testid="status-org-stale">
          <RefreshCw className="h-4 w-4 text-accent" /><span className="flex-1">Sessions changed since this summary. It is kept until you regenerate.</span>
          {isAdmin && <button onClick={run} className="font-medium text-accent hover:underline" data-testid="button-regenerate-org-stale">Regenerate</button>}
        </div>
      )}

      {gen.isPending && <div className="mt-8 space-y-4">{[0, 1, 2].map((i) => <Skel key={i} className="h-28" />)}</div>}

      {!gen.isPending && !s && !o.summaryLocked && (
        <div className="mt-10 rounded-3xl border border-dashed p-10 text-center" data-testid="state-empty-org-summary">
          <h2 className="font-display text-2xl font-bold">{n === 0 ? "No sessions yet" : "No knowledge summary yet"}</h2>
          <p className="text-muted-foreground mt-1 max-w-md mx-auto">{n === 0 ? "Assign sessions to this organization from the library or when starting one." : !isAdmin ? "An organization admin can generate one." : n === 1 ? "There is one session. A summary will describe it, but patterns across sessions need at least two." : `${n} sessions are ready to be read together.`}</p>
          {n === 0 && <Link href="/dashboard" className={`${btnPrimary} mt-4`}>Start a session</Link>}
        </div>
      )}

      {!gen.isPending && s && (
        <div className="mt-8 space-y-8">
          <section className="rise rounded-3xl bg-primary text-primary-foreground p-6 sm:p-8" data-testid="section-org-overview">
            <div className="text-xs font-mono uppercase opacity-70 mb-2">{s.title}</div>
            <p className="text-lg leading-relaxed whitespace-pre-line">{s.overview}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm opacity-80"><span className="bg-primary-foreground/90 rounded-full"><SourceBadge source={s.source} /></span>{s.workshopCodes.length} sessions · {timeAgo(s.generatedAt)}</div>
          </section>
          {s.workshopCodes.length < 2 && <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">Based on a single session, so nothing here is a cross-session pattern yet.</p>}
          {SECTIONS.map((sec) => (
            <section key={sec.key} className="rise" data-testid={`section-org-${sec.key}`}>
              <h2 className="font-display text-2xl font-bold border-b pb-2">{sec.label}</h2>
              {s[sec.key].length === 0 ? <p className="py-3 text-sm text-muted-foreground">None identified.</p> : (
                <div className="mt-4 space-y-5">{s[sec.key].map((f, i) => (
                  <article key={i} className="border-l-4 pl-4" style={{ borderColor: sec.tone }}>
                    <h3 className="font-semibold">{f.title}</h3>
                    <p className="text-sm mt-0.5 whitespace-pre-line">{f.body}</p>
                    {f.evidence.length > 0 && <ul className="mt-2 space-y-1">{f.evidence.map((e, j) => (
                      <li key={j}><Link href={subPath(e.workshopCode, e.roomId, e.submissionId)} className="group inline-flex max-w-full items-start gap-1.5 text-xs hover:text-accent" data-testid={`link-org-evidence-${i}-${j}`}>
                        <ArrowUpRight className="h-3.5 w-3.5 mt-0.5 shrink-0 text-accent" /><span className="min-w-0"><span className="font-medium">{e.workshopTitle}</span> <span className="italic text-muted-foreground group-hover:text-accent">"{e.quote}"</span></span>
                      </Link></li>
                    ))}</ul>}
                  </article>
                ))}</div>
              )}
            </section>
          ))}
          {s.limitations.length > 0 && <section><h2 className="font-display text-xl font-bold border-b pb-2">Limitations</h2><ul className="mt-3 list-disc pl-5 space-y-1 text-sm">{s.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul></section>}
        </div>
      )}

      <section className="no-print mt-12">
        <div className="flex items-end justify-between"><h2 className="font-display text-xl font-bold">Recent sessions</h2><Link href={`/dashboard?org=${o.id}`} className="text-sm text-accent hover:underline inline-flex items-center gap-1" data-testid="link-all-org-sessions">See all in library<ArrowRight className="h-4 w-4" /></Link></div>
        <div className="mt-3 grid sm:grid-cols-2 gap-2">
          {lib.isLoading && [0, 1].map((i) => <Skel key={i} className="h-14" />)}
          {lib.isError && <p className="text-sm text-muted-foreground">Could not load sessions. <button className="text-accent hover:underline" onClick={() => lib.refetch()}>Retry</button></p>}
          {lib.data?.items.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
          {lib.data?.items.map((w) => <Link key={w.id} href={`/workshops/${w.code}`} className="lift rounded-2xl border bg-card px-4 py-3 text-sm flex items-center gap-2" data-testid={`link-org-session-${w.code}`}><span className="flex-1 truncate font-medium">{w.title}</span><span className="font-mono text-xs text-muted-foreground">{w.code}</span></Link>)}
        </div>
      </section>
    </Shell>
  );
}
