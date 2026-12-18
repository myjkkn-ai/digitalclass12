export function starRatingToPercentage(rating: number): number {
  return Math.max(1, Math.min(5, Math.round(rating))) * 20;
}

export function percentageToStarRating(percentage: number): number {
  return Math.max(1, Math.min(5, Math.round(percentage / 20)));
}