import { type Failure } from '@kit/errors';
import { ErrorCodes } from '@vp/error-codes';

export type RecommendationFeedbackNotFound = Failure<
  typeof ErrorCodes.RECOMMENDATION_FEEDBACK_NOT_FOUND,
  { feedbackId: string }
>;

export function recommendationFeedbackNotFound(feedbackId: string): RecommendationFeedbackNotFound {
  return {
    code: ErrorCodes.RECOMMENDATION_FEEDBACK_NOT_FOUND,
    message: 'Recommendation feedback not found',
    feedbackId,
  };
}
