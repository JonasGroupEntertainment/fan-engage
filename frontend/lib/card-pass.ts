// Display-only pass fields for the web card and future wallet renderers.
// Never include redemption codes, account identifiers or contact details.
export function cardPass(input: {
  community: string; preferredName: string; tier: string; points: number;
  joinedAt: string; founder: string | null;
}, today: Date) {
  const date = new Date(input.joinedAt);
  const valid = Number.isFinite(date.getTime()) && date <= today;
  const since = valid ? date.toLocaleDateString("en-US", {
    month: "short", year: "numeric", timeZone: "UTC",
  }) : null;
  let years = 0;
  if (valid) {
    years = today.getUTCFullYear() - date.getUTCFullYear();
    const anniversary = new Date(date);
    anniversary.setUTCFullYear(today.getUTCFullYear());
    if (today < anniversary) years--;
  }
  return {
    program: "Fan Engage Pro",
    community: input.community,
    name: input.preferredName,
    tier: input.tier,
    balance: input.points,
    founder: input.founder,
    since,
    years,
  };
}

export function cardFinish(tier: string) {
  const palette: Record<string, string> = {
    bronze: "#783825, #281831, #100d20",
    silver: "#415574, #17243e, #101324",
    gold: "#75501b, #352335, #151021",
    platinum: "#4b3b80, #23274a, #071d25",
  };
  return palette[tier.toLowerCase()] ?? palette.bronze;
}

// Issuers must supply their own opaque serials and signing configuration.
// A design selection cannot add privileges or generate a redeemable barcode.
export function walletFields(pass: ReturnType<typeof cardPass>) {
  return [
    { key: "program", label: pass.program, value: pass.community },
    { key: "holder", label: "Preferred name", value: pass.name },
    { key: "tier", label: "Tier", value: pass.tier },
    { key: "balance", label: "Points to spend", value: pass.balance },
    ...(pass.founder ? [{ key: "founder", label: "Recognition", value: pass.founder }] : []),
    ...(pass.since ? [{ key: "joined", label: "Joined", value: pass.since }] : []),
  ];
}
