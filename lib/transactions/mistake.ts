/** What stops a transaction from being saved, in the order of the sheet. Null when nothing does. */
export function transactionMistake({ amount, categoryName, pot, tooLate }: {
  amount: number;
  categoryName: string | null;
  /** What the pot holds, when the withdrawal is more than that. */
  pot: string | null;
  /** The due date, when the payment comes after it. */
  tooLate: string | null;
}): string | null {
  if (!(amount > 0)) return 'Enter an amount above zero.';
  if (!categoryName) return 'Choose a category.';
  if (pot) return `${categoryName} only holds ${pot}.`;
  if (tooLate) return `Choose a payment date on or before ${tooLate}.`;
  return null;
}
