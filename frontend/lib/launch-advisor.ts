import { recommendations, type Snapshot } from "./growth-advisor.ts";
import type { Stage } from "./launch";
export const instructions: Record<Stage, string> = {
  prelaunch:
    "Pre-launch. Low activity is an intentional baseline. Prioritize tracked invitation rehearsals, permission checks, optional geography, first-vote readiness and follow-up preparation. Do not infer churn or suggest contacting fans now.",
  growth:
    "Active growth. Focus on acquiring new members and sustained participation.",
  maintenance:
    "Maintenance. Preserve engagement with a steady cadence and prioritize returning members over acquisition.",
  reactivation:
    "Reactivation. Prioritize permission review and a small voluntary return experiment before wider acquisition.",
};
export function stageIdeas(s: Snapshot, stage: Stage) {
  if (stage === "growth") return recommendations(s);
  const ideas = recommendations(s.members ? s : { ...s, members: 1 });
  if (stage === "prelaunch" || !s.members) {
    const prep: Record<
      string,
      [string, string, string, string, string, number]
    > = {
      acquisition: [
        "Rehearse the launch invitation",
        s.visits + " tracked visits last week.",
        "Prepare a different link for each channel. Test signup, artist selection and QR scans before publishing.",
        "Join the fan community and make your first song pick.",
        "Tracked visits",
        s.visits,
      ],
      activation: [
        "Test the first fan experience",
        s.members + " current memberships form the baseline.",
        "Check the first vote, membership card and reward on a phone. Treat low activity as expected before launch.",
        "Welcome to the community. What should we play next?",
        "Members participating",
        s.active,
      ],
      permission: [
        "Check voluntary enrollment",
        s.consent + " recorded email opt-ins.",
        "Verify that joining works without marketing consent. Review opt-in wording and unsubscribe controls.",
        "Choose artist news in your settings whenever you like.",
        "Recorded opt-ins",
        s.consent,
      ],
      markets: [
        "Prepare optional location capture",
        s.located + " profiles have a city and region.",
        "Check that city and region are optional and that the team can review aggregate markets.",
        "Want to help us plan tour stops? Add your city in Edit profile.",
        "Located members",
        s.located,
      ],
      return: [
        "Prepare a second visit",
        s.repeat + " members active on multiple days.",
        "Draft a follow-up challenge for after launch. Review participation only after fans have had time to return.",
        "Come back tomorrow to cast another vote.",
        "Repeat participants",
        s.repeat,
      ],
    };
    return Object.entries(prep).map(
      ([id, [title, evidence, action, draft, measure, baseline]], i) => ({
        id,
        title,
        evidence,
        action,
        draft,
        measure,
        baseline,
        score: 100 - i,
      }),
    );
  }
  const order =
    stage === "maintenance"
      ? ["return", "activation", "markets", "permission", "acquisition"]
      : ["permission", "return", "activation", "acquisition", "markets"];
  return ideas
    .map((item) => {
      const score = 100 - order.indexOf(item.id);
      if (stage === "reactivation" && item.id === "return")
        return {
          ...item,
          score,
          title: "Pilot a welcome-back challenge",
          action:
            "Start with a small eligible group. Review current permissions and compare return participation before expanding.",
          draft:
            "Ready for another round? Make your pick in this week’s community vote.",
        };
      if (stage === "maintenance" && item.id === "activation")
        return {
          ...item,
          score,
          title: "Keep a sustainable weekly rhythm",
          action:
            "Keep the existing vote cadence and compare repeat participation before adding another prompt.",
        };
      return { ...item, score };
    })
    .sort((a, b) => b.score - a.score);
}
