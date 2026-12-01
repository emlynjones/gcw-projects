import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkUser } from "@/modules/work/access";
import { getWebsiteMotReview } from "@/modules/work/website-mot";
import MotReportReview from "./ReportReview";

export const dynamic = "force-dynamic";

export default async function MotReviewPage({ params }: { params: Promise<{ id: string; applicationId: string }> }) {
  await requireWorkUser();
  const { id, applicationId } = await params;
  const review = await getWebsiteMotReview(id, applicationId);
  if (!review || review.project.archived) notFound();
  const { domain, client, sections, gaps, token } = review;
  return <>
    <div className="page-head">
      <div><h1>Review Website MOT report</h1><p className="muted">{domain} · {client}</p></div>
      <Link href={`/projects/${id}`} className="btn btn-secondary btn-sm">Back to project</Link>
    </div>
    <MotReportReview projectId={id} applicationId={applicationId} evidence={{ sections, gaps, token }} />
  </>;
}
