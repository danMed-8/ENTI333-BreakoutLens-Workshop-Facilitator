import { useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, CreditCard, Loader2, Lock, Mail, Pause, Play, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { useListOrganizationMembers, getListOrganizationMembersQueryKey, useRemoveOrganizationMember, useInviteOrganizationMember, useUpdateSubscriptionStub, getGetAccountQueryKey } from "@workspace/api-client-react";
import type { OrganizationMember, AccessInvitation } from "@workspace/api-client-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Shell, Skel, CopyButton, btnPrimary, btnGhost, field } from "@/components/shell";
import { apiErrorMessage } from "@/components/demo-panel";
import { usePageTitle, absUrl } from "@/lib/bl";
import { useAccount, AccessState, retryPolicy } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

const STATUS: Record<string, { label: string; tone: string; text: string }> = {
  "demo-active": { label: "Demo active", tone: "hsl(174 52% 34%)", text: "Members can create and run sessions." },
  "demo-paused": { label: "Demo paused", tone: "hsl(44 90% 40%)", text: "Sessions are read-blocked until an admin reactivates the demo." },
  locked: { label: "Locked", tone: "hsl(356 70% 46%)", text: "Legacy data from before accounts existed. Locked until ownership is explicitly migrated by the app operator." },
};

export function inviteLink(token: string) { return `${absUrl("/accept-invite")}#token=${token}`; }

export function InviteReveal({ inv, what }: { inv: AccessInvitation; what: string }) {
  return (
    <div className="rounded-2xl border-2 border-accent/40 bg-accent/5 p-4 space-y-2" data-testid="panel-invite-link" role="status">
      <div className="text-xs font-mono uppercase text-accent">Shown once</div>
      <p className="text-sm">Share this {what} link yourself. No email was sent. It works once and expires <b>{new Date(inv.expiresAt).toLocaleString()}</b>.</p>
      <div className="flex gap-2"><input readOnly value={inviteLink(inv.token)} className={`${field} font-mono text-xs`} onFocus={(e) => e.currentTarget.select()} data-testid="input-invite-link-reveal" /><CopyButton text={inviteLink(inv.token)} label="Copy" testId="button-copy-invite" /></div>
    </div>
  );
}

export default function OrgAccessPage() {
  const { organizationId = "" } = useParams();
  const qc = useQueryClient();
  const { toast } = useToast();
  const account = useAccount();
  const o = account.data?.organizations.find((x) => x.id === organizationId);
  const isAdmin = o?.role === "admin";
  usePageTitle(o ? `${o.name} access` : "Organization access");
  const members = useListOrganizationMembers(organizationId, { query: { enabled: !!isAdmin, queryKey: getListOrganizationMembersQueryKey(organizationId), retry: retryPolicy } });
  const remove = useRemoveOrganizationMember();
  const invite = useInviteOrganizationMember();
  const stub = useUpdateSubscriptionStub();
  const [email, setEmail] = useState("");
  const [inv, setInv] = useState<AccessInvitation | null>(null);
  const [confirm, setConfirm] = useState<OrganizationMember | null>(null);

  if (!o) return <Shell><AccessState error={{ status: 404 }} what="this organization" /></Shell>;
  const st = STATUS[o.subscriptionStatus ?? "demo-active"];

  return (
    <Shell crumb="Access">
      <Link href={`/organizations/${o.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-org"><ArrowLeft className="h-4 w-4" />{o.name}</Link>
      <header className="rise mt-4">
        <div className="text-xs font-mono uppercase tracking-widest text-accent flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />Organization settings</div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold mt-1" data-testid="text-org-access-name">{o.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">You are {isAdmin ? "an admin" : "a member"} of this organization.</p>
      </header>

      <div className="mt-8 grid lg:grid-cols-[1fr_1.3fr] gap-6 items-start">
        <section className="rounded-3xl bg-primary text-primary-foreground p-6" data-testid="section-subscription">
          <div className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-accent" /><span className="text-xs font-mono uppercase tracking-widest">Demo subscription</span></div>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-sm"><span className="h-2 w-2 rounded-full" style={{ background: st.tone }} /><span data-testid="status-subscription">{st.label}</span></div>
          <p className="mt-3 text-sm opacity-80">{st.text}</p>
          <p className="mt-4 rounded-xl border border-primary-foreground/20 p-3 text-xs font-semibold uppercase tracking-wide" data-testid="text-no-payments">Demo subscription. No payments or charges. Nothing is billed.</p>
          {o.subscriptionStatus !== "locked" && (isAdmin ? (
            <div className="mt-4 flex gap-2 [&_button]:text-foreground">
              {(["demo-active", "demo-paused"] as const).map((s) => (
                <button key={s} disabled={stub.isPending || o.subscriptionStatus === s} data-testid={`button-stub-${s}`} className={`${btnGhost} flex-1`}
                  onClick={() => stub.mutate({ organizationId: o.id, data: { status: s } }, { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== getGetAccountQueryKey()[0] }); toast({ title: s === "demo-active" ? "Demo reactivated" : "Demo paused" }); }, onError: (e) => toast({ title: "Could not change demo status", description: apiErrorMessage(e, "Try again."), variant: "destructive" }) })}>
                  {stub.isPending && stub.variables?.data.status === s ? <Loader2 className="h-4 w-4 animate-spin" /> : s === "demo-active" ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}{s === "demo-active" ? "Simulate active" : "Simulate pause"}
                </button>
              ))}
            </div>
          ) : <p className="mt-4 text-xs opacity-70">Only organization admins can change the demo status.</p>)}
          {o.subscriptionStatus === "locked" && <p className="mt-4 text-xs opacity-70 flex gap-1.5"><Lock className="h-3.5 w-3.5 shrink-0" />Cannot be reactivated here.</p>}
        </section>

        <section className="rounded-3xl border bg-card p-6" data-testid="section-members">
          <h2 className="font-display text-xl font-bold">Members</h2>
          {!isAdmin ? <p className="mt-2 text-sm text-muted-foreground">Only organization admins can view and manage the member list.</p> : (
            <>
              <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); if (!email.trim()) return; setInv(null); invite.mutate({ organizationId: o.id, data: { email: email.trim() } }, { onSuccess: (r) => { setInv(r); setEmail(""); }, onSettled: () => invite.reset(), onError: (er) => toast({ title: "Invitation not created", description: apiErrorMessage(er, "Try again."), variant: "destructive" }) }); }}>
                <label className="text-xs font-medium text-muted-foreground">Invite by verified email</label>
                <div className="flex gap-2"><div className="relative flex-1"><Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><input type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.org" className={`${field} pl-9`} data-testid="input-invite-email" /></div>
                  <button disabled={!email.trim() || invite.isPending} className={btnPrimary} data-testid="button-invite-member">{invite.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}Invite</button></div>
                <p className="text-[11px] text-muted-foreground">The invitee must sign in with this exact verified email.</p>
              </form>
              {inv && <div className="mt-3"><InviteReveal inv={inv} what="membership" /></div>}
              <ul className="mt-5 divide-y">
                {members.isLoading && [0, 1].map((i) => <li key={i} className="py-2"><Skel className="h-10" /></li>)}
                {members.isError && <li className="py-3"><AccessState error={members.error} what="the member list" onRetry={() => members.refetch()} /></li>}
                {members.data?.map((m) => (
                  <li key={m.userId} className="flex items-center gap-3 py-3" data-testid={`row-member-${m.userId}`}>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-secondary font-mono text-xs">{(m.name || m.email).slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{m.name || m.email}{m.userId === account.data?.userId && <span className="text-muted-foreground"> (you)</span>}</div><div className="text-xs text-muted-foreground truncate">{m.email}</div></div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-mono uppercase ${m.role === "admin" ? "bg-accent/10 text-accent" : "bg-secondary text-muted-foreground"}`}>{m.role}</span>
                    <button aria-label={`Remove ${m.email}`} onClick={() => setConfirm(m)} className="press p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10" data-testid={`button-remove-member-${m.userId}`}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-muted-foreground flex gap-1.5"><ShieldCheck className="h-3.5 w-3.5 shrink-0" />The last admin cannot be removed.</p>
            </>
          )}
        </section>
      </div>

      <AlertDialog open={!!confirm} onOpenChange={(v) => !remove.isPending && !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle className="font-display">Remove {confirm?.email}?</AlertDialogTitle>
            <AlertDialogDescription>They lose access to this organization's sessions immediately. Sessions they originally organized stay, but they can no longer open them through this organization.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-remove-member" disabled={remove.isPending} className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => { e.preventDefault(); if (!confirm) return; const self = confirm.userId === account.data?.userId; remove.mutate({ organizationId: o.id, memberUserId: confirm.userId }, { onSuccess: () => { setConfirm(null); if (self) qc.clear(); else { qc.invalidateQueries({ queryKey: getListOrganizationMembersQueryKey(o.id) }); } toast({ title: "Member removed" }); }, onError: (er) => toast({ title: "Could not remove", description: apiErrorMessage(er, "Try again."), variant: "destructive" }) }); }}>
              {remove.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Remove member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Shell>
  );
}
