import { useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, Loader2, MonitorPlay } from "lucide-react";
import { useGetWorkshop, getGetWorkshopQueryKey } from "@workspace/api-client-react";
import { Shell, btnPrimary, field, Skel } from "@/components/shell";
import { usePageTitle, getName, setName, roomColor, setLastContext } from "@/lib/bl";

export default function Join() {
  usePageTitle("Join a breakout room", "Enter a workshop code, pick your room and start contributing.");
  const search = new URLSearchParams(useSearch());
  const [, nav] = useLocation();
  const [code, setCode] = useState((search.get("code") ?? "").toUpperCase());
  const [roomId, setRoomId] = useState(search.get("room") ?? "");
  const [name, setNm] = useState(getName());
  const [debounced, setDebounced] = useState(code);
  useEffect(() => { const t = setTimeout(() => setDebounced(code.trim()), 350); return () => clearTimeout(t); }, [code]);

  const ws = useGetWorkshop(debounced, { query: { enabled: debounced.length >= 4, queryKey: getGetWorkshopQueryKey(debounced), retry: false, refetchOnWindowFocus: false } });
  const w = code.trim() === debounced ? ws.data : undefined;

  const go = () => {
    if (!w || !w.rooms.some((room) => room.id === roomId)) return;
    setName(name.trim());
    setLastContext({ code: w.code, roomId, role: "participant", title: w.title });
    nav(`/workshops/${w.code}/rooms/${roomId}`);
  };

  return (
    <Shell crumb="Join">
      <div className="mx-auto max-w-xl rise">
        <h1 className="font-display text-4xl font-extrabold">Join your breakout room</h1>
        <p className="text-muted-foreground mt-2">Your facilitator shared a code. Sessions open for members of the organizations taking part; each room asks for its password.</p>
        <form className="mt-8 rounded-3xl border bg-card p-6 space-y-5" onSubmit={(e) => { e.preventDefault(); go(); }}>
          <label className="block"><span className="text-xs font-medium text-muted-foreground">Workshop code</span>
            <input data-testid="input-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="K7Q2XM" className={`${field} mt-1 text-2xl font-mono tracking-[0.3em] uppercase py-3`} /></label>

          {debounced.length >= 4 && ws.isLoading && <Skel className="h-24" />}
          {ws.isError && <p className="text-sm text-destructive" data-testid="text-code-error">{(ws.error as { status?: number })?.status === 403 ? "Your organization\u2019s access to this session is paused or not allowed." : "No session with that code is shared with your organizations."}</p>}
          {w && (
            <div className="rise">
              <div className="text-sm"><b data-testid="text-workshop-title">{w.title}</b> <span className="text-muted-foreground">· {w.stages[w.currentStage]}</span></div>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {w.rooms.map((r, i) => (
                  <button type="button" key={r.id} data-testid={`button-room-${r.id}`} onClick={() => setRoomId(r.id)}
                    className={`press rounded-xl border p-3 text-left transition-all ${roomId === r.id ? "ring-2 ring-offset-2 ring-offset-card" : "hover:bg-secondary"}`}
                    style={roomId === r.id ? { ["--tw-ring-color" as string]: roomColor(i), borderColor: roomColor(i) } : undefined}>
                    <span className="block h-1.5 w-8 rounded-full mb-2" style={{ background: roomColor(i) }} />
                    <div className="font-medium text-sm">{r.name}</div>
                    <div className="text-xs text-muted-foreground">{r.submissions.length} ideas</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="block"><span className="text-xs font-medium text-muted-foreground">Your name (optional)</span>
            <input data-testid="input-name" maxLength={80} value={name} onChange={(e) => setNm(e.target.value)} placeholder="Leave blank to stay anonymous" className={`${field} mt-1`} /></label>

          <button data-testid="button-join" disabled={!w || !w.rooms.some((room) => room.id === roomId)} className={`${btnPrimary} w-full py-3`}>
            {ws.isFetching && !w ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Enter room
          </button>
          {w && <Link href={`/workshops/${w.code}`} data-testid="link-facilitator" className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><MonitorPlay className="h-3.5 w-3.5" />Open the session overview instead</Link>}
        </form>
      </div>
    </Shell>
  );
}
