package vv;

import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Semaphore;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

final class Staff {
  private final Semaphore slots = new Semaphore(2);
  private final Argon2PasswordEncoder encoder = new Argon2PasswordEncoder(16, 32, 1, 19456, 2);
  private final String operator = load("STAFF_HASH"), scanner = load("GATE_HASH");

  private String load(String key) {
    if (!"development".equals(Core.env("VV_ENV", "development"))) return "";
    String value =
        new String(Base64.getDecoder().decode(Core.env(key, "")), StandardCharsets.US_ASCII);
    if (!value.startsWith("$argon2id$v=19$m=19456,t=2,p=1$"))
      throw new IllegalStateException("Run the local configuration script first");
    return value;
  }

  boolean matches(boolean op, String pin) {
    return verify(pin, op ? operator : scanner);
  }

  String hash(String password) {
    Core.check(slots.tryAcquire(), 429, "Sign-in busy. Try again shortly.");
    try {
      return encoder.encode(password);
    } finally {
      slots.release();
    }
  }

  boolean verify(String password, String hash) {
    Core.check(slots.tryAcquire(), 429, "Sign-in busy. Try again shortly.");
    try {
      return encoder.matches(password, hash);
    } finally {
      slots.release();
    }
  }
}
