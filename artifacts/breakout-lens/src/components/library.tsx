import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Plus, Loader2, ArrowRight, ChevronLeft, ChevronRight, Pencil, BookOpen, Building2 } from "lucide-react";
import { useBrowseLibrary, getBrowseLibraryQueryKey, useListOrganizations, useCreateOrganization, getGetAccountQueryKey } from "@workspace/api-client-react";
import type { BrowseLibraryParams, BrowseLibraryStatus, Workshop } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Skel, LensMark, btnPrimary, btnGhost, field } from "@/components/shell";
import { MetaEditor, DeleteSessionButton, STATUSES, invalidateKnowledge } from "@/components/session-meta";
import { apiErrorMessage } from "@/components/demo-panel";
import { timeAgo, totalSubs } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

const PAGE = 12;
const chip = (on: boolean) => `press shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${on ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`;

export function NewOrgDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateOrganization();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const submit = () => create.mutate({ data: { name: name.trim(), description: desc.trim() || undefined } }, {
    onSuccess: (o) => { invalidateKnowledge(qc); qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); setName(""); setDesc(""); onOpenChange(false); onCreated(o.id); toast({ title: `${o.name} created` }); },
    onError: (e) => toast({ title: "Could not create organization", description: apiErrorMessage(e, "Try again."), variant: "destructive" }),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="font-display">New organization</DialogTitle><DialogDescription>A way to group sessions so their knowledge builds up. Private to its members. You become its admin and it starts on a demo subscription: no payments or charges.</DialogDescription></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) submit(); }}>
          <input data-testid="input-org-name" maxLength={120} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Riverside Housing Co-op" className={field} />
          <textarea data-testid="input-org-description" maxLength={2000} rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What does this group work on? (optional)" className={`${field} resize-none`} />
          <DialogFooter className="gap-2"><button type="button" className={btnGhost} onClick={() => onOpenChange(false)}>Cancel</button><button data-testid="button-create-org" disabled={!name.trim() || create.isPending} className={btnPrimary}>{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Create</button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ w, orgName, i }: { w: Workshop; orgName?: string; i: number }) {
  const [edit, setEdit] = useState(false);
  const st = w.status ?? "active";
  return (
    <div className="rise group flex items-center gap-2 rounded-2xl border bg-card p-1.5 pr-2" style={{ animationDelay: `${i * 30}ms` }} data-testid={`card-workshop-${w.code}`}>
      <Link href={`/workshops/${w.code}`} className="lift min-w-0 flex-1 rounded-xl px-2.5 py-2 flex items-center gap-3" data-testid={`link-workshop-${w.code}`}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><span className="font-semibold truncate text-sm">{w.title}</span>{st !== "active" && <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-mono uppercase text-muted-foreground">{st}</span>}</div>
          <div className="text-xs text-muted-foreground truncate">{orgName ?? "Shared with you"} · {w.rooms.length} rooms · {totalSubs(w)} notes · {timeAgo(w.updatedAt)}</div>
          {(w.tags?.length ?? 0) > 0 && <div className="mt-1 flex flex-wrap gap-1">{w.tags!.slice(0, 4).map((t) => <span key={t} className="rounded-full bg-accent/10 text-accent px-2 py-0.5 text-[10px]">{t}</span>)}</div>}
        </div>
        <span className="hidden sm:inline font-mono text-xs tracking-widest text-muted-foreground">{w.code}</span>
        <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform" />
      </Link>
      {w.canOrganize ? <>
      <button type="button" aria-label="Edit details" onClick={() => setEdit(true)} className="press p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary" data-testid={`button-edit-${w.code}`}><Pencil className="h-4 w-4" /></button>
      <DeleteSessionButton w={w} small />
      </> : <span className="hidden sm:inline px-2 text-[10px] font-mono uppercase text-muted-foreground" title="Only the original organizer can edit or delete">Participant</span>}
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-display truncate">{w.title}</DialogTitle><DialogDescription>Organization, status and tags.</DialogDescription></DialogHeader>
          <MetaEditor w={w} onSaved={() => setEdit(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function Library({ org, setOrg }: { org: string; setOrg: (o: string) => void }) {
  const orgs = useListOrganizations();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [tag, setTag] = useState("");
  const [status, setStatus] = useState<BrowseLibraryStatus | "">("");
  const [pagination, setPagination] = useState({key:"",page:1});
  const [newOrg, setNewOrg] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const filterKey=JSON.stringify([dq,tag,status,org]);
  const page=pagination.key===filterKey?pagination.page:1;
  const setPage=(page:number)=>setPagination({key:filterKey,page});

  const params: BrowseLibraryParams = { page, pageSize: PAGE };
  if (org) params.organizationId = org;
  if (dq) params.q = dq;
  if (tag.trim()) params.tag = tag.trim();
  if (status) params.status = status;
  const lib = useBrowseLibrary(params, { query: { queryKey: getBrowseLibraryQueryKey(params) } });
  const names = new Map(orgs.data?.map((o) => [o.id, o.name]) ?? []);
  const total = lib.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const realOrg = org && org !== "unassigned" ? orgs.data?.find((o) => o.id === org) : undefined;
  const filtered = !!(dq || tag.trim() || status);

  return (
    <section className="mt-14" data-testid="section-library">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <h2 className="font-display text-2xl font-bold flex items-center gap-2"><BookOpen className="h-5 w-5 text-accent" />Session library</h2>
          <p className="text-sm text-muted-foreground">Every past session, searchable by topic, title or tag.</p>
        </div>
        {realOrg && <Link href={`/organizations/${realOrg.id}`} className={btnGhost} data-testid="link-org-knowledge"><Building2 className="h-4 w-4" />{realOrg.name} knowledge<ArrowRight className="h-4 w-4" /></Link>}
      </div>

      <div className="mt-4 -mx-1 px-1 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Organization">
        <button role="tab" aria-selected={org === ""} className={chip(org === "")} onClick={() => setOrg("")} data-testid="filter-org-all">All</button>
        {orgs.isLoading && <Skel className="h-7 w-24 rounded-full" />}
        {orgs.data?.map((o) => <button role="tab" aria-selected={org === o.id} key={o.id} className={chip(org === o.id)} onClick={() => setOrg(o.id)} data-testid={`filter-org-${o.id}`}>{o.name} <span className="font-mono opacity-60">{o.workshopCount}</span></button>)}
        <button className="press shrink-0 inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground" onClick={() => setNewOrg(true)} data-testid="button-new-org"><Plus className="h-3.5 w-3.5" />Organization</button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_160px_150px]">
        <label className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><input data-testid="input-library-search" aria-label="Search sessions" maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, topics and tags..." className={`${field} pl-9`} /></label>
        <div><input list="library-tags" data-testid="input-library-tag" aria-label="Exact tag, case insensitive" maxLength={40} value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Exact tag (any case)" className={field} /><datalist id="library-tags">{lib.data?.availableTags?.map(t=><option key={t} value={t}/>)}</datalist></div>
        <select data-testid="select-library-status" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as BrowseLibraryStatus | "")} className={field}>
          <option value="">Any status</option>{STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>

      <div className="mt-4 space-y-2" aria-busy={lib.isFetching}>
        {lib.isLoading && [0, 1, 2, 3].map((i) => <Skel key={i} className="h-16" />)}
        {lib.isError && <div className="rounded-2xl border p-4 text-sm flex items-center justify-between gap-3" data-testid="error-library">Could not load the library. Check your connection.<button className={btnGhost} onClick={() => lib.refetch()} data-testid="button-retry-library">Retry</button></div>}
        {q.trim()!==dq && <p role="status" className="text-sm text-muted-foreground">Updating search…</p>}
        {lib.data && !lib.isError && lib.data.items.length === 0 && (
          <div className="rounded-2xl border border-dashed p-8 text-center" data-testid="state-empty-workshops">
            <div className="mx-auto w-fit opacity-50"><LensMark size={34} /></div>
            <p className="mt-2 text-sm text-muted-foreground">{filtered ? "No sessions match these filters." : org ? "No sessions in this group yet." : "No sessions yet. Write a topic above and start one."}</p>
            {filtered && <button className="mt-2 text-sm text-accent hover:underline" onClick={() => { setQ(""); setTag(""); setStatus(""); }} data-testid="button-clear-filters">Clear filters</button>}
          </div>
        )}
        {!lib.isError && lib.data?.items.map((w, i) => <Row key={w.id} w={w} i={i} orgName={w.organizationId ? names.get(w.organizationId) : undefined} />)}
      </div>

      {total > PAGE && (
        <div className="mt-4 flex items-center justify-between text-sm" data-testid="pagination-library">
          <span className="text-muted-foreground font-mono text-xs">{(page - 1) * PAGE + 1}-{Math.min(page * PAGE, total)} of {total}</span>
          <div className="flex items-center gap-2">
            <button className={`${btnGhost} py-2`} disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="button-page-prev"><ChevronLeft className="h-4 w-4" />Prev</button>
            <span className="font-mono text-xs">{page}/{pages}</span>
            <button className={`${btnGhost} py-2`} disabled={page >= pages} onClick={() => setPage(page + 1)} data-testid="button-page-next">Next<ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}
      <NewOrgDialog open={newOrg} onOpenChange={setNewOrg} onCreated={setOrg} />
    </section>
  );
}
