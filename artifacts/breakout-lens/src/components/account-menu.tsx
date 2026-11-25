import { Link } from "wouter";
import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Settings2, Building2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAccount, clearPrivateState, basePath } from "@/lib/auth";

export function AccountMenu() {
  const { signOut } = useClerk();
  const qc = useQueryClient();
  const account = useAccount();
  const a = account.data;
  const initials = (a?.name || a?.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("");
  const out = async () => { clearPrivateState(qc); await signOut({ redirectUrl: basePath || "/" }); };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="press ml-1 grid h-8 w-8 place-items-center rounded-full bg-accent text-accent-foreground font-mono text-xs font-semibold" aria-label="Account" data-testid="button-account-menu">{initials || "?"}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[16rem]">
        <DropdownMenuLabel className="font-normal">
          <div className="text-sm font-semibold truncate" data-testid="text-account-name">{a?.name || "Signed in"}</div>
          <div className="text-xs text-muted-foreground truncate" data-testid="text-account-email">{a?.email}</div>
        </DropdownMenuLabel>
        {(a?.organizations.length ?? 0) > 0 && <DropdownMenuSeparator />}
        {a?.organizations.map((o) => (
          <DropdownMenuItem key={o.id} asChild>
            <Link href={`/organizations/${o.id}/access`} className="flex items-center gap-2 cursor-pointer" data-testid={`menu-org-access-${o.id}`}>
              <Building2 className="h-4 w-4 text-muted-foreground" /><span className="flex-1 truncate">{o.name}</span>
              <span className="text-[10px] font-mono uppercase text-muted-foreground">{o.role ?? "member"}</span><Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={out} className="cursor-pointer" data-testid="button-sign-out"><LogOut className="h-4 w-4" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
