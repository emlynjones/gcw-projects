import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  gbp,
  monthFmt,
  dateFmt,
  stageLabel,
  lifecycleOf,
  stageAction,
  PROJECT_STAGES,
  LOST,
  isFinished,
  dueOrder,
  awaitingInvoice,
} from "@/lib/status";
import AdhocWaitingCards from "./projects/AdhocWaitingCards";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const projects = await prisma.project.findMany({
    where: { archived: false },
    include: { client: true, invoices: true },
    orderBy: { updatedAt: "desc" },
  });

  const withLife = projects.map((p) => ({ ...p, lifecycle: lifecycleOf(p) }));

  const pipelineValue = withLife
    .filter((p) => p.lifecycle === "ENQUIRY")
    .reduce((s, p) => s + p.totalValue, 0);
  const active = withLife.filter((p) => p.lifecycle === "ACTIVE");
  const outstanding = active.reduce(
    (s, p) => s + Math.max(0, p.totalValue - p.invoices.reduce((a, i) => a + i.amount, 0)),
    0
  );
  const invoicedUnpaid = projects
    .flatMap((p) => p.invoices)
    .filter((i) => !i.paid)
    .reduce((s, i) => s + i.amount, 0);

  // Ad-hoc still to do, most pressing first — an explicit target date if there
  // is one, otherwise how long it's been waiting. Finished work is deliberately
  // absent: it lives in the archive on the ad-hoc page.
  const adhoc = withLife
    .filter((p) => p.type === "ADHOC" && p.stage !== LOST && !isFinished(p))
    .sort((a, b) => dueOrder(a) - dueOrder(b));
  const activeAdhoc = adhoc.filter((p) => p.stage === "DOING");
  const waitingAdhoc = adhoc.filter((p) => p.stage === "QUOTED" || p.stage === "ENQUIRY");

  // Delivered but never billed — the one finished state that still owes money,
  // so it gets a line rather than disappearing into the archive.
  const toInvoice = withLife.filter(awaitingInvoice);
  const toInvoiceValue = toInvoice.reduce((s, p) => s + p.totalValue, 0);

  // Projects grouped by stage, nearest delivery first: a site in GO_LIVE wants
  // attention today in a way an enquiry doesn't. Live sites drop out entirely.
  const fulls = withLife.filter((p) => p.type === "PROJECT" && p.stage !== LOST && !isFinished(p));
  const groups = [...PROJECT_STAGES]
    .reverse()
    .map((stage) => ({ stage, items: fulls.filter((p) => p.stage === stage) }))
    .filter((g) => g.items.length > 0);

  const finishedCount = withLife.filter((p) => p.stage !== LOST && isFinished(p)).length;

  return (
    <div className="dashboard-page">
      <div className="page-head">
        <h1>Dashboard</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <Link href="/projects/new?type=ADHOC" className="btn">
            + Ad-hoc quote
          </Link>
          <Link href="/projects/new?type=PROJECT" className="btn">
            + New project
          </Link>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="label">Pipeline value</div>
          <div className="value">{gbp(pipelineValue)}</div>
          <div className="muted small">Enquiries + quoted</div>
        </div>
        <div className="stat">
          <div className="label">Left to invoice</div>
          <div className="value">{gbp(outstanding)}</div>
          <div className="muted small">Active work</div>
        </div>
        <div className="stat">
          <div className="label">Invoiced, unpaid</div>
          <div className="value">{gbp(invoicedUnpaid)}</div>
          <div className="muted small">Across all invoices</div>
        </div>
        <div className="stat">
          <div className="label">Active</div>
          <div className="value">
            {active.filter((p) => p.type === "PROJECT").length} + {adhoc.filter((p) => p.lifecycle === "ACTIVE").length}
          </div>
          <div className="muted small">Projects + ad-hoc in flight</div>
        </div>
      </div>

      {toInvoice.length > 0 && (
        <div className="card dashboard-alert">
          <p style={{ margin: 0 }}>
            <strong>
              {toInvoice.length} ad-hoc job{toInvoice.length === 1 ? "" : "s"} done and not yet
              invoiced
            </strong>{" "}
            — {gbp(toInvoiceValue)}.{" "}
            <Link href="/projects?type=ADHOC&life=COMPLETE">Bill them</Link>.
          </p>
        </div>
      )}

      <section className="dashboard-adhoc-active">
        <div className="page-head" style={{ marginBottom: 10 }}>
          <div><h2 style={{ margin: 0 }}>Active ad-hoc work</h2><p className="muted small section-intro">Jobs currently being delivered</p></div>
          <Link href="/projects?type=ADHOC" className="small">
            all ad-hoc →
          </Link>
        </div>
        {activeAdhoc.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            No ad-hoc jobs are currently in progress.
          </p>
        ) : (
          <table className="compact">
            <tbody>
              {activeAdhoc.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/projects/${p.id}`}>{p.title}</Link>
                  </td>
                  <td className="muted">{p.client.name}</td>
                  <td>
                    <span className="badge badge-stage">{stageLabel(p.stage)}</span>
                  </td>
                  <td className="num">{gbp(p.totalValue)}</td>
                  <td className="num muted small">
                    {p.hoursQuoted ?? "—"}h quoted · {p.hoursDone ?? "—"}h done
                  </td>
                  <td className="num small">
                    {p.targetDate ? (
                      <span className={p.targetDate < new Date() ? "paid-no" : "muted"}>
                        due {dateFmt(p.targetDate)}
                      </span>
                    ) : (
                      <span className="muted">since {monthFmt(p.createdAt)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="dashboard-adhoc-waiting">
        <div className="section-heading">
          <div><h2>Waiting for client</h2><p className="muted small section-intro">Enquiries and quotes that need a decision</p></div>
          <span className="muted small">{waitingAdhoc.length} waiting</span>
        </div>
        <AdhocWaitingCards jobs={waitingAdhoc} />
      </section>

      {/* Projects by stage, nearest delivery first */}
      <div className="page-head dashboard-projects-head" style={{ marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Projects by stage</h2>
        <Link href="/projects" className="small">
          all projects →
        </Link>
      </div>
      {groups.length === 0 && (
        <p className="muted">
          Nothing in flight. <Link href="/projects/new">Start a project</Link>
          {finishedCount > 0 && (
            <>
              , or look through the <Link href="/projects">{finishedCount} finished</Link>
            </>
          )}
          .
        </p>
      )}
      {groups.map(({ stage, items }) => (
        <div key={stage} className="stage-group dashboard-stage-group">
          <h3>
            <span className="badge badge-stage">{stageLabel(stage)}</span>
            <span className="muted small"> {items.length}</span>
          </h3>
          <table>
            <tbody>
              {items.map((p) => {
                const invoiced = p.invoices.reduce((s, i) => s + i.amount, 0);
                const hint = stageAction(p.type, p.stage).hint;
                return (
                  <tr key={p.id}>
                    <td style={{ width: "28%" }}>
                      <Link href={`/projects/${p.id}`}>{p.title}</Link>
                    </td>
                    <td className="muted" style={{ width: "18%" }}>
                      {p.client.name}
                    </td>
                    <td className="muted small" style={{ width: "22%" }}>
                      {p.startDate ? monthFmt(p.startDate) : "?"} → {p.targetDate ? monthFmt(p.targetDate) : "?"}
                    </td>
                    <td className="num" style={{ width: "10%" }}>
                      {gbp(p.totalValue)}
                    </td>
                    <td className="num muted small" style={{ width: "12%" }}>
                      {gbp(invoiced)} invoiced
                    </td>
                    <td className="muted small">{hint}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}

      <p className="muted small mt">
        Recently updated:{" "}
        {withLife.slice(0, 5).map((p, i) => (
          <span key={p.id}>
            {i > 0 && " · "}
            <Link href={`/projects/${p.id}`}>{p.title}</Link> <span className="muted">({dateFmt(p.updatedAt)})</span>
          </span>
        ))}
      </p>
    </div>
  );
}
