import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publishPlan, generalAccessAt } from "./store-window.ts";
import { phase, day, type Edition } from "./demand.ts";

const now = Date.parse("2026-12-16T18:00:00.000Z");
const iso = (ms: number): string => new Date(ms).toISOString();
const hour = 3600000;

function edition(startsAt: number, endsAt: number, isEarlyAccess = true) {
  return {
    early_access: isEarlyAccess,
    first_published_at: null as string | null,
    offer: { starts_at: iso(startsAt), ends_at: iso(endsAt) },
  };
}

describe("publishPlan", () => {
  it("starts the Superfan window at publish time when the drafted start has passed", () => {
    // Drafted Monday with a blank start, published Wednesday.
    const plan = publishPlan(edition(now - 2 * day, now + 5 * day), false, now);
    assert.deepEqual(plan, {
      opensAt: iso(now),
      generalAccessAt: iso(now + day),
      isRestartedAtPublish: true,
      isWindowTooShort: false,
    });
  });

  it("keeps a start that is still in the future", () => {
    const plan = publishPlan(edition(now + 3 * hour, now + 5 * day), false, now);
    assert.deepEqual(plan, {
      opensAt: iso(now + 3 * hour),
      generalAccessAt: iso(now + 3 * hour + day),
      isRestartedAtPublish: false,
      isWindowTooShort: false,
    });
  });

  it("never restarts the window for a product that already has orders", () => {
    const plan = publishPlan(edition(now - 2 * day, now + 5 * day), true, now);
    assert.deepEqual(plan, {
      opensAt: iso(now - 2 * day),
      generalAccessAt: iso(now - day),
      isRestartedAtPublish: false,
      isWindowTooShort: false,
    });
  });

  it("leaves products without early access alone", () => {
    const plan = publishPlan(edition(now - 2 * day, now + 5 * day, false), false, now);
    assert.deepEqual(plan, {
      opensAt: iso(now - 2 * day),
      generalAccessAt: null,
      isRestartedAtPublish: false,
      isWindowTooShort: false,
    });
  });

  it("flags a restart that would leave no general access before sales close", () => {
    const exactlyOneDayLeft = publishPlan(edition(now - 2 * day, now + day), false, now);
    assert.equal(exactlyOneDayLeft.isWindowTooShort, true);
    const justEnough = publishPlan(edition(now - 2 * day, now + day + 1), false, now);
    assert.equal(justEnough.isWindowTooShort, false);
    const withOrders = publishPlan(edition(now - 2 * day, now + hour), true, now);
    assert.equal(withOrders.isWindowTooShort, false);
  });

  it("never moves the start on a second publish, whatever the order history", () => {
    const published = {
      ...edition(now - 2 * day, now + 5 * day),
      first_published_at: iso(now - 2 * day),
    };
    for (const hasOrders of [false, true]) {
      assert.deepEqual(publishPlan(published, hasOrders, now), {
        opensAt: iso(now - 2 * day),
        generalAccessAt: iso(now - day),
        isRestartedAtPublish: false,
        isWindowTooShort: false,
      });
    }
  });

  it("only refuses a short window when the start would actually move", () => {
    const closesSoon = edition(now - 2 * day, now + hour);
    assert.equal(publishPlan(closesSoon, false, now).isWindowTooShort, true);
    const republished = { ...closesSoon, first_published_at: iso(now - day) };
    assert.equal(publishPlan(republished, false, now).isWindowTooShort, false);
    const futureStart = edition(now + hour, now + 2 * hour);
    assert.equal(publishPlan(futureStart, false, now).isWindowTooShort, false);
  });

  it("gives Superfans a full early day once the planned start is stored", () => {
    const drafted = edition(now - 2 * day, now + 5 * day);
    const plan = publishPlan(drafted, false, now);
    const published = {
      ...drafted,
      preview_visible: false,
      offer: { ...drafted.offer, active: true, starts_at: plan.opensAt },
    } as Edition;
    assert.equal(phase(published, now), "early");
    assert.equal(phase(published, now + day - 1), "early");
    assert.equal(phase(published, now + day), "open");
    // Without the restart the early window would already be over.
    const unmoved = { ...published, offer: { ...published.offer, starts_at: drafted.offer.starts_at } } as Edition;
    assert.equal(phase(unmoved, now), "open");
  });

  it("does not change the edition it is given", () => {
    const drafted = edition(now - 2 * day, now + 5 * day);
    const before = JSON.stringify(drafted);
    publishPlan(drafted, false, now);
    assert.equal(JSON.stringify(drafted), before);
  });
});

describe("generalAccessAt", () => {
  it("is 24 hours after the start", () => {
    assert.equal(generalAccessAt(iso(now)), iso(now + day));
  });
});
