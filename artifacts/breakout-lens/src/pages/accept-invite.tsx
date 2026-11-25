import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, ShieldCheck, Mail } from "lucide-react";
import { useAcceptAccessInvitation } from "@workspace/api-client-react";
import { Shell, Skel, btnPrimary, btnGhost, field } from "@/components/shell";
import { apiErrorMessage } from "@/components/demo-panel";
import { usePageTitle, absUrl } from "@/lib/bl";
import { useAccount, getPendingInvite, setPendingInvite, clearPendingInvite } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

/** Read the token from the URL fragment once, move it to sessionStorage and strip it from the address bar. */
function captureToken(): string | null {
  const m = window.location.hash.match(/token=([^&]+)/);
  if (m) {
    setPendingInvite(decodeURIComponent(m[1]));
    history.replaceState(null, "", window.location.pathname);
  }
  return getPendingInvite();
}

export default function AcceptInvite() {
  usePageTitle("Accept invitation", "Join an organization or a shared session.");
  const [token, setToken] = useState<string | null>(() => captureToken());
  const { isLoaded, isSignedIn } = useAuth();
  const account = useAccount();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const accept = useAcceptAccessInvitation();
  const adminOrgs = (account.data?.organizations ?? []).filter((o) => o.role === "admin" && (o.subscriptionStatus ?? "demo-active") === "demo-active");
  const [orgId, setOrgId] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!orgId && adminOrgs[0]) setOrgId(adminOrgs[0].id); }, [adminOrgs.length]); // eslint-disable-line

  const back = encodeURIComponent(absUrl("/accept-invite"));
  const go = () => {
    if (!token) return;
    setErr(null);
    accept.mutate({ data: { token, organizationId: orgId || undefined } }, {
      onSuccess: (r) => {
        clearPendingInvite(); setToken(null);
        qc.clear();
        toast({ title: r.kind === "workshop-org" ? "Shared session approved" : "You joined the organization" });
        nav(r.kind === "workshop-org" && r.workshopCode ? `/workshops/${r.workshopCode}` : `/organizations/${r.organizationId}`);
      },
      onError: (e) => setErr(apiErrorMessage(e, "This invitation could not be accepted.")),
    });
  };

  return (
    <Shell crumb="Invitation">
      <div className="mx-auto max-w-xl rise">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground"><KeyRound className="h-6 w-6 text-accent" /></div>
        <h1 className="font-display text-4xl font-extrabold mt-5 text-center">Accept an invitation</h1>
        <p className="text-muted-foreground mt-2 text-center">Invitations are single-use and tied to a verified email. They either add you to an organization, or share a session with an organization you administer.</p>

        <div className="mt-8 rounded-3xl border bg-card p-6 space-y-4">
          {!token && <div data-testid="state-no-invite">
            <p className="text-sm">No invitation found in this link. Paste the full link you received.</p>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("l")?.toString() ?? ""; const m = v.match(/token=([^&\s]+)/); if (m) { setPendingInvite(m[1]); setToken(m[1]); } }}>
              <input name="l" className={field} placeholder="https://.../accept-invite#token=..." data-testid="input-invite-link" />
              <button className={btnPrimary} data-testid="button-use-invite-link">Use</button>
            </form>
          </div>}

          {token && !isLoaded && <Skel className="h-20" />}
          {token && isLoaded && !isSignedIn && (
            <div data-testid="state-invite-signed-out">
              <p className="text-sm flex gap-2"><Mail className="h-4 w-4 mt-0.5 text-accent shrink-0" />Sign in or create an account with the email address this invitation was made for. We will bring you back here.</p>
              <div className="mt-4 flex gap-2">
                <a href={`${absUrl("/sign-in")}?redirect_url=${back}`} className={`${btnPrimary} flex-1`} data-testid="link-invite-sign-in">Sign in</a>
                <a href={`${absUrl("/sign-up")}?redirect_url=${back}`} className={`${btnGhost} flex-1`} data-testid="link-invite-sign-up">Create account</a>
              </div>
            </div>
          )}
          {token && isSignedIn && (
            <div className="space-y-4" data-testid="state-invite-ready">
              {account.isLoading ? <Skel className="h-10" /> : <p className="text-sm">Accepting as <b data-testid="text-invite-email">{account.data?.email}</b></p>}
              {adminOrgs.length > 0 && (
                <label className="block">
                  <span className="text-xs font-medium text-muted-foreground">If this shares a session: which of your organizations approves it?</span>
                  <select value={orgId} onChange={(e) => setOrgId(e.target.value)} className={`${field} mt-1`} data-testid="select-invite-org">
                    {adminOrgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                  <span className="mt-1 block text-[11px] text-muted-foreground">Ignored for organization membership invitations. Members of the approving organization will still need each room's password.</span>
                </label>
              )}
              {err && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="error-accept">{err}</p>}
              <button onClick={go} disabled={accept.isPending} className={`${btnPrimary} w-full py-3`} data-testid="button-accept-invite">{accept.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}Accept invitation</button>
              <button type="button" onClick={() => { clearPendingInvite(); setToken(null); }} className="w-full text-xs text-muted-foreground hover:text-foreground" data-testid="button-discard-invite">Discard this invitation</button>
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground"><Link href="/" className="hover:text-foreground">Back to BreakoutLens</Link></p>
      </div>
    </Shell>
  );
}
