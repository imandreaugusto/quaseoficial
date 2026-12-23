import { hasActiveSubscription, normalizeEmail } from './paymentSecurity';

export interface FriendsSubscriptionEligibilityRecord {
  user_id?: unknown;
  email?: unknown;
  status?: unknown;
  subscription_expires_at?: unknown;
}

interface FriendsProfileCandidate {
  id?: unknown;
  email?: unknown;
}

export const hasActiveFriendsSubscriptionFor = (
  profile: FriendsProfileCandidate,
  subscriptions: FriendsSubscriptionEligibilityRecord[],
  now = Date.now()
): boolean => {
  const profileId = typeof profile.id === 'string' ? profile.id : '';
  const profileEmail = normalizeEmail(profile.email);

  return subscriptions.some((subscription) => {
    if (!hasActiveSubscription(
      subscription.status,
      subscription.subscription_expires_at,
      now
    )) {
      return false;
    }

    const subscriptionId = typeof subscription.user_id === 'string'
      ? subscription.user_id
      : '';
    const subscriptionEmail = normalizeEmail(subscription.email);

    return (Boolean(profileId) && subscriptionId === profileId) ||
      (Boolean(profileEmail) && subscriptionEmail === profileEmail);
  });
};

export const filterFriendsProfilesWithActiveSubscriptions = <
  T extends FriendsProfileCandidate
>(
  profiles: T[],
  subscriptions: FriendsSubscriptionEligibilityRecord[],
  now = Date.now()
): T[] => profiles.filter((profile) =>
  hasActiveFriendsSubscriptionFor(profile, subscriptions, now)
);
