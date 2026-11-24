import { Link } from "wouter";
import { ChevronDown, LayoutGrid, DoorOpen, FileText, Mic } from "lucide-react";
import type { Workshop } from "@workspace/api-client-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { roomColor, micLiveElsewhere } from "@/lib/bl";

type Active = "session" | "rooms" | "summary";

export function WorkshopNav({ w, active, roomId }: { w: Workshop; active: Active; roomId?: string }) {
  const tab = (on: boolean) => `press inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`;
  const current = w.rooms.find((r) => r.id === roomId);
  return (
    <div className="no-print mb-6 flex flex-wrap items-center gap-3" data-testid="nav-workshop">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Session <span className="text-foreground">{w.code}</span></div>
        <div className="font-display font-bold truncate" data-testid="text-nav-title">{w.title}</div>
      </div>
      <nav className="flex items-center gap-1 rounded-full border bg-card p-1" aria-label="Session navigation">
        <Link href={`/workshops/${w.code}`} className={tab(active === "session")} data-testid="tab-session"><LayoutGrid className="h-4 w-4" />Session</Link>
        <DropdownMenu>
          <DropdownMenuTrigger className={tab(active === "rooms")} data-testid="tab-rooms">
            <DoorOpen className="h-4 w-4" /><span className="max-w-[8rem] truncate">{current ? current.name : "Rooms"}</span><ChevronDown className="h-3.5 w-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[14rem]">
            <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Open a room</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {w.rooms.map((r, i) => (
              <DropdownMenuItem key={r.id} asChild>
                <Link href={`/workshops/${w.code}/rooms/${r.id}`} className="flex items-center gap-2 cursor-pointer" data-testid={`menu-room-${r.id}`}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: roomColor(i) }} />
                  <span className="flex-1">{r.name}</span>
                  {micLiveElsewhere(r) && <Mic className="h-3.5 w-3.5 text-accent" />}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Link href={`/workshops/${w.code}/synthesis`} className={tab(active === "summary")} data-testid="tab-summary"><FileText className="h-4 w-4" />Summary</Link>
      </nav>
    </div>
  );
}
