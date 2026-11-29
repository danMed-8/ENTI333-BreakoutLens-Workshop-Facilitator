import { useState, type ReactNode } from "react";
import { Link, Redirect } from "wouter";
import { useAuth } from "@clerk/react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Building2, KeyRound, Loader2, LockKeyhole, ShieldX } from "lucide-react";
import { useGetAccount, getGetAccountQueryKey, useCreateOrganization } from "@workspace/api-client-react";
import type { Organization } from "@workspace/api-client-react";
import { Shell, Skel, btnPrimary, btnGhost, field } from "@/components/shell";
import { apiErrorMessage } from "@/components/demo-panel";
import { useToast } from "@/hooks/use-toast";

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const PENDING_INVITE = "bl.pendingInvite";
export const getPendingInvite = () => { try { return sessionStorage.getItem(PENDING_INVITE); } catch { return null; } };
export const setPendingInvite = (t: string) => { try { sessionStorage.setItem(PENDING_INVITE, t); } catch { /* ignore */ } };
export const clearPendingInvite = () => { try { sessionStorage.removeItem(PENDING_INVITE); } catch { /* ignore */ } };

/** Wipe everything private held in the browser: query cache, resume context, pending invitations. */
export function clearPrivateState(qc: QueryClient, preserveInvitation = false) {
  qc.clear();
  try { localStorage.removeItem("bl.last"); } catch { /* ignore */ }
  if (!preserveInvitation) clearPendingInvite();
  window.dispatchEvent(new Event("bl-context-changed"));
}

export const httpStatus = (e: unknown) => (e as { status?: number } | null)?.status;
export const terminalAccessError = (e: unknown) => [401,403,404].includes(httpStatus(e) ?? 0);
/** Continue checking after transient failures, but never poll past revoked access. */
export const recoveryInterval = (q: {state:{error:unknown;errorUpdateCount:number}}, normal = 3000) => {
  if(terminalAccessError(q.state.error))return false;
  if(!q.state.error)return normal;
  return Math.min(60000, Math.max(normal,5000)*2**Math.min(q.state.errorUpdateCount,3));
};
export function RecoveryBanner({error}:{error:unknown}){
  return error&&!terminalAccessError(error)?<div role="status" className="my-3 rounded-xl border p-3 text-sm">Connection interrupted. Reconnecting automatically; your unsaved input stays here.</div>:null;
}
/** Never retry auth, permission or not-found answers; the server is authoritative. */
export const retryPolicy = (failures: number, e: unknown) => { const s = httpStatus(e); return !(s === 401 || s === 403 || s === 404) && failures < 1; };

export function useAccount() {
  const { isLoaded, isSignedIn } = useAuth();
  return useGetAccount({ query: { enabled: isLoaded && !!isSignedIn, queryKey: getGetAccountQueryKey(), retry: retryPolicy, staleTime: 20000 } });
}

export const activeOrgs = (orgs?: Organization[]) => (orgs ?? []).filter((o) => o.subscriptionStatus === "demo-active");

export function AccessState({ error, what = "this page", onRetry }: { error: unknown; what?: string; onRetry?: () => void }) {
  const s = httpStatus(error);
  const copy = s === 401 ? { t: "Sign in to continue", d: `Your session has ended. Sign in again to open ${what}.` }
    : s === 403 ? { t: "Access paused or not allowed", d: `Your account cannot open ${what}. The organization's demo subscription may be paused, or your organization was not given access. Ask an organization admin.` }
    : s === 404 ? { t: "Not found for your account", d: `Either ${what} does not exist, or it belongs to an organization you are not a member of. Private sessions are only visible to their organizations.` }
    : { t: "Something went wrong", d: apiErrorMessage(error, "Try again in a moment.") };
  return (
    <div className="mx-auto max-w-md text-center py-16 rise" data-testid={`state-access-${s ?? "error"}`}>
      <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-secondary">{s === 403 ? <ShieldX className="h-6 w-6 text-accent" /> : <LockKeyhole className="h-6 w-6 text-accent" />}</div>
      <h2 className="font-display text-2xl font-bold">{copy.t}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{copy.d}</p>
      <div className="mt-5 flex justify-center gap-2">
        {s === 401 ? <Link href="/sign-in" className={btnPrimary}>Sign in</Link> : <Link href="/dashboard" className={btnGhost}>Your sessions</Link>}
        {onRetry && s !== 401 && s !== 404 && <button onClick={onRetry} className={btnPrimary} data-testid="button-retry-access">Retry</button>}
      </div>
    </div>
  );
}

function Onboarding() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateOrganization();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [link, setLink] = useState("");
  const token = (() => { const m = link.match(/token=([A-Za-z0-9_\-.~]+)/); return m ? m[1] : link.trim().length >= 32 && !link.includes("/") ? link.trim() : ""; })();
  return (
    <Shell>
      <div className="mx-auto max-w-4xl rise">
        <div className="text-xs font-mono uppercase tracking-widest text-accent">One step left</div>
        <h1 className="font-display text-4xl font-extrabold mt-1">Sessions live inside an organization.</h1>
        <p className="mt-2 text-muted-foreground max-w-2xl">Workshops are private to the organizations taking part. Start your own, or use an invitation an admin shared with you. Nobody can join an existing organization without one.</p>
        <div className="mt-8 grid md:grid-cols-2 gap-5">
          <form className="rounded-3xl border bg-card p-6 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; create.mutate({ data: { name: name.trim(), description: desc.trim() || undefined } }, { onSuccess: (o) => { qc.invalidateQueries({ queryKey: getGetAccountQueryKey() }); toast({ title: `${o.name} is ready`, description: "You are its admin. Demo subscription is active." }); }, onError: (er) => toast({ title: "Could not create organization", description: apiErrorMessage(er, "Try again."), variant: "destructive" }) }); }}>
            <div className="flex items-center gap-2 font-display text-lg font-bold"><Building2 className="h-5 w-5 text-accent" />Create your organization</div>
            <p className="text-xs text-muted-foreground">You become its admin. Starts on a demo subscription: no payments or charges.</p>
            <input data-testid="input-onboard-org-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Riverside Housing Co-op" className={field} />
            <textarea data-testid="input-onboard-org-desc" maxLength={2000} rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What does this group work on? (optional)" className={`${field} resize-none`} />
            <button data-testid="button-onboard-create" disabled={!name.trim() || create.isPending} className={`${btnPrimary} w-full`}>{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Create organization</button>
          </form>
          <div className="rounded-3xl bg-primary text-primary-foreground p-6 space-y-3">
            <div className="flex items-center gap-2 font-display text-lg font-bold"><KeyRound className="h-5 w-5 text-accent" />I have an invitation</div>
            <p className="text-sm opacity-75">Open the link an admin sent you, or paste it here. Invitations are single-use and only work for the email they were made for.</p>
            <input data-testid="input-onboard-invite" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste invitation link" className={`${field} text-foreground`} />
            <button type="button" data-testid="button-onboard-accept" disabled={!token} className={`${btnGhost} w-full text-foreground`} onClick={() => { setPendingInvite(token); setLink(""); window.location.assign(`${basePath}/accept-invite`); }}>Continue with invitation</button>
          </div>
        </div>
      </div>
    </Shell>
  );
}

/** Gate for private pages: auth loaded and signed in, account loaded, at least one membership. */
export function Protected({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const account = useAccount();
  if (!isLoaded) return <Shell><Skel className="h-12 w-64" /><Skel className="mt-6 h-48" /></Shell>;
  if (!isSignedIn) return <Redirect to="/" />;
  if (account.isLoading) return <Shell><Skel className="h-12 w-64" /><Skel className="mt-6 h-48" /></Shell>;
  if ((account.isError && (terminalAccessError(account.error)||!account.data)) || !account.data) return <Shell><AccessState error={account.error} what="your account" onRetry={() => account.refetch()} /></Shell>;
  if (account.data.organizations.length === 0) return <Onboarding />;
  return <>{children}</>;
}

export function protect<P extends object>(C: (p: P) => ReactNode) {
  return function ProtectedRoute(p: P) { return <Protected><C {...p} /></Protected>; };
}
