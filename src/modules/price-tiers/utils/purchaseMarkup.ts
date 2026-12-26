import type { PriceTier } from '../../../shared/types';

const defaultMarkups = [20, 15, 10];

export function purchaseMarkup(tier: PriceTier | undefined, position: number) {
  return tier?.purchaseMarkupPercent
    ?? (tier ? defaultMarkups[tier.priority - 1] : undefined)
    ?? defaultMarkups[position]
    ?? defaultMarkups[0];
}

export function purchaseMarkups(tiers: readonly PriceTier[]) {
  return {
    markupPercent: purchaseMarkup(tiers[0], 0),
    markupMinoristaPercent: purchaseMarkup(tiers[1], 1),
    markupEspecialPercent: purchaseMarkup(tiers[2], 2),
  };
}
