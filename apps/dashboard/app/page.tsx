import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ArrowRight,
  Bot,
  Check,
  Clock,
  Download,
  FileClock,
  GitBranch,
  ScrollText,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { LandingHeader } from '@/components/landing/landing-header';
import { LandingFooter } from '@/components/landing/landing-footer';
import { MockDemo } from '@/components/landing/mock-demo';
import { Reveal } from '@/components/landing/reveal';
import { AUTHOR } from '@/components/landing/about';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Zap,
    title: 'Live URLs',
    text: 'Set a method, a path and a response. The address answers as soon as you save.',
  },
  {
    icon: GitBranch,
    title: 'Scenarios and rules',
    text: 'Return a 401 for a wrong password or a 503 during maintenance, decided by the request.',
  },
  {
    icon: FileClock,
    title: 'Version history',
    text: 'Save a snapshot of a project and go back to any earlier one in a single step.',
  },
  {
    icon: Users,
    title: 'Teams and companies',
    text: 'Keep a project to yourself or share it, with owner, admin, member and viewer roles.',
  },
  {
    icon: Clock,
    title: 'Scheduled calls',
    text: 'Have an endpoint called once at a set time, or again and again.',
  },
  {
    icon: ScrollText,
    title: 'Request logs',
    text: 'Every call to your mocks with its method, path, status and response time.',
  },
  {
    icon: Download,
    title: 'Import and export',
    text: 'Bring endpoints in from OpenAPI 3 or Postman, and take them out again.',
  },
];

const STEPS = [
  ['Create a project', 'Name it and, if you like, give it a base path such as /v1.'],
  ['Add endpoints', 'Choose the method, path, status and delay, and write the JSON it returns.'],
  ['Call it', 'Point your frontend or tests at the live address while the real API is built.'],
];

const TEMPLATE = `{
  "id": "{{param.id}}",
  "name": "{{faker.person.fullName}}",
  "email": "{{faker.internet.email}}",
  "joined": "{{faker.date.past}}"
}`;

const OUTPUT = `{
  "id": "42",
  "name": "Maya Rahman",
  "email": "maya.rahman@example.com",
  "joined": "2026-03-11T09:14:27Z"
}`;

/** A block of JSON; placeholders and the values that replace them stand out. */
function Code({ title, children, marks }: { title: string; children: string; marks: RegExp }) {
  return (
    <figure data-lift className="surface h-full overflow-hidden rounded-2xl">
      <figcaption className="text-muted-foreground border-b px-5 py-3 text-xs font-medium">
        {title}
      </figcaption>
      <pre className="text-muted-foreground overflow-x-auto p-5 font-mono text-[13px] leading-6">
        {children.split(marks).map((part, i) =>
          i % 2 ? (
            <span key={i} className="bg-primary/10 text-primary rounded px-1 py-0.5">
              {part}
            </span>
          ) : (
            part
          )
        )}
      </pre>
    </figure>
  );
}

function SectionHeading({ title, children }: { title: string; children?: string }) {
  return (
    <Reveal className="mb-10 max-w-2xl space-y-3">
      <h2 className="text-3xl font-semibold tracking-tight text-balance">{title}</h2>
      {children && <p className="text-muted-foreground text-lg">{children}</p>}
    </Reveal>
  );
}

/** What a chat with the assistant looks like, with the approval it waits for. */
function AssistantTile() {
  return (
    <div
      data-lift
      className="surface grid h-full gap-6 overflow-hidden rounded-2xl p-6 md:grid-cols-2"
    >
      <div>
        <FeatureIcon icon={Bot} />
        <h3 className="mt-5 text-lg font-semibold">An assistant that does the work</h3>
        <p className="text-muted-foreground mt-2 text-sm">
          Ask in your own words and it creates, changes and tests your mocks. Connect Claude,
          ChatGPT or Gemini with your own key. It asks before it deletes anything.
        </p>
      </div>
      <div aria-hidden className="bg-muted/50 space-y-3 self-center rounded-xl border p-4 text-sm">
        <p className="bg-primary text-primary-foreground ml-auto w-fit rounded-2xl rounded-br-md px-3.5 py-2">
          Add a login that fails for wrong passwords
        </p>
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <Check className="text-success size-3.5" /> Created POST /login
        </p>
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <Check className="text-success size-3.5" /> Added the scenario &ldquo;Wrong
          password&rdquo;, 401
        </p>
        <p className="bg-background w-fit rounded-2xl rounded-bl-md border px-3.5 py-2">
          Done. Want me to try it?
        </p>
      </div>
    </div>
  );
}

function FeatureIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="bg-primary/10 text-primary inline-flex size-10 items-center justify-center rounded-xl">
      <Icon className="size-5" />
    </span>
  );
}

export default async function Home() {
  const signedIn = !!(await cookies()).get('token')?.value;
  const start = signedIn ? '/dashboard' : '/auth/register';

  return (
    <div id="top" className="bg-background text-foreground min-h-screen">
      <LandingHeader signedIn={signedIn} />

      <main>
        {/* Hero */}
        <section className="relative -mt-16 overflow-hidden pt-16">
          <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />
          <div
            aria-hidden
            className="animate-float bg-primary/15 pointer-events-none absolute -top-40 left-1/2 h-96 w-[44rem] max-w-full -translate-x-1/2 rounded-full blur-3xl"
          />

          <div className="relative mx-auto max-w-5xl px-4 pt-16 pb-20 text-center sm:px-6 md:pt-24">
            <h1 className="animate-fade-up mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
              Build the frontend before the backend exists
            </h1>
            <p className="animate-fade-up text-muted-foreground mx-auto mt-5 max-w-xl text-lg text-pretty [animation-delay:80ms]">
              MockFlow gives you live API addresses in seconds, with data that looks real and
              answers that change with the request.
            </p>
            <div className="animate-fade-up mt-8 flex flex-wrap justify-center gap-3 [animation-delay:160ms]">
              <Link href={start} className={cn(buttonVariants({ size: 'lg' }), 'group')}>
                {signedIn ? 'Open dashboard' : 'Start for free'}
                <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <a href="#how" className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))}>
                How it works
              </a>
            </div>
            <div className="animate-fade-up mt-14 [animation-delay:260ms]">
              <MockDemo />
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <SectionHeading title="Everything a mock API needs">
            From one fake endpoint to a whole team&apos;s contract, kept in one place.
          </SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Reveal className="sm:col-span-2">
              <AssistantTile />
            </Reveal>
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={((i + 2) % 3) * 70}>
                <div data-lift className="surface h-full rounded-2xl p-6">
                  <FeatureIcon icon={f.icon} />
                  <h3 className="mt-5 font-semibold">{f.title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm">{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Templates */}
        <section id="templates" className="bg-muted/40 scroll-mt-16 border-y">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <SectionHeading title="Write a template, get real-looking data">
              Placeholders are filled in again on every request, so lists and forms look right.
            </SectionHeading>
            <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <Reveal>
                <Code title="What you write" marks={/(\{\{[^}]+\}\})/}>
                  {TEMPLATE}
                </Code>
              </Reveal>
              <ArrowRight className="text-primary mx-auto size-6 rotate-90 md:rotate-0" />
              <Reveal delay={150}>
                <Code title="What GET /users/42 returns" marks={/(?<=: ")([^"]+)(?=")/}>
                  {OUTPUT}
                </Code>
              </Reveal>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="relative scroll-mt-16 overflow-hidden">
          <div aria-hidden className="dot-grid pointer-events-none absolute inset-0" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_50%_at_50%_50%,var(--glow),transparent)]"
          />
          <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <SectionHeading title="Three steps to a live mock" />
            <ol className="grid gap-4 md:grid-cols-3">
              {STEPS.map(([title, text], i) => (
                <li key={title}>
                  <Reveal delay={i * 100} className="h-full">
                    <div data-lift className="surface h-full rounded-2xl p-6">
                      <span className="bg-primary/10 text-primary inline-flex size-10 items-center justify-center rounded-xl font-semibold">
                        {i + 1}
                      </span>
                      <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                      <p className="text-muted-foreground mt-1.5">{text}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Call to action */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <Reveal>
            <div className="from-primary to-info text-primary-foreground hover:shadow-primary/30 relative overflow-hidden rounded-3xl bg-linear-to-br px-6 py-16 text-center transition-shadow duration-300 hover:shadow-2xl sm:px-12">
              <h2 className="text-3xl font-semibold tracking-tight text-balance">
                Your first mock is a minute away
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-lg opacity-90">
                Create a project, add an endpoint and call it.
              </p>
              <Link
                href={start}
                className={cn(
                  buttonVariants({ size: 'lg', variant: 'secondary' }),
                  'bg-background text-foreground hover:bg-background/90 group mt-8'
                )}
              >
                {signedIn ? 'Go to your projects' : 'Create a free account'}
                <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </Reveal>
        </section>

        {/* About */}
        <section id="about" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-20 sm:px-6">
          <Reveal>
            <div
              data-lift
              className="surface flex flex-col gap-6 rounded-2xl p-6 sm:flex-row sm:items-center"
            >
              <span className="from-primary to-info text-primary-foreground flex size-16 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br text-xl font-semibold">
                {AUTHOR.initials}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold">Made by {AUTHOR.name}</h2>
                <p className="text-muted-foreground mt-1 max-w-2xl">
                  MockFlow started from a familiar problem: a frontend that had to wait for its
                  backend.
                </p>
              </div>
              <a
                href={`mailto:${AUTHOR.email}`}
                className={cn(buttonVariants({ variant: 'outline' }))}
              >
                Get in touch
              </a>
            </div>
          </Reveal>
        </section>
      </main>

      <LandingFooter signedIn={signedIn} />
    </div>
  );
}
