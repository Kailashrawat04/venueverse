package vv;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class CircuitTest {
  @Test
  void singleProbeAndRecovery() {
    Circuit c = new Circuit();
    long old = c.permit(0);
    for (int i = 0; i < 3; i++) c.complete(c.permit(i), false, i);
    c.complete(old, true, 3);
    assertEquals(-1, c.permit(9_999_999_999L));
    long first = c.permit(11_000_000_000L);
    assertTrue(first >= 0);
    assertEquals(-1, c.permit(11_000_000_001L));
    c.complete(first, false, 11_000_000_002L);
    assertEquals(-1, c.permit(12_000_000_000L));
    long next = c.permit(22_000_000_000L);
    c.complete(next, true, 22_000_000_001L);
    assertTrue(c.permit(22_000_000_002L) >= 0);
  }
}
