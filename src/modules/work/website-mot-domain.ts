import { z } from "zod";

export const WEBSITE_MOT_KEY = "gcw-website-mot-wordpress";
export const NEXT_STEPS = ["Care plan", "Website Audit", "Quote for fixes", "Monitor or no follow-up"] as const;
export const REPORT_LIMITS = { findings: 6, finding: 160, fixed: 290, attention: 290, scope: 240, nextStepDetail: 170 } as const;

export const websiteDomain = z.string().trim().toLowerCase()
  .transform(value => value.replace(/\.$/, ""))
  .pipe(z.string().max(253).regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
    "Enter a domain such as example.co.uk.",
  ));
