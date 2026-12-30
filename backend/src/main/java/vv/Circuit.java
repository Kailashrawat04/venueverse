package vv;

// A failed dependency is isolated per destination, independently on every replica.
final class Circuit {
  private int failures;
  private long closedUntil;
  private boolean probing;
  private long generation;

  synchronized long permit(long now) {
    if (failures < 3) return generation;
    if (probing || now - closedUntil < 0) return -1;
    probing = true;
    return generation;
  }

  synchronized void complete(long ticket, boolean healthy, long now) {
    if (ticket != generation) return;
    if (healthy) {
      failures = 0;
      if (probing) generation++;
    } else if (++failures >= 3) {
      closedUntil = now + 10_000_000_000L;
      generation++;
    }
    probing = false;
  }
}
