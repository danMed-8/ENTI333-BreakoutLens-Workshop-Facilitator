import { useState } from "react";
import { Loader2, Trash2, X, Plus } from "lucide-react";
import type { QueryClient } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { useUpdateWorkshop, useDeleteWorkshop, getBrowseLibraryQueryKey, getListOrganizationsQueryKey, getListWorkshopsQueryKey, getGetWorkshopQueryKey } from "@workspace/api-client-react";
import type { Workshop, WorkshopStatus, WorkshopLibrary,Organization } from "@workspace/api-client-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { apiErrorMessage } from "@/components/demo-panel";
import { btnPrimary, btnGhost, field } from "@/components/shell";
import { clearLastContextFor } from "@/lib/bl";
import { useAccount, activeOrgs } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

export const STATUSES: { id: WorkshopStatus; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "draft", label: "Draft" },
  { id: "completed", label: "Completed" },
];

/** Invalidate every library page/filter, organization list/detail and the legacy list. */
export function invalidateKnowledge(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: getBrowseLibraryQueryKey() });
  qc.invalidateQueries({ queryKey: getListOrganizationsQueryKey() });
  qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("/api/organizations/") });
  qc.invalidateQueries({ queryKey: getListWorkshopsQueryKey() });
}

export function TagInput({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [v, setV] = useState("");
  const add = () => { const t = v.trim().replace(/^#+/,"").slice(0, 40); if (t && !tags.some(x=>x.toLowerCase()===t.toLowerCase()) && tags.length < 20) onChange([...tags, t]); setV(""); };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {tags.map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs" data-testid={`tag-${t}`}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}><X className="h-3 w-3" /></button></span>)}
      </div>
      <div className="mt-1.5 flex gap-2">
        <input data-testid="input-tag" maxLength={40} value={v} onChange={(e) => setV(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} placeholder="Add a tag" className={`${field} py-2`} />
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={add} disabled={!v.trim() || tags.length >= 20} className={`${btnGhost} py-2`} data-testid="button-add-tag"><Plus className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

/** Owner organization picker for new sessions: only your own organizations with an active demo. */
export function OrgSelect({ value, onChange, testId = "select-organization" }: { value: string | null; onChange: (v: string | null) => void; testId?: string }) {
  const account = useAccount();
  const orgs = activeOrgs(account.data?.organizations);
  if (account.data && orgs.length === 0) return <p className="text-xs text-destructive" data-testid="text-no-active-org">None of your organizations has an active demo subscription. An admin can reactivate it in organization settings.</p>;
  return (
    <select data-testid={testId} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={`${field} py-2`}>
      {!value && <option value="" disabled>Choose an organization</option>}
      {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
}

/** Lightweight organization / tags / status editor. */
export function MetaEditor({ w, onSaved }: { w: Workshop; onSaved?: (nw: Workshop) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const update = useUpdateWorkshop();
  const account = useAccount();
  const ownerName = account.data?.organizations.find((o) => o.id === w.organizationId)?.name ?? "Owner organization";
  const [tags, setTags] = useState<string[]>(w.tags ?? []);
  const [status, setStatus] = useState<WorkshopStatus>(w.status ?? "active");
  const save = () => update.mutate({ code: w.code, data: { tags, status } }, {
    onSuccess: (nw) => { qc.setQueryData(getGetWorkshopQueryKey(w.code), nw); invalidateKnowledge(qc); toast({ title: "Session details saved" }); onSaved?.(nw); },
    onError: (e) => toast({ title: "Could not save", description: apiErrorMessage(e, "Try again."), variant: "destructive" }),
  });
  return (
    <div className="space-y-4" data-testid={`form-meta-${w.code}`}>
      <div><span className="text-xs font-medium text-muted-foreground">Owner organization</span><div className="mt-1 rounded-xl border border-dashed bg-secondary/40 px-3.5 py-2 text-sm" data-testid="text-owner-org">{ownerName}</div><p className="mt-1 text-[11px] text-muted-foreground">Fixed when the session was created and cannot be reassigned.</p></div>
      <div><span className="text-xs font-medium text-muted-foreground">Status</span>
        <div className="mt-1 flex gap-1.5">{STATUSES.map((s) => <button type="button" key={s.id} data-testid={`button-status-${s.id}`} onClick={() => setStatus(s.id)} className={`press rounded-full border px-3 py-1 text-xs ${status === s.id ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-secondary"}`}>{s.label}</button>)}</div></div>
      <div><span className="text-xs font-medium text-muted-foreground">Tags</span><div className="mt-1"><TagInput tags={tags} onChange={setTags} /></div></div>
      <button type="button" onClick={save} disabled={update.isPending} className={btnPrimary} data-testid="button-save-meta">{update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save details</button>
    </div>
  );
}

export function DeleteSessionButton({ w, onDeleted, small }: { w: Pick<Workshop, "code" | "title">; onDeleted?: () => void; small?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const del = useDeleteWorkshop();
  const [open, setOpen] = useState(false);
  const go = () => del.mutate({ code: w.code, data: { confirmCode: w.code } }, {
    onSuccess: () => {
      clearLastContextFor(w.code);
      qc.setQueriesData<WorkshopLibrary>({queryKey:getBrowseLibraryQueryKey()},cached=>{
        if(!cached?.items.some(item=>item.code===w.code))return cached;
        return {...cached,items:cached.items.filter(item=>item.code!==w.code),total:Math.max(0,cached.total-1)};
      });
      qc.setQueriesData<Workshop[]>({queryKey:getListWorkshopsQueryKey()},cached=>cached?.filter(item=>item.code!==w.code));
      qc.setQueriesData<Organization>({predicate:q=>typeof q.queryKey[0]==="string"&&q.queryKey[0].startsWith("/api/organizations/")},cached=>
        cached?.summary?.workshopCodes.includes(w.code)?{...cached,summary:undefined,workshopCount:Math.max(0,cached.workshopCount-1)}:cached);
      qc.removeQueries({ queryKey: getGetWorkshopQueryKey(w.code) });
      invalidateKnowledge(qc);
      setOpen(false);
      toast({ title: "Session deleted", description: w.title });
      onDeleted?.();
    },
    onError: (e) => toast({ title: "Could not delete", description: apiErrorMessage(e, "Nothing was deleted. Try again."), variant: "destructive" }),
  });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Delete ${w.title}`} data-testid={`button-delete-${w.code}`} className={small ? "press p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10" : `${btnGhost} text-destructive`}>
        <Trash2 className="h-4 w-4" />{!small && "Delete session"}
      </button>
      <AlertDialog open={open} onOpenChange={(o) => !del.isPending && setOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete "{w.title}"?</AlertDialogTitle>
            <AlertDialogDescription>This permanently deletes session <span className="font-mono">{w.code}</span> with all its rooms, notes, transcripts, imported notes and reports. It cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending} data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-delete" disabled={del.isPending} onClick={(e) => { e.preventDefault(); go(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {del.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
