export const liveLocationLifetime = 90_000;
export const lastKnownLifetime = 15 * 60_000;
export const driverLocationInterval = 10_000;

export const clearedDriverLocation = {
  driverLocationSession: null,
  driverLocationMembershipVersion: null,
  driverLatitude: null,
  driverLongitude: null,
  driverLocationAt: null,
};

export type LiveLocation = { latitude: number; longitude: number; observedAt: string; stale: boolean };
