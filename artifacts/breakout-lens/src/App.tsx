import { useEffect, useRef, type ReactNode } from 'react';
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import Join from '@/pages/join';
import Monitor from '@/pages/monitor';
import Room from '@/pages/room';
import SynthesisPage from '@/pages/synthesis';
import OrganizationPage from '@/pages/organization';
import OrgAccessPage from '@/pages/org-access';
import Landing from '@/pages/landing';
import AcceptInvite from '@/pages/accept-invite';
import { LensMark } from '@/components/shell';
import { protect, clearPrivateState } from '@/lib/auth';
import { Route, Switch, Redirect, Link, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } });

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const ink = 'hsl(222 38% 14%)';
const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: 'hsl(222 52% 20%)',
    colorForeground: ink,
    colorMutedForeground: 'hsl(222 12% 38%)',
    colorDanger: 'hsl(356 70% 46%)',
    colorBackground: 'hsl(40 40% 99%)',
    colorInput: 'hsl(40 40% 99%)',
    colorInputForeground: ink,
    colorNeutral: ink,
    fontFamily: "'DM Sans', sans-serif",
    borderRadius: '0.75rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[hsl(40_40%_99%)] rounded-3xl w-[440px] max-w-full overflow-hidden border border-[hsl(38_18%_84%)] shadow-[0_30px_80px_-40px_hsl(222_52%_20%/0.45)]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: "text-[hsl(222_38%_14%)] font-['Bricolage_Grotesque'] text-2xl font-extrabold tracking-tight",
    headerSubtitle: 'text-[hsl(222_12%_38%)]',
    socialButtonsBlockButtonText: 'text-[hsl(222_38%_14%)] font-medium',
    formFieldLabel: 'text-[hsl(222_38%_14%)] font-medium',
    footerActionLink: 'text-[hsl(12_82%_48%)] font-semibold hover:text-[hsl(12_82%_40%)]',
    footerActionText: 'text-[hsl(222_12%_38%)]',
    dividerText: 'text-[hsl(222_12%_38%)]',
    identityPreviewEditButton: 'text-[hsl(12_82%_48%)]',
    formFieldSuccessText: 'text-[hsl(174_52%_28%)]',
    alertText: 'text-[hsl(222_38%_14%)]',
    logoBox: 'h-12 justify-center',
    logoImage: 'h-12 w-12',
    socialButtonsBlockButton: 'border border-[hsl(38_18%_80%)] bg-[hsl(40_30%_96%)] hover:bg-[hsl(40_28%_90%)] rounded-xl',
    formButtonPrimary: 'bg-[hsl(222_52%_20%)] text-[hsl(42_33%_97%)] hover:bg-[hsl(222_52%_26%)] rounded-xl normal-case text-sm font-semibold',
    formFieldInput: 'border border-[hsl(38_18%_80%)] bg-[hsl(40_40%_99%)] text-[hsl(222_38%_14%)] rounded-xl',
    footerAction: 'bg-[hsl(40_30%_94%)] py-3',
    dividerLine: 'bg-[hsl(38_18%_84%)]',
    alert: 'bg-[hsl(12_82%_56%/0.08)] border border-[hsl(12_82%_56%/0.3)] rounded-xl',
    otpCodeFieldInput: 'border border-[hsl(38_18%_80%)] text-[hsl(222_38%_14%)]',
    formFieldRow: 'gap-2',
    main: 'gap-5',
  },
};

function AuthFrame({ children, kicker }: { children: ReactNode; kicker: string }) {
  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-[1fr_1.1fr] bg-background">
      <aside className="hidden lg:flex flex-col justify-between bg-primary text-primary-foreground p-10 relative overflow-hidden">
        <Link href="/" className="flex items-center gap-2.5"><LensMark size={28} /><span className="font-display font-extrabold text-lg">BreakoutLens</span></Link>
        <div className="relative z-10 max-w-md">
          <div className="text-xs font-mono uppercase tracking-widest text-accent">{kicker}</div>
          <p className="font-display text-4xl font-extrabold leading-[1.05] mt-3">Private discussions. Shared insights.</p>
          <p className="mt-4 text-sm opacity-75">Accounts keep sessions inside your organization. Room passwords keep each discussion with the people in it.</p>
        </div>
        <div className="absolute -right-32 -bottom-32 h-96 w-96 rounded-full lens-ring spin-slow opacity-30" />
        <p className="relative z-10 text-xs opacity-60">Demo subscription only. No payments or charges.</p>
      </aside>
      <div className="flex items-center justify-center px-4 py-10">{children}</div>
    </div>
  );
}

function SignInPage() {
  return (
    <AuthFrame kicker="Welcome back">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </AuthFrame>
  );
}

function SignUpPage() {
  return (
    <AuthFrame kicker="New account">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </AuthFrame>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        clearPrivateState(qc, prevUserIdRef.current === null && userId !== null);
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in"><Redirect to="/dashboard" /></Show>
      <Show when="signed-out"><Landing /></Show>
    </>
  );
}

const PHome = protect(Home);
const PJoin = protect(Join);
const PMonitor = protect(Monitor);
const PRoom = protect(Room);
const PSynth = protect(SynthesisPage);
const POrg = protect(OrganizationPage);
const POrgAccess = protect(OrgAccessPage);

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/accept-invite" component={AcceptInvite} />
        <Route path="/dashboard" component={PHome} />
        <Route path="/join" component={PJoin} />
        <Route path="/workshops/:code/rooms/:roomId" component={PRoom} />
        <Route path="/workshops/:code/synthesis" component={PSynth} />
        <Route path="/workshops/:code" component={PMonitor} />
        <Route path="/organizations/:organizationId/access" component={POrgAccess} />
        <Route path="/organizations/:organizationId" component={POrg} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: 'Sign in to BreakoutLens', subtitle: 'Your organization\u2019s sessions are waiting' } },
        signUp: { start: { title: 'Create your account', subtitle: 'Private workshops for your organization' } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Router />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
