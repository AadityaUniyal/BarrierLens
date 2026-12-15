import Link from "next/link";
import { ArrowRight, EyeOff, KeyRound, MessageSquareOff, Repeat } from "lucide-react";
import { Brand } from "@/components/product/Brand";
import { JourneyDemo } from "@/components/product/JourneyDemo";
import { Badge, ButtonLink, Card, FocusPath } from "@/components/ui";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const checks = [
  {
    Icon: Repeat,
    title: "Keyboard traps",
    wcag: "2.1.2",
    body: "Focus that enters a region and cannot leave, found by analysing the recorded focus graph for closed loops.",
  },
  {
    Icon: EyeOff,
    title: "Unreachable controls",
    wcag: "2.1.1 · 2.4.3",
    body: "Visible, interactive elements that Tab never reaches, or reaches in an order that breaks the task.",
  },
  {
    Icon: KeyRound,
    title: "Accessible names",
    wcag: "4.1.2 · 2.5.3",
    body: "Missing, empty or misleading names, with the provenance of where each name was computed from.",
  },
  {
    Icon: MessageSquareOff,
    title: "Silent changes",
    wcag: "4.1.3",
    body: "Content that changes after an action without any announcement a screen reader would hear.",
  },
];

const workflow = [
  ["Describe a journey", "Enter a site you are authorized to test and the task a user needs to finish, such as checkout."],
  ["Watch it explored", "A queued worker drives a real browser with the keyboard and records every focus movement."],
  ["Inspect the evidence", "Each finding links to the exact step, element and detector data that produced it."],
];

function SectionIntro({ id, kicker, title, children }: { id?: string; kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="m-0 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-accent-text">{kicker}</p>
      <h2 id={id} className="m-0 mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h2>
      {children && <p className="m-0 mt-4 text-lg text-fg-muted">{children}</p>}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Brand />
          <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
            <a href="#how" className="hidden min-h-10 items-center rounded-md px-3 text-sm font-medium text-fg-muted hover:text-fg md:inline-flex">
              How it works
            </a>
            <a href="#checks" className="hidden min-h-10 items-center rounded-md px-3 text-sm font-medium text-fg-muted hover:text-fg md:inline-flex">
              What it checks
            </a>
            <Link href="/design" className="hidden min-h-10 items-center rounded-md px-3 text-sm font-medium text-fg-muted hover:text-fg md:inline-flex">
              Design system
            </Link>
            <ButtonLink href="/dashboard" size="sm">
              Open workspace
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main id="main">
        <section aria-labelledby="hero-title" className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-16 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
          <div>
            <Badge tone="accent">Development preview</Badge>
            <h1 id="hero-title" className="m-0 mt-6 text-display font-semibold text-balance">
              Make every <span className="text-accent-text">next step</span> possible.
            </h1>
            <p className="m-0 mt-6 max-w-xl text-lg text-fg-muted">
              A page can look right and still leave someone behind. BarrierLens follows the journeys that matter with a real keyboard,
              finds where focus breaks, and gives developers evidence they can reproduce.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="#demo" variant="primary" size="lg">
                Try the example
              </ButtonLink>
              <ButtonLink href="/dashboard/audits/new" size="lg">
                Audit your site
                <ArrowRight aria-hidden="true" />
              </ButtonLink>
            </div>
            <p className="m-0 mt-5 text-sm text-fg-muted">Clear evidence. Honest limits. No invented scores.</p>
          </div>
          <JourneyDemo />
        </section>

        <section id="evidence" aria-labelledby="evidence-title" className="scroll-mt-20 border-t border-border bg-surface-raised">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-2">
            <SectionIntro id="evidence-title" kicker="The problem" title="The barrier is in the journey, not the screenshot.">
              A button can have a name and a dialog can look complete. What matters is what happens when someone tries to move past it.
              BarrierLens records the path focus actually takes and shows where it stops.
            </SectionIntro>
            <div className="grid gap-4">
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Recorded path</span>
                  <Badge tone="danger" dot>
                    Focus returns to Email
                  </Badge>
                </div>
                <FocusPath state="broken" />
                <ol className="m-0 mt-4 grid gap-1 pl-5 text-sm text-fg-muted">
                  <li>Tab from Email to Payment details.</li>
                  <li>Tab to Continue.</li>
                  <li>Tab again: focus returns to Email instead of the order summary.</li>
                </ol>
              </Card>
              <p className="m-0 text-sm text-fg-muted">
                An observation starts a diagnosis. Inspect the tested actions and escape paths before concluding that a trap exists.
              </p>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-20">
          <SectionIntro id="how-title" kicker="How it works" title="From one task to reproducible evidence." />
          <ol className="m-0 mt-12 grid list-none gap-6 p-0 md:grid-cols-3">
            {workflow.map(([title, body], index) => (
              <li key={title} className="relative border-t-2 border-accent pt-6">
                <span className="font-mono text-sm font-semibold text-accent-text">0{index + 1}</span>
                <h3 className="m-0 mt-2 text-lg font-semibold">{title}</h3>
                <p className="m-0 mt-2 text-fg-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="checks" aria-labelledby="checks-title" className="scroll-mt-20 border-t border-border bg-surface-raised">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <SectionIntro id="checks-title" kicker="What it checks" title="Four detectors, each mapped to WCAG.">
              Every finding carries its evidence tier: proven by graph analysis, observed during the run, or suspected and awaiting review.
            </SectionIntro>
            <ul className="m-0 mt-12 grid list-none gap-4 p-0 sm:grid-cols-2">
              {checks.map(({ Icon, title, wcag, body }) => (
                <li key={title}>
                  <Card className="h-full p-6">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex size-10 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <Badge>WCAG {wcag}</Badge>
                    </div>
                    <h3 className="m-0 mt-4 text-lg font-semibold">{title}</h3>
                    <p className="m-0 mt-2 text-sm text-fg-muted">{body}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="limits-title" className="mx-auto grid max-w-6xl gap-10 px-6 py-20 lg:grid-cols-2">
          <SectionIntro id="limits-title" kicker="Confidence needs context" title="Evidence you can inspect. Limits you can see." />
          <div className="grid gap-4 text-fg-muted">
            <p className="m-0">
              Automated checks do not establish complete accessibility or legal compliance. Results cover the recorded journey, and
              untested criteria stay marked as not evaluated in every report.
            </p>
            <p className="m-0">
              Source repair and public sharing stay disabled until their verification and access controls are ready. No simulated
              production results.
            </p>
            <a
              href="https://www.w3.org/WAI/test-evaluate/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1 font-semibold text-accent-text underline-offset-4 hover:underline"
            >
              How accessibility evaluation works (W3C)
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        </section>

        <section aria-labelledby="cta-title" className="border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-16">
            <div>
              <h2 id="cta-title" className="m-0 text-2xl font-semibold tracking-tight">
                Start with one important journey.
              </h2>
              <p className="m-0 mt-2 text-fg-muted">Create an account, run an audit, and inspect what actually happened.</p>
            </div>
            <ButtonLink href="/dashboard/audits/new" variant="primary" size="lg">
              Open the workspace
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-fg-muted">
          <Brand />
          <span>Built for a more accessible web · Development preview</span>
          <ThemeToggle />
        </div>
      </footer>
    </div>
  );
}
