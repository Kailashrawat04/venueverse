package vv;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class AccountsTest {
  private final String email = "test.one+cinema@example.test";

  private String password(String value) {
    return Accounts.password(
        JsonNodeFactory.instance.objectNode().put("password", value), "password", email, true);
  }

  @Test
  void canonicalAccountNameKeepsTags() {
    assertEquals(
        email,
        Accounts.email(
            JsonNodeFactory.instance.objectNode().put("email", "  Test.One+Cinema@EXAMPLE.TEST ")));
    for (var value :
        new String[] {
          "bad@address",
          "test..one@example.test",
          ".a@example.test",
          "test@-example.test",
          "test@example..test",
          "x".repeat(65) + "@example.test"
        }) {
      assertThrows(
          ResponseStatusException.class,
          () -> Accounts.email(JsonNodeFactory.instance.objectNode().put("email", value)));
    }
  }

  @Test
  void passphrasesUseUnicodeCodePointsAndPreserveSpaces() {
    String pass = " spaced cafe\u0301 sentence ";
    assertEquals(" spaced café sentence ", password(pass));
    assertThrows(ResponseStatusException.class, () -> password("🎟".repeat(13) + "x"));
    assertEquals("🎟".repeat(14) + "x", password("🎟".repeat(14) + "x"));
    assertEquals("🎟".repeat(127) + "x", password("🎟".repeat(127) + "x"));
    assertThrows(ResponseStatusException.class, () -> password("🎟".repeat(128) + "x"));
    assertThrows(ResponseStatusException.class, () -> password("x".repeat(20) + "\ud800"));
  }

  @Test
  void weakOrPersonalPasswordsAreRejected() {
    for (var value :
        new String[] {"short", email + "12", " ".repeat(15), "Z".repeat(30), "1234567890123456"}) {
      var failure = assertThrows(ResponseStatusException.class, () -> password(value));
      assertEquals(400, failure.getStatusCode().value());
      assertFalse(failure.getMessage().contains(value));
    }
  }

  @Test
  void cookieIsOpaqueAndOnlyItsFingerprintIsUsedForLookup() {
    String first = Accounts.secret(), second = Accounts.secret();
    assertTrue(first.matches("[A-Za-z0-9_-]{43}"));
    assertNotEquals(first, second);
    String stored = Accounts.fingerprint(first);
    assertTrue(stored.matches("[a-f0-9]{64}"));
    assertNotEquals(first, stored);
    assertNotEquals(stored, Accounts.fingerprint(second));
    assertEquals(stored, Accounts.fingerprint(first));
  }
}
