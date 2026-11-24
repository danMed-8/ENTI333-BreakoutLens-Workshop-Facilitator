import { useState } from "react";
import { Mic, MicOff, Pause, Play, Square, Loader2, RotateCw, Download, AlertTriangle, Info, UploadCloud } from "lucide-react";
import type { Room } from "@workspace/api-client-react";
import { Checkbox } from "@/components/ui/checkbox";
import { btn, btnGhost } from "@/components/shell";
import { micLiveElsewhere } from "@/lib/bl";
import type { useRoomListening } from "@/hooks/use-room-listening";

type Listening = ReturnType<typeof useRoomListening>;

const clock = (s: number) => { const m = Math.floor(s / 60); const h = Math.floor(m / 60); const ss = String(Math.floor(s % 60)).padStart(2, "0"); return h ? `${h}:${String(m % 60).padStart(2, "0")}:${ss}` : `${m}:${ss}`; };

const LABEL: Record<Listening["status"], string> = { idle: "Not listening", starting: "Starting microphone", listening: "Listening", paused: "Paused", stopped: "Stopped", error: "Needs attention" };

export function RoomListeningCard({ room, l, color, questionLabel }: { room: Room; l: Listening; color: string; questionLabel?: string }) {
  const [consent, setConsent] = useState(false);
  const live = l.status === "listening";
  const otherMic = (l.activeElsewhere || micLiveElsewhere(room)) && l.status !== "listening" && l.status !== "paused" && l.status !== "starting";
  const level = Math.max(0, Math.min(1, l.level || 0));
  const canBegin = consent && l.canStart && !otherMic;
  const bars = 18;

  return (
    <section className="rise rounded-3xl border bg-card overflow-hidden" data-testid="panel-listening" aria-live="polite">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full" style={{ background: live ? color : "hsl(var(--secondary))" }}>
            {live && <span className="absolute inset-0 rounded-full origin-center transition-transform duration-150" style={{ background: color, opacity: 0.25, transform: `scale(${1 + level * 0.6})` }} />}
            {l.status === "starting" ? <Loader2 className="relative h-7 w-7 animate-spin" /> : live ? <Mic className="relative h-7 w-7 text-white" /> : <MicOff className="relative h-7 w-7 text-muted-foreground" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl font-bold" data-testid="status-listening">{LABEL[l.status]}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
              <span className="font-mono" data-testid="text-elapsed">{clock(l.elapsedSeconds)}</span>
              {l.pending > 0 && <span className="inline-flex items-center gap-1" data-testid="text-pending"><UploadCloud className="h-3.5 w-3.5" />{l.error ? "Unsaved" : "Saving"} {l.pending} clip{l.pending === 1 ? "" : "s"}</span>}
              {questionLabel && (live || l.status === "paused") && <span className="truncate text-accent">Linked to: {questionLabel}</span>}
            </div>
            <div className="mt-2 flex items-end gap-[3px] h-5" aria-hidden>
              {Array.from({ length: bars }).map((_, i) => {
                const on = live && level * bars > i;
                return <span key={i} className="w-1.5 rounded-full origin-bottom transition-transform duration-100" style={{ height: "100%", background: on ? color : "hsl(var(--muted))", transform: `scaleY(${on ? 0.35 + ((i * 7) % 10) / 15 : 0.25})` }} />;
              })}
            </div>
          </div>
        </div>

        {otherMic && (
          <p className="mt-4 flex gap-2 rounded-xl bg-secondary p-3 text-sm" data-testid="text-mic-elsewhere"><Info className="h-4 w-4 shrink-0 mt-0.5" />Another device is already listening in {room.name}. Keep one microphone per room so the conversation is not captured twice.</p>
        )}

        {(l.status === "idle" || l.status === "stopped" || (l.status === "error" && !live)) && !otherMic && (
          <label className="mt-4 flex items-start gap-3 rounded-xl border p-3 text-sm cursor-pointer" data-testid="label-consent">
            <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" data-testid="checkbox-consent" />
            <span>Everyone in this room knows the conversation will be transcribed and agrees.</span>
          </label>
        )}
        {!live && <p className="mt-2 text-xs text-muted-foreground">Audio is sent to OpenAI for transcription. Saved notes are shared with this session.</p>}

        {l.error && (
          <div role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="error-listening">
            <div className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />{l.error}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => void l.retry()} className={`${btnGhost} py-1.5 text-foreground`} data-testid="button-retry-upload"><RotateCw className="h-4 w-4" />Retry upload</button>
              {l.unsavedAudio && <button type="button" onClick={l.downloadPending} className={`${btnGhost} py-1.5 text-foreground`} data-testid="button-download-unsaved"><Download className="h-4 w-4" />Download unsaved audio</button>}
            </div>
          </div>
        )}
        {!l.error && l.unsavedAudio && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-secondary p-3 text-sm" data-testid="text-unsaved">
            <span className="flex-1">Some audio has not been saved yet.</span>
            <button type="button" onClick={() => void l.retry()} className={`${btnGhost} py-1.5`} data-testid="button-retry-upload-unsaved"><RotateCw className="h-4 w-4" />Retry upload</button>
            <button type="button" onClick={l.downloadPending} className={`${btnGhost} py-1.5`} data-testid="button-download-unsaved-pending"><Download className="h-4 w-4" />Download</button>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {live ? (
            <>
              <button type="button" onClick={() => void l.pause()} className={`${btn} flex-1 bg-secondary hover:bg-secondary/80 py-3`} data-testid="button-pause-listening"><Pause className="h-4 w-4" />Pause</button>
              <button type="button" onClick={() => void l.stop()} className={`${btnGhost} py-3`} data-testid="button-stop-listening"><Square className="h-4 w-4" />Stop</button>
            </>
          ) : l.status === "paused" ? (
            <>
              <button type="button" onClick={() => void l.start()} disabled={otherMic} className={`${btn} flex-1 py-3 text-white`} style={{ background: color }} data-testid="button-resume-listening"><Play className="h-4 w-4" />Resume</button>
              <button type="button" onClick={() => void l.stop()} className={`${btnGhost} py-3`} data-testid="button-stop-listening"><Square className="h-4 w-4" />Stop</button>
            </>
          ) : l.status === "starting" ? (
            <>
              <button type="button" disabled className={`${btn} flex-1 py-3 bg-secondary`}><Loader2 className="h-4 w-4 animate-spin" />Starting...</button>
              <button type="button" onClick={() => void l.stop()} className={btnGhost} data-testid="button-cancel-listening">Cancel</button>
            </>
          ) : (
            <button type="button" onClick={() => void l.start()} disabled={!canBegin} className={`${btn} flex-1 py-3.5 text-base text-white`} style={{ background: color }} data-testid="button-start-listening"><Mic className="h-5 w-5" />{l.status === "stopped" ? "Start listening again" : "Start listening"}</button>
          )}
        </div>
      </div>
      <details className="border-t bg-secondary/40 px-5 py-3 text-xs text-muted-foreground" data-testid="details-listening-notice">
        <summary className="cursor-pointer">How listening works</summary>
        <ul className="mt-2 list-disc pl-4 space-y-1">
          <li>The transcript is saved roughly every 20 seconds while this tab stays open and visible. It pauses if you hide the tab or navigate away.</li>
          <li>BreakoutLens does not keep raw audio after processing. The AI provider receives the audio, and transcription uses credits.</li>
          <li>Transcripts are shared with anyone holding the session code. Speakers are not identified.</li>
          <li>If the browser blocks the microphone, allow access in the address bar, or open the app in its own tab.</li>
        </ul>
      </details>
    </section>
  );
}
