import Link from "next/link";
import { Brand } from "@/components/product/Brand";
import { JourneyDemo } from "@/components/product/JourneyDemo";
export default function HomePage() {
  return (
    <>
      <header className="wrap site-nav">
        <Brand />
        <nav aria-label="Main navigation">
          <a href="#workflow">How it works</a>
          <a href="#evidence">Evidence</a>
          <Link className="button" href="/dashboard">
            Open workspace ↗
          </Link>
        </nav>
      </header>
      <main id="main" className="wrap">
        <section className="hero">
          <div>
            <div className="eyebrow">
              Accessibility, beyond the first screen
            </div>
            <h1>
              Make every
              <br />
              <em>next step</em>
              <br />
              possible.
            </h1>
            <p>
              A page can look right and still leave someone behind. Find
              keyboard barriers in the journeys that matter—and give developers
              evidence they can use.
            </p>
            <div className="actions">
              <a className="button primary" href="#demo">
                Explore the example ↓
              </a>
              <Link className="button" href="/dashboard/studio">
                Audit your site ↗
              </Link>
            </div>
            <p className="hero-note">
              Development preview · Clear evidence. Honest limits.
            </p>
          </div>
          <JourneyDemo />
        </section>
        <section className="section split" id="evidence">
          <div className="section-head">
            <div className="eyebrow">01 / Reveal the invisible</div>
            <h2>
              The problem is in
              <br />
              the journey.
            </h2>
            <p>
              A button may have a name. A dialog may look complete. What happens
              when someone tries to move beyond it?
            </p>
            <p>
              BarrierLens records interactions and inspects focus behavior,
              accessible names, and dynamic changes. Findings stay connected to
              the actions that produced them.
            </p>
          </div>
          <div className="evidence">
            <div className="panel-top">
              <span>ILLUSTRATIVE EVIDENCE</span>
              <span className="status warning">Needs investigation</span>
            </div>
            <h3>Focus returns to the same control</h3>
            <ol>
              <li>Move from Email to Payment details.</li>
              <li>Continue to the next control.</li>
              <li>Focus returns to Email instead of progressing.</li>
            </ol>
            <p style={{ marginBottom: 0 }}>
              An observation is the beginning of a diagnosis. Inspect the tested
              actions and available escape paths before concluding a trap
              exists.
            </p>
          </div>
        </section>
        <section className="section" id="workflow">
          <div className="section-head">
            <div className="eyebrow">02 / From observation to action</div>
            <h2>A clear path to a better experience.</h2>
            <p>
              Start with a task. Follow the evidence. Make the next decision
              with context.
            </p>
          </div>
          <div className="workflow">
            {[
              [
                "01",
                "Choose a journey",
                "Enter a site you are authorized to test and describe the task a user needs to complete.",
              ],
              [
                "02",
                "Observe the barriers",
                "Follow actual audit events and inspect findings, affected controls, and recorded steps.",
              ],
              [
                "03",
                "Review the evidence",
                "Return to saved results and export an evaluation with its scope and limitations.",
              ],
            ].map(([n, title, body]) => (
              <article key={n}>
                <span className="number">{n} ───</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="section split">
          <div>
            <div className="eyebrow">03 / Confidence needs context</div>
            <h2>
              Evidence you can inspect.
              <br />
              Limits you can see.
            </h2>
          </div>
          <div>
            <p>
              Automated checks do not establish complete accessibility or legal
              compliance. Results cover the recorded journey, and untested
              criteria remain unevaluated.
            </p>
            <p>
              Source repair and public sharing are not enabled until their
              verification and access controls are ready. No invented scores. No
              simulated production results.
            </p>
            <a
              className="text-link"
              href="https://www.w3.org/WAI/test-evaluate/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Understand accessibility evaluation ↗
            </a>
          </div>
        </section>
        <section className="section">
          <div className="eyebrow">Your next step</div>
          <h2>Start with one important journey.</h2>
          <p>
            Create an account, run an audit, and inspect what actually happened.
          </p>
          <Link className="button primary" href="/dashboard/studio">
            Open the audit workspace →
          </Link>
        </section>
      </main>
      <footer className="wrap footer">
        <Brand />
        <span>Built for a more accessible web. Development preview.</span>
      </footer>
    </>
  );
}
