import type { ReactNode } from "react";
import { Link } from "wouter";
import { Check, Copy, Cpu, Sparkles, ShieldCheck, RotateCw } from "lucide-react";
import { Show } from "@clerk/react";
import { AccountMenu } from "@/components/account-menu";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { isAI } from "@/lib/bl";

export function LensMark({ size = 30 }: { size?: number }) {
  return (
    <span className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <span className="absolute inset-0 rounded-full lens-ring spin-slow" />
      <span className="absolute rounded-full bg-background" style={{ inset: size * 0.16 }} />
      <span className="relative rounded-full bg-primary" style={{ width: size * 0.3, height: size * 0.3 }} />
    </span>
  );
}

export function Shell({ children, crumb }: { children: ReactNode; crumb?: ReactNode }) {
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-14 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5 press" data-testid="link-home">
            <LensMark size={26} />
            <span className="font-display font-extrabold text-lg">BreakoutLens</span>
          </Link>
          {crumb && <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground min-w-0 truncate">/ {crumb}</div>}
          <nav className="ml-auto flex items-center gap-1 text-sm">
            <Show when="signed-in">
              <Link href="/dashboard" className="px-3 py-1.5 rounded-full hover:bg-secondary transition-colors" data-testid="nav-dashboard">Sessions</Link>
              <Link href="/join" className="px-3 py-1.5 rounded-full bg-primary text-primary-foreground press" data-testid="nav-join">Join</Link>
              <AccountMenu />
            </Show>
            <Show when="signed-out">
              <Link href="/sign-in" className="px-3 py-1.5 rounded-full hover:bg-secondary transition-colors" data-testid="nav-sign-in">Sign in</Link>
              <Link href="/sign-up" className="px-3 py-1.5 rounded-full bg-primary text-primary-foreground press" data-testid="nav-sign-up">Create account</Link>
            </Show>
          </nav>
        </div>
      </header>
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-8">{children}</main>
      <footer className="border-t py-5 text-xs text-muted-foreground">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> Private by account. Sessions are visible only to members of the owning and invited organizations, and each room&rsquo;s notes and transcripts open only with that room&rsquo;s password.
        </div>
      </footer>
    </div>
  );
}

export function SourceBadge({ source }: { source?: string }) {
  if (!source) return null;
  const ai = isAI(source);
  return (
    <span data-testid="badge-source" title={source}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-mono uppercase tracking-wide border ${ai ? "bg-accent/10 text-accent border-accent/30" : "bg-secondary text-muted-foreground"}`}>
      {ai ? <Sparkles className="h-3 w-3" /> : <Cpu className="h-3 w-3" />}
      {ai ? "AI generated" : "Deterministic"}
    </span>
  );
}

export function CopyButton({ text, label, testId, className = "" }: { text: string; label: string; testId: string; className?: string }) {
  const [done, setDone] = useState(false);
  const { toast } = useToast();
  return (
    <button data-testid={testId} className={`press inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm hover:bg-secondary transition-colors ${className}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true); setTimeout(() => setDone(false), 1600);
          toast({ title: "Copied", description: label });
        } catch {
          toast({ title: "Copy failed", description: "Your browser blocked clipboard access.", variant: "destructive" });
        }
      }}>
      {done ? <Check className="h-3.5 w-3.5 text-[hsl(174_52%_34%)]" /> : <Copy className="h-3.5 w-3.5" />}
      {label}
    </button>
  );
}

export function Skel({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-muted ${className}`} />;
}

export function ErrorState({ title, onRetry, children }: { title: string; onRetry?: () => void; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md text-center py-16 rise" data-testid="state-error">
      <div className="mx-auto mb-5 opacity-60"><LensMark size={48} /></div>
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">Check the code, or try again in a moment.</p>
      <div className="mt-5 flex justify-center gap-2">
        {onRetry && <button onClick={onRetry} data-testid="button-retry" className="press inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm"><RotateCw className="h-4 w-4" />Retry</button>}
        {children}
      </div>
    </div>
  );
}

export const btn = "press inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none";
export const btnPrimary = `${btn} bg-primary text-primary-foreground hover:bg-primary/90`;
export const btnAccent = `${btn} bg-accent text-accent-foreground hover:bg-accent/90`;
export const btnGhost = `${btn} border bg-card hover:bg-secondary`;
export const field = "w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm outline-none transition focus:border-ring focus:ring-4 focus:ring-ring/15 placeholder:text-muted-foreground/70";
