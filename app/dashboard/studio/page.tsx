import { redirect } from "next/navigation";

/** Legacy Studio URLs (?run=, ?job=, ?url=&site=) now live on dedicated routes. */
export default async function StudioRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);
  const run = one("run");
  const job = one("job");
  if (run) {
    const finding = one("finding");
    redirect(`/dashboard/runs/${encodeURIComponent(run)}${finding ? `?finding=${encodeURIComponent(finding)}` : ""}`);
  }
  if (job) redirect(`/dashboard/jobs/${encodeURIComponent(job)}`);
  const next = new URLSearchParams();
  const url = one("url");
  const site = one("site");
  if (url) next.set("url", url);
  if (site) next.set("site", site);
  redirect(`/dashboard/audits/new${next.size ? `?${next}` : ""}`);
}
