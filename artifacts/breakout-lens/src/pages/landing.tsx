import { Link } from "wouter";
import { ArrowRight, Mic, Building2, KeyRound, Sparkles, FileText, ShieldCheck, Users } from "lucide-react";
import { Shell, btnPrimary, btnGhost } from "@/components/shell";
import { usePageTitle, roomColor } from "@/lib/bl";

const ROOMS = ["Pricing", "Onboarding", "Risks"];

export default function Landing() {
  usePageTitle("BreakoutLens", "A voice-first workshop companion for small teams. Private sessions per organization, password-protected rooms.");
  return (
    <Shell>
      <section className="mx-auto max-w-5xl grid lg:grid-cols-[1.2fr_1fr] gap-10 items-center pt-4">
        <div className="rise">
          <div className="text-xs font-mono uppercase tracking-widest text-accent">Workshop companion for small teams</div>
          <h1 className="font-display text-5xl sm:text-6xl font-extrabold leading-[0.98] mt-3">Let the rooms talk.<br /><span className="text-accent">We'll keep the thread.</span></h1>
          <p className="mt-5 text-lg text-muted-foreground max-w-xl">One shared microphone per breakout room. An expert-informed coach when you ask. One summary across every room, shaped to what the session was for.</p>
          <div className="mt-7 flex flex-wrap gap-2">
            <Link href="/sign-up" className={`${btnPrimary} py-3 px-5 text-base`} data-testid="link-landing-sign-up">Create an account<ArrowRight className="h-4 w-4" /></Link>
            <Link href="/sign-in" className={`${btnGhost} py-3 px-5 text-base`} data-testid="link-landing-sign-in">Sign in</Link>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Accounts are required. Plans are a demo subscription only: no payments or charges.</p>
        </div>
        <div className="rise relative rounded-[2rem] bg-primary text-primary-foreground p-6" style={{ animationDelay: "100ms" }} aria-hidden>
          <div className="text-xs font-mono uppercase opacity-60">Session K7Q2XM · Stage 2 of 3</div>
          <div className="font-display text-xl font-bold mt-1">Challenge assumptions</div>
          <div className="mt-5 space-y-2.5">
            {ROOMS.map((r, i) => (
              <div key={r} className="flex items-center gap-3 rounded-2xl bg-primary-foreground/10 px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: roomColor(i) }} />
                <span className="flex-1 text-sm font-medium">{r}</span>
                {i === 0 ? <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase text-accent"><span className="h-1.5 w-1.5 rounded-full bg-accent pulse-dot" />Listening</span>
                  : <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase opacity-60"><KeyRound className="h-3 w-3" />Password</span>}
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-2xl bg-accent text-accent-foreground p-4 text-sm"><Sparkles className="inline h-4 w-4 mr-1" />Two rooms assume customers will switch. Nobody has asked what it costs them to.</div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl mt-20">
        <h2 className="font-display text-3xl font-extrabold">Session, rooms, summary.</h2>
        <div className="mt-6 grid md:grid-cols-[1.3fr_1fr_1fr] gap-4">
          {[
            { i: Mic, t: "Rooms listen", d: "Each room runs on one shared device. Speech becomes notes every so often; typed and pasted notes sit alongside." },
            { i: Sparkles, t: "Coach on request", d: "Ask for a nudge and get one or two sharp questions. Nothing runs automatically." },
            { i: FileText, t: "One summary", d: "Decision, research, action plan or minutes, with every claim linked to what a room said." },
          ].map(({ i: I, t, d }, n) => (
            <div key={t} className={`rise rounded-3xl border p-6 ${n === 0 ? "bg-card" : "bg-secondary/60"}`} style={{ animationDelay: `${n * 60}ms` }}>
              <I className="h-5 w-5 text-accent" /><h3 className="font-display text-lg font-bold mt-3">{t}</h3><p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl mt-20 grid lg:grid-cols-[1fr_1.4fr] gap-8 items-start">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-accent">Privacy model</div>
          <h2 className="font-display text-3xl font-extrabold mt-2">Private discussions, without the friction.</h2>
          <p className="mt-3 text-muted-foreground">A session code alone opens nothing. Three layers decide who reads what.</p>
        </div>
        <ol className="space-y-3">
          {[
            { i: Building2, t: "Your organization owns the session", d: "Only members of the owning organization, and organizations the organizer invites, can see it." },
            { i: KeyRound, t: "Every room has its own password", d: "Generated when the session starts and shown once. Members unlock a room for their own login; the organizer can reset it." },
            { i: Users, t: "Cross-room reports need every room", d: "Only people with access to all rooms read cross-room summaries. Only the original organizer generates them." },
          ].map(({ i: I, t, d }, n) => (
            <li key={t} className="flex gap-4 rounded-2xl border bg-card p-5">
              <span className="font-mono text-xs text-muted-foreground pt-1">0{n + 1}</span>
              <div><div className="flex items-center gap-2 font-semibold"><I className="h-4 w-4 text-accent" />{t}</div><p className="mt-1 text-sm text-muted-foreground">{d}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-5xl mt-20 mb-6 rounded-[2rem] border-2 border-dashed p-8 sm:p-10 flex flex-wrap items-center gap-6">
        <ShieldCheck className="h-8 w-8 text-accent" />
        <div className="flex-1 min-w-[240px]">
          <h2 className="font-display text-2xl font-extrabold">Got an invitation link?</h2>
          <p className="text-sm text-muted-foreground mt-1">Open it, then sign in with the email it was made for. It works once.</p>
        </div>
        <Link href="/accept-invite" className={btnGhost} data-testid="link-landing-accept">Accept an invitation<ArrowRight className="h-4 w-4" /></Link>
      </section>
    </Shell>
  );
}
