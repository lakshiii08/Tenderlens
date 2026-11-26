import type { ProposalPricingItem } from "@/types/proposal";

export interface ProposalPricingTotals { subtotalCents: number; taxCents: number; grandTotalCents: number }

export function lineSubtotalCents(item: Pick<ProposalPricingItem, "quantity" | "unitPrice">): number | null {
  if (item.quantity === null || item.unitPrice === null) return null;
  return Math.round(item.quantity * item.unitPrice * 100);
}

export function calculateProposalPricing(items: ProposalPricingItem[]): ProposalPricingTotals {
  const subtotalCents = items.reduce((sum, item) => sum + (lineSubtotalCents(item) ?? 0), 0);
  const taxCents = items.reduce((sum, item) => {
    const subtotal = lineSubtotalCents(item);
    return sum + (subtotal !== null && item.taxPercent !== null ? Math.round(subtotal * item.taxPercent / 100) : 0);
  }, 0);
  return { subtotalCents, taxCents, grandTotalCents: subtotalCents + taxCents };
}

export function parsePricingInput(value: string, field: "quantity" | "unitPrice" | "taxPercent"): number | null {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || (field === "taxPercent" && number > 100)) return null;
  return number;
}
