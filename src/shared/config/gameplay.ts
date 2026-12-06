/** Miscellaneous gameplay tunables shared by client and server. */
export const GAMEPLAY = {
  /** How long after damaging a ghost an assist is still credited. */
  assistWindowMs: 8_000,
  /** Max distance a client may claim its camera is from its server-known body. */
  maxShotOriginError: 3.0,
  /** Shotgun-style pellet count safety cap. */
  maxPellets: 16,
  /** Server rejects movement beyond this many metres per second. */
  maxHorizontalSpeed: 11.5,
  /** Slack added to movement validation for jitter. */
  movementSlack: 1.0,
  /** Max input messages per second per client. */
  inputRateLimit: 70,
  /** Message rate limit (all messages). */
  messageRateLimit: 160,
  /** Points awarded for disconnecting? None. */
} as const;

export const TEAM = {
  /** FFA: everyone is an enemy. */
  friendlyFire: false,
} as const;
