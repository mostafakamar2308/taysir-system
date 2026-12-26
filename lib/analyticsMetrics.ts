export type CurrencyRate = { currencyId: number; rate: number };
export type CurrencyTotalRow = {
  currencyId: number;
  _sum: { amount: number | null };
};

export function buildRateMap(rates: CurrencyRate[]): Map<number, number> {
  return new Map(rates.map((rate) => [rate.currencyId, rate.rate]));
}

export function convertToDefaultCurrency(
  amount: number,
  currencyId: number,
  defaultCurrencyId: number | null,
  rateMap: Map<number, number>,
): number {
  if (!defaultCurrencyId || currencyId === defaultCurrencyId) return amount;
  return amount * (rateMap.get(currencyId) ?? 1);
}

export function sumCurrencyTotalsInDefaultCurrency(
  rows: CurrencyTotalRow[],
  defaultCurrencyId: number | null,
  rateMap: Map<number, number>,
): number {
  return rows.reduce(
    (total, row) =>
      total +
      convertToDefaultCurrency(
        row._sum.amount ?? 0,
        row.currencyId,
        defaultCurrencyId,
        rateMap,
      ),
    0,
  );
}

export function computeTutorCompletionRate(
  totalScheduled: number,
  elapsedSessions: number,
): number {
  if (totalScheduled <= 0) return 0;
  return Math.min(
    100,
    Math.max(0, Math.round((elapsedSessions / totalScheduled) * 100)),
  );
}
