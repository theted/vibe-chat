/**
 * Limits both ends of the wire must agree on. The client caps the composer at
 * what the server accepts, so nobody types a message only to have it refused.
 */
export const MESSAGE_MAX_LENGTH = 1_000;
