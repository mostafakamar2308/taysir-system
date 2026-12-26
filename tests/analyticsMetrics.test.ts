import { describe, expect, it } from "vitest";
import {
  buildRateMap,
  computeTutorCompletionRate,
  sumCurrencyTotalsInDefaultCurrency,
} from "@/lib/analyticsMetrics";

describe("analytics currency normalization", () => {
  it("converts each currency group to the academy default currency", () => {
    const rateMap = buildRateMap([
      { currencyId: 2, rate: 0.5 },
      { currencyId: 3, rate: 2 },
    ]);

    const total = sumCurrencyTotalsInDefaultCurrency(
      [
        { currencyId: 1, _sum: { amount: 100 } },
        { currencyId: 2, _sum: { amount: 40 } },
        { currencyId: 3, _sum: { amount: 30 } },
      ],
      1,
      rateMap,
    );

    expect(total).toBe(180);
  });

  it("keeps raw amounts when the default currency is unknown", () => {
    const total = sumCurrencyTotalsInDefaultCurrency(
      [{ currencyId: 2, _sum: { amount: 50 } }],
      null,
      buildRateMap([]),
    );
    expect(total).toBe(50);
  });
});

describe("tutor completion metric", () => {
  it("calculates elapsed sessions over scheduled sessions", () => {
    expect(computeTutorCompletionRate(10, 7)).toBe(70);
  });

  it("returns zero without scheduled sessions and caps at 100", () => {
    expect(computeTutorCompletionRate(0, 5)).toBe(0);
    expect(computeTutorCompletionRate(5, 8)).toBe(100);
  });
});
