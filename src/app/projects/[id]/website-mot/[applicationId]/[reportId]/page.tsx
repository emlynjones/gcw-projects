import Link from "next/link";
import { notFound } from "next/navigation";
import PrintButton from "@/app/reports/PrintButton";
import { requireWorkUser } from "@/modules/work/access";
import { getWebsiteMotReport } from "@/modules/work/website-mot";

export const dynamic = "force-dynamic";

export default async function SavedMotReportPage({ params }: { params: Promise<{ id: string; applicationId: string; reportId: string }> }) {
  await requireWorkUser();
  const { id, applicationId, reportId } = await params;
  const report = await getWebsiteMotReport(id, applicationId, reportId);
  if (!report) notFound();
  const date = new Date(report.createdAt).toLocaleDateString("en-GB", { timeZone: "Europe/London", dateStyle: "long" });
  return <div className="mot-saved">
    <div className="page-head no-print">
      <Link href={`/projects/${id}`} className="btn btn-secondary btn-sm">Back to project</Link>
      <PrintButton />
    </div>
    <article className="mot-document">
      <header>
        <h1>Website MOT</h1>
        <p className="mot-site">{report.domain}</p>
        <p>{report.client} · {date} · Gwe Cambrian Web</p>
        <p className="mot-overall">Overall finding <strong>{report.overall}</strong></p>
      </header>
      <section><h2>What we fixed</h2><p>{report.fixed}</p></section>
      <section><h2>What needs attention</h2><p>{report.attention}</p>
        {!!report.findings.length && <ul className="mot-findings">
          {report.findings.map((finding, index) => <li key={index}><strong>{finding.grade}</strong> <span>{finding.wording}</span></li>)}
        </ul>}
      </section>
      {report.scope && <section><h2>Scope and limitations</h2><p>{report.scope}</p></section>}
      <section><h2>Recommended next step</h2><p><strong>{report.nextStep}</strong>{report.nextStepDetail && ` · ${report.nextStepDetail}`}</p></section>
      <footer>Prepared by {report.reviewer}</footer>
    </article>
  </div>;
}
