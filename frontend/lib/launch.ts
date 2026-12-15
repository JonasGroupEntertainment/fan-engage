import { isTestCampaign } from "./fan-growth.ts";

export const stages = {
  prelaunch: "Pre-launch",
  growth: "Active growth",
  maintenance: "Maintenance",
  reactivation: "Reactivation",
};
export type Stage = keyof typeof stages;
export const tasks = {
  profile: "Artist name, hero image and profile approved",
  permissions: "Review voluntary email and location choices",
  founding: "Verify signup and Founding Fan card on mobile",
  reward: "Check the first reward and daily vote",
  creative: "Approve launch copy and social artwork",
  concert: "Scan concert posters at intended print size",
  tracking: "Verify campaign attribution with a test enrollment",
  staffing: "Assign launch-day monitoring and fan support",
};
export const windows = [1, 30, 60, 90];
export type Plan = {
  community_id: string;
  stage: Stage;
  campaign: string;
  launch_at: string | null;
  tasks: string[];
  targets: Record<string, number>;
  caption: string;
  revision: string;
};
export type Result = {
  n: number;
  visits: number;
  joins: number;
  buyers: number;
  sales: number;
};
export function initial(slug: string): Plan {
  return {
    community_id: slug,
    stage: slug === "raelynn" ? "prelaunch" : "growth",
    campaign: slug.slice(0, 30) + "-launch",
    launch_at: null,
    tasks: [],
    targets: {},
    caption: "",
    revision: "",
  };
}
export function parsePlan(slug: string, f: FormData): Plan | null {
  const field = (k: string) => String(f.get(k) ?? "").trim();
  const stage = field("stage") as Stage,
    campaign = field("campaign"),
    date = field("launch"),
    caption = field("caption"),
    revision = field("revision");
  if (
    !Object.hasOwn(stages, stage) ||
    !/^[a-z0-9][a-z0-9_-]{0,37}$/.test(campaign) ||
    isTestCampaign(campaign) ||
    campaign === "ambassadors" ||
    caption.length > 500
  )
    return null;
  if (
    date &&
    (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date + "Z")) ||
      new Date(date + "Z").toISOString().slice(0, 16) !== date)
  )
    return null;
  const targets: Record<string, number> = {};
  for (const metric of ["visits", "joins", "sales"]) {
    let previous = 0;
    for (const n of windows) {
      const key = metric + n,
        val = field(key);
      if (!val) continue;
      if (
        !(metric === "sales" ? /^\d{1,8}(\.\d{1,2})?$/ : /^\d{1,8}$/).test(val)
      )
        return null;
      const amount = Math.round(Number(val) * (metric === "sales" ? 100 : 1));
      if (amount <= 0 || amount < previous) return null;
      if (
        metric === "joins" &&
        targets["visits" + n] &&
        amount > targets["visits" + n]
      )
        return null;
      targets[key] = previous = amount;
    }
  }
  return {
    community_id: slug,
    stage,
    campaign,
    launch_at: date ? new Date(date + "Z").toISOString() : null,
    caption,
    revision,
    targets,
    tasks: Object.keys(tasks).filter((k) => f.getAll("task").includes(k)),
  };
}
export const timeline = [
  [-7, "Approve artwork and run the signup rehearsal"],
  [-1, "Test social links and venue QR codes"],
  [0, "Release approved posts and monitor signups"],
  [1, "Review the first 24 hours"],
  [30, "Review 30-day results"],
  [60, "Review 60-day results"],
  [90, "Review 90-day results"],
] as const;
export function schedule(launch: string) {
  return timeline.map(([offset, title]) => ({
    offset,
    title,
    date: new Date(Date.parse(launch) + offset * 86400000).toISOString(),
  }));
}
export function calendar(slug: string, launch: string, stamp: string) {
  const utc = (s: string) => s.replace(/[-:]/g, "").replace(/\.\d+Z/, "Z");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fan Engage Pro//Launch//EN",
    ...schedule(launch).flatMap(({ date, title, offset }) => [
      "BEGIN:VEVENT",
      "UID:" + slug + "-" + utc(launch) + "-" + offset + "@fanengagepro.com",
      "DTSTAMP:" + utc(stamp),
      "DTSTART:" + utc(date),
      "DURATION:PT30M",
      "SUMMARY:" + slug + " / " + title,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
export function countdown(launch: string, now: number) {
  const diff = Date.parse(launch) - now;
  if (diff <= 0) return diff > -86400000 ? "First 24 hours" : "Review period";
  const mins = Math.ceil(diff / 60000);
  return (
    Math.floor(mins / 1440) +
    "d " +
    Math.floor((mins % 1440) / 60) +
    "h " +
    (mins % 60) +
    "m"
  );
}
