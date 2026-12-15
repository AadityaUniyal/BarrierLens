import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { Brand } from "@/components/product/Brand";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  FocusPath,
  Input,
  Kbd,
  Select,
  Textarea,
} from "@/components/ui";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { DialogDemo, TabsDemo } from "./interactive";

export const metadata: Metadata = {
  title: "Design system — BarrierLens",
  description: "Tokens, components and accessibility rules behind the BarrierLens interface.",
};

const swatches: { group: string; tokens: { name: string; note: string }[] }[] = [
  {
    group: "Surfaces",
    tokens: [
      { name: "bg", note: "Page canvas" },
      { name: "surface", note: "Cards, inputs" },
      { name: "surface-raised", note: "Footers, empty states" },
      { name: "surface-sunken", note: "Code, segmented controls" },
      { name: "border", note: "Decorative dividers" },
      { name: "border-strong", note: "Control boundaries · 3:1" },
    ],
  },
  {
    group: "Text and signal",
    tokens: [
      { name: "fg", note: "Primary text" },
      { name: "fg-muted", note: "Secondary text · 4.5:1" },
      { name: "accent", note: "Primary action fill" },
      { name: "accent-text", note: "Accent as text · 4.5:1" },
      { name: "focus", note: "Focus ring · 3:1" },
    ],
  },
  {
    group: "Status",
    tokens: [
      { name: "info-text", note: "Selection, information" },
      { name: "success-text", note: "Verified within stated scope" },
      { name: "warning-text", note: "Partial, needs review" },
      { name: "danger-text", note: "Barrier, failure" },
    ],
  },
];

function Section({ id, title, intro, children }: { id: string; title: string; intro: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-6 border-t border-border py-12 md:grid-cols-[16rem_1fr]">
      <div>
        <h2 id={id} className="m-0 text-xl font-semibold tracking-tight text-fg">
          {title}
        </h2>
        <p className="m-0 mt-2 text-sm text-fg-muted">{intro}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function DesignSystemPage() {
  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
        <Brand />
        <ThemeToggle />
      </header>

      <main id="main" className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid items-center gap-10 py-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="m-0 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-accent-text">
              Design system
            </p>
            <h1 className="m-0 mt-4 text-display font-semibold">Show the path. Then show where it breaks.</h1>
            <p className="m-0 mt-6 max-w-xl text-base text-fg-muted">
              BarrierLens follows a single idea: a keyboard focus path moving through an interface. Tokens and
              components are built for the product&apos;s own standard: AA contrast in both themes, visible focus,
              native semantics, and no information carried by colour or motion alone.
            </p>
          </div>
          <div className="grid gap-4">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold">Before</span>
                <Badge tone="danger" dot>Keyboard trap</Badge>
              </div>
              <FocusPath state="broken" />
              <p className="m-0 mt-3 text-sm text-fg-muted">Focus loops back to the first field and never reaches the final control.</p>
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold">After</span>
                <Badge tone="success" dot>Path complete</Badge>
              </div>
              <FocusPath state="restored" />
              <p className="m-0 mt-3 text-sm text-fg-muted">Every control is reachable in a predictable order.</p>
            </Card>
          </div>
        </div>

        <Section id="colour" title="Colour tokens" intro="Semantic roles, not raw colours. Every text and control pairing is checked against WCAG 2.2 AA in CI by scripts/verify-design-tokens.mjs.">
          <div className="grid gap-8">
            {swatches.map((group) => (
              <div key={group.group}>
                <h3 className="m-0 mb-3 text-sm font-semibold text-fg-muted">{group.group}</h3>
                <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
                  {group.tokens.map((token) => (
                    <li key={token.name} className="overflow-hidden rounded-md border border-border bg-surface">
                      <span className="block h-14 border-b border-border" style={{ background: `var(--${token.name})` }} />
                      <span className="block px-3 py-2">
                        <code className="block text-xs font-semibold text-fg">--{token.name}</code>
                        <span className="block text-xs text-fg-muted">{token.note}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        <Section id="type" title="Typography" intro="Geist Sans for interface and narrative text, Geist Mono for selectors, keys and aligned numbers. Body text never drops below 14px.">
          <div className="grid gap-5">
            <p className="m-0 text-display font-semibold">Display</p>
            <p className="m-0 text-3xl font-semibold tracking-tight">Page title · 30px</p>
            <p className="m-0 text-xl font-semibold tracking-tight">Section heading · 20px</p>
            <p className="m-0 text-base">Body · 16px. Explanatory prose stays within roughly 65 characters per line.</p>
            <p className="m-0 text-sm text-fg-muted">Supporting · 14px. Metadata, hints and captions.</p>
            <p className="m-0 font-mono text-sm">
              <code>#checkout &gt; button[aria-label=&quot;Continue&quot;]</code>
            </p>
          </div>
        </Section>

        <Section id="buttons" title="Buttons" intro="One primary action per view. Links navigate, buttons act. Loading keeps the label and sets aria-busy.">
          <div className="grid gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary">Run audit</Button>
              <Button>Save target</Button>
              <Button variant="ghost">Skip for now</Button>
              <Button variant="danger">Delete target</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" size="lg">Large</Button>
              <Button variant="primary">Medium</Button>
              <Button variant="primary" size="sm">Small</Button>
              <Button variant="primary" loading>Starting audit</Button>
              <Button disabled>Unavailable</Button>
              <ButtonLink href="/" variant="secondary">Back to home</ButtonLink>
            </div>
          </div>
        </Section>

        <Section id="forms" title="Form fields" intro="Every control has a visible label. Hints and errors are linked with aria-describedby and announced with the field.">
          <div className="grid max-w-lg gap-5">
            <Field label="Target URL" hint="A public page you are allowed to test." required>
              <Input type="url" name="url" placeholder="https://example.com/checkout" />
            </Field>
            <Field label="Journey goal" error="Describe what the user is trying to finish.">
              <Input name="goal" defaultValue="" />
            </Field>
            <Field label="Environment">
              <Select name="env" defaultValue="staging">
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="local">Local fixture</option>
              </Select>
            </Field>
            <Field label="Notes" hint="Optional context for reviewers.">
              <Textarea name="notes" />
            </Field>
          </div>
        </Section>

        <Section id="status" title="Status and feedback" intro="Meaning is carried by words. Colour and icons only reinforce it. Danger alerts interrupt; the rest are polite.">
          <div className="grid gap-5">
            <div className="flex flex-wrap gap-2">
              <Badge>Queued</Badge>
              <Badge tone="info" dot>Running</Badge>
              <Badge tone="success" dot>Completed</Badge>
              <Badge tone="warning" dot>Partial</Badge>
              <Badge tone="danger" dot>Failed</Badge>
              <Badge tone="accent">Example data</Badge>
            </div>
            <Alert tone="info" title="Audit queued">The worker picks it up within a few seconds.</Alert>
            <Alert tone="success" title="Evidence saved">8 steps and 2 findings were recorded.</Alert>
            <Alert tone="warning" title="Partial coverage">Navigation interrupted step 5, so its announcement check was skipped.</Alert>
            <Alert tone="danger" title="Target rejected">Private network addresses cannot be audited.</Alert>
          </div>
        </Section>

        <Section id="containers" title="Containers" intro="Cards group one task. Empty states explain what is missing and offer the next step instead of showing invented data.">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Checkout journey" description="staging · last run 2 hours ago" actions={<Button size="sm" variant="primary">Run audit</Button>} />
              <CardBody>
                <dl className="m-0 grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <dt className="text-fg-muted">Steps</dt>
                    <dd className="m-0 font-mono text-lg font-semibold">8</dd>
                  </div>
                  <div>
                    <dt className="text-fg-muted">Blockers</dt>
                    <dd className="m-0 font-mono text-lg font-semibold text-danger-text">1</dd>
                  </div>
                  <div>
                    <dt className="text-fg-muted">Status</dt>
                    <dd className="m-0"><Badge tone="success" dot>Completed</Badge></dd>
                  </div>
                </dl>
              </CardBody>
            </Card>
            <EmptyState
              icon={<Inbox />}
              title="No audits yet"
              description="Save a target and describe a journey. The first audit takes about a minute."
              action={<Button variant="primary">Start first audit</Button>}
            />
          </div>
        </Section>

        <Section id="interaction" title="Interactive patterns" intro="Native elements first. Tabs use roving tabindex with arrow keys; dialogs use the native modal with focus restoration.">
          <div className="grid gap-8">
            <TabsDemo />
            <div className="flex flex-wrap items-center gap-4">
              <DialogDemo />
              <p className="m-0 text-sm text-fg-muted">
                Press <Kbd>Tab</Kbd> to move, <Kbd>Esc</Kbd> to close.
              </p>
            </div>
          </div>
        </Section>
      </main>
    </div>
  );
}
