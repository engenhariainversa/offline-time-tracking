type Listener = () => void;

/**
 * Minimal pub/sub without payload: a module reacts to an event without importing whoever fires it,
 * so dependencies point one way only.
 */
export function signal() {
  const listeners = new Set<Listener>();
  return {
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(): void {
      listeners.forEach((listener) => listener());
    },
  };
}

/** The phone was unassigned from its support point (by the admin or because the API revoked it). */
export const deviceReset = signal();
/** The API refused the device token (reassigned elsewhere or revoked): the device store resets. */
export const deviceRevoked = signal();
/** The app came back to the foreground (emitted by app/_layout.tsx). */
export const appForeground = signal();
