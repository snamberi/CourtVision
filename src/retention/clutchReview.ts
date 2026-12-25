export interface ClutchReviewCall { situation: string; picked: string; correct: boolean; answer: string; explanation: string }

/** Add one answered call to this round's review. A new round id starts a fresh review. */
export function addReviewCall(review: { round: string; calls: ClutchReviewCall[] }, roundId: string, call: ClutchReviewCall) {
  return review.round === roundId ? { round: roundId, calls: [...review.calls, call] } : { round: roundId, calls: [call] };
}
