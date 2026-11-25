import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Building2, KeyRound, Link2, Loader2, LockKeyhole, Unlock, X } from "lucide-react";
import { useUnlockRoom, useChangeRoomPassword, useInviteWorkshopOrganization, useRemoveWorkshopOrganization, getGetWorkshopQueryKey } from "@workspace/api-client-react";
import type { Workshop, AccessInvitation, WorkshopParticipantOrganizationsItem } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CopyButton, btnPrimary, btnGhost, field } from "@/components/shell";
import { InviteReveal } from "@/pages/org-access";
import { apiErrorMessage } from "@/components/demo-panel";
import { roomColor } from "@/lib/bl";
import { useToast } from "@/hooks/use-toast";

export type Reveal = { code: string; title: string; rooms: { roomId: string; name: string; password: string }[] };

/** One-time display of generated room passwords. Held only in component state. */
export function PasswordReveal({ reveal, onOpen }: { reveal: Reveal; onOpen: () => void }) {
  const [ack, setAck] = useState(false);
  const all = reveal.rooms.map((r) => `${r.name}: ${r.password}`).join("\n");
  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent className="max-w-lg [&>button.absolute]:hidden" onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()} data-testid="dialog-room-passwords">
        <DialogHeader>
          <div className="text-xs font-mono uppercase tracking-widest text-accent">Shown once</div>
          <DialogTitle className="font-display text-2xl">Room passwords for {reveal.title}</DialogTitle>
          <DialogDescription>Give each room its own password. They cannot be shown again; you can reset a room's password later, which signs everyone out of that room.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {reveal.rooms.map((r, i) => (
            <li key={r.roomId} className="flex items-center gap-3 rounded-2xl border bg-card px-3 py-2.5" data-testid={`row-password-${r.roomId}`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: roomColor(i) }} />
              <div className="min-w-0 flex-1"><div className="text-xs text-muted-foreground">{r.name}</div><div className="font-mono text-sm break-all select-all" data-testid={`text-password-${r.roomId}`}>{r.password}</div></div>
              <CopyButton text={r.password} label="Copy" testId={`button-copy-password-${r.roomId}`} />
            </li>
          ))}
        </ul>
        <CopyButton text={all} label="Copy all" testId="button-copy-all-passwords" className="w-full justify-center py-2" />
        <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="accent-[hsl(12_82%_56%)]" data-testid="checkbox-passwords-saved" />I have saved these passwords somewhere safe</label>
        <button onClick={onOpen} disabled={!ack} className={`${btnPrimary} w-full py-3`} data-testid="button-open-session">Open session<ArrowRight className="h-4 w-4" /></button>
      </DialogContent>
    </Dialog>
  );
}

export function UnlockRoom({ w, roomId, roomName, color }: { w: Workshop; roomId: string; roomName: string; color: string }) {
  const qc = useQueryClient();
  const unlock = useUnlockRoom();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-md rise py-6" data-testid="state-room-locked">
      <div className="rounded-3xl border bg-card overflow-hidden">
        <div className="h-1.5" style={{ background: color }} />
        <form className="p-6 space-y-4" onSubmit={(e) => { e.preventDefault(); if (!pw) return; setErr(null); unlock.mutate({ code: w.code, roomId, data: { password: pw } }, { onSuccess: (nw) => { setPw(""); qc.setQueryData(getGetWorkshopQueryKey(w.code), nw); }, onError: (er) => { setPw(""); setErr(apiErrorMessage(er, "That password did not work.")); } }); }}>
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><LockKeyhole className="h-5 w-5 text-accent" /></div>
          <div><h2 className="font-display text-2xl font-bold">{roomName} is private</h2>
            <p className="mt-1 text-sm text-muted-foreground">Enter this room's password to read its notes and use the microphone, coach and imports. Access is saved to your account for about 8 hours. Ask the session organizer if you do not have it.</p></div>
          <input type="password" autoFocus autoComplete="off" maxLength={128} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Room password" className={`${field} font-mono`} data-testid="input-room-password" />
          {err && <p role="alert" className="text-sm text-destructive" data-testid="error-unlock">{err}</p>}
          <button disabled={!pw || unlock.isPending} className={`${btnPrimary} w-full py-3`} data-testid="button-unlock-room">{unlock.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}Unlock room</button>
        </form>
      </div>
    </div>
  );
}

export function RoomPasswordReset({ w, roomId, roomName }: { w: Workshop; roomId: string; roomName: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const change = useChangeRoomPassword();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [confirm, setConfirm] = useState(false);
  const ok = a.length >= 12 && a.length <= 128 && a === b;
  const run = () => change.mutate({ code: w.code, roomId, data: { password: a } }, {
    onSuccess: (nw) => { setA(""); setB(""); setConfirm(false); qc.setQueryData(getGetWorkshopQueryKey(w.code), nw); toast({ title: `${roomName} password reset`, description: "Everyone else must unlock again." }); },
    onError: (er) => { setConfirm(false); toast({ title: "Password not changed", description: apiErrorMessage(er, "Try again."), variant: "destructive" }); },
    onSettled: () => change.reset(),
  });
  return (
    <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); if (ok) setConfirm(true); }} data-testid={`form-reset-password-${roomId}`}>
      <div className="grid grid-cols-2 gap-1.5">
        <input type="password" autoComplete="new-password" maxLength={128} value={a} onChange={(e) => setA(e.target.value)} placeholder="New password" className={`${field} py-1.5 text-xs`} data-testid={`input-new-password-${roomId}`} />
        <input type="password" autoComplete="new-password" maxLength={128} value={b} onChange={(e) => setB(e.target.value)} placeholder="Repeat" className={`${field} py-1.5 text-xs`} data-testid={`input-repeat-password-${roomId}`} />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground flex-1">{a && a.length < 12 ? "At least 12 characters." : b && a !== b ? "Passwords do not match." : "12 to 128 characters."}</span>
        <button disabled={!ok || change.isPending} className={`${btnGhost} py-1.5 text-xs`} data-testid={`button-reset-password-${roomId}`}>{change.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}Reset</button>
      </div>
      <AlertDialog open={confirm} onOpenChange={(v) => !change.isPending && setConfirm(v)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle className="font-display">Reset the password for {roomName}?</AlertDialogTitle>
            <AlertDialogDescription>Every participant who unlocked this room is signed out of it immediately, including a running microphone. The old password stops working and cannot be recovered.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={change.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={change.isPending} onClick={(e) => { e.preventDefault(); run(); }} data-testid="button-confirm-reset-password">{change.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Reset and revoke access</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

export function CollaborationPanel({ w }: { w: Workshop }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const invite = useInviteWorkshopOrganization();
  const remove = useRemoveWorkshopOrganization();
  const [inv, setInv] = useState<AccessInvitation | null>(null);
  const [target, setTarget] = useState<WorkshopParticipantOrganizationsItem | null>(null);
  const parts = w.participantOrganizations ?? [];
  return (
    <div className="space-y-3" data-testid="panel-collaboration">
      <p className="text-xs text-muted-foreground">Invite another organization. Its admin approves the link; its members still need each room's password.</p>
      {parts.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="text-no-partners">Only your organization so far.</p> : (
        <ul className="space-y-1.5">{parts.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm" data-testid={`row-partner-${p.id}`}>
            <Building2 className="h-4 w-4 text-muted-foreground" /><span className="flex-1 truncate">{p.name}</span>
            <button aria-label={`Remove ${p.name}`} onClick={() => setTarget(p)} className="press p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10" data-testid={`button-remove-partner-${p.id}`}><X className="h-4 w-4" /></button>
          </li>
        ))}</ul>
      )}
      <button type="button" disabled={invite.isPending} className={btnGhost} data-testid="button-invite-org"
        onClick={() => { setInv(null); invite.mutate({ code: w.code }, { onSuccess: setInv, onSettled: () => invite.reset(), onError: (er) => toast({ title: "Invitation not created", description: apiErrorMessage(er, "Try again."), variant: "destructive" }) }); }}>
        {invite.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}Create organization invitation
      </button>
      {inv && <InviteReveal inv={inv} what="session collaboration" />}
      <AlertDialog open={!!target} onOpenChange={(v) => !remove.isPending && !v && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle className="font-display flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-destructive" />Stop collaborating with {target?.name}?</AlertDialogTitle>
            <AlertDialogDescription>All members of {target?.name} lose access to this session and its rooms right away, including anyone listening or typing. Their past notes stay in the session.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={remove.isPending} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-remove-partner"
              onClick={(e) => { e.preventDefault(); if (!target) return; remove.mutate({ code: w.code, participantOrganizationId: target.id }, { onSuccess: (nw) => { qc.setQueryData(getGetWorkshopQueryKey(w.code), nw); setTarget(null); toast({ title: "Collaboration revoked" }); }, onError: (er) => toast({ title: "Could not revoke", description: apiErrorMessage(er, "Try again."), variant: "destructive" }) }); }}>
              {remove.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Revoke access
            </AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
