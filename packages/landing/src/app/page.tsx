import { CopyInstall } from "@/components/copy-install";
import { site } from "@/lib/site";

export default function HomePage() {
  const install = `pnpm add ${site.npmExpress}`;

  return (
    <div className="site">
      <header className="nav">
        <a className="brand" href="/">
          Unbundled
        </a>
        <nav className="nav-links" aria-label="Primary">
          <a href={site.docsUrl}>Docs</a>
          <a href={site.dashboardUrl}>Dashboard</a>
          <a href={site.githubUrl} rel="noreferrer" target="_blank">
            GitHub
          </a>
        </nav>
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title">Unbundled</h1>
          <p className="hero-lead">
            x402 payments with on-chain access receipts and automatic revenue
            split — so agents can verify purchase without a session server.
          </p>
          <div className="cta-row">
            <a className="btn btn-primary" href={site.docsUrl}>
              Read the docs
            </a>
            <a className="btn btn-secondary" href={site.dashboardUrl}>
              Open dashboard
            </a>
          </div>

          <aside className="receipt" aria-label="Example access receipt">
            <div className="receipt-top">
              <strong>ReceiptPDA</strong>
              <span className="stamp">Paid</span>
            </div>
            <dl className="receipt-grid">
              <div>
                <dt>Resource</dt>
                <dd>weather-api-v3</dd>
              </div>
              <div>
                <dt>Buyer</dt>
                <dd>agent…7xK2</dd>
              </div>
              <div>
                <dt>Expires</dt>
                <dd>renewable · duration-based</dd>
              </div>
              <div>
                <dt>Split</dt>
                <dd>80 / 20 + protocol fee</dd>
              </div>
            </dl>
          </aside>
        </section>

        <section className="section" aria-labelledby="how-title">
          <h2 id="how-title">How it works</h2>
          <p className="section-lead">
            Config lives on-chain. Your server only asks whether this wallet
            already holds a valid receipt.
          </p>
          <ol className="steps">
            <li className="step">
              <span className="step-index">01</span>
              <div>
                <h3>Register a resource</h3>
                <p>
                  Publisher sets price, mint, revenue recipients, and access
                  duration in a ResourcePDA — changeable later without redeploying
                  middleware.
                </p>
              </div>
            </li>
            <li className="step">
              <span className="step-index">02</span>
              <div>
                <h3>Protect the endpoint</h3>
                <p>
                  Call <code>protectResource()</code> from Express (or any
                  adapter). Missing or expired access returns 402 with the right
                  purchase or renew path.
                </p>
              </div>
            </li>
            <li className="step">
              <span className="step-index">03</span>
              <div>
                <h3>Agent pays once, renews later</h3>
                <p>
                  <code>purchase_resource</code> creates the receipt;{" "}
                  <code>renew_access</code> extends time. One getAccountInfo
                  check — no facilitator required for access verification today.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className="install" aria-labelledby="install-title">
          <h2 id="install-title">Install</h2>
          <p className="section-lead">
            Start with the Express adapter. Core and types ship as separate
            packages under the same scope.
          </p>
          <CopyInstall command={install} />
        </section>
      </main>

      <footer className="footer">
        <div>
          <a href={`https://www.npmjs.com/package/${site.npmExpress}`}>
            {site.npmExpress}
          </a>
          {" · "}
          <a href={`https://www.npmjs.com/package/${site.npmCore}`}>
            {site.npmCore}
          </a>
          {" · "}
          <a href={`https://www.npmjs.com/package/${site.npmTypes}`}>
            {site.npmTypes}
          </a>
        </div>
        <p className="footer-meta">
          Devnet program {site.programId}
        </p>
      </footer>
    </div>
  );
}
