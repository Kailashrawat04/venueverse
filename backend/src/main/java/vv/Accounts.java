package vv;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;

/** Only the gateway handles passwords. Customer identities are opaque UUIDs downstream. */
final class Accounts {
  private static final SecureRandom RNG = new SecureRandom();
  private static final Pattern LABEL = Pattern.compile("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?");
  private static final Pattern LOCAL = Pattern.compile("[a-z0-9!#$%&'*+/=?^_~{|}.-]{1,64}");
  private static final Set<String> COMMON =
      Set.of(
          "123456789012345",
          "1234567890123456",
          "12345678901234567890",
          "password1234567",
          "password12345678",
          "qwertyuiopasdfgh",
          "iloveyouiloveyou",
          "passwordpassword",
          "letmeinletmeinletmein",
          "venueverse123456");
  private final Staff passwords;
  final Contacts contacts = new Contacts();
  private final String dummy;

  Accounts(Staff passwords) {
    this.passwords = passwords;
    dummy = passwords.hash(secret());
  }

  static String secret() {
    byte[] bytes = new byte[32];
    RNG.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  static String fingerprint(String value) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }

  static String email(JsonNode body) {
    String raw = body.path("email").textValue();
    String email = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
    String[] parts = email.split("@", -1);
    String error = "Enter a valid email address.";
    Core.check(
        email.length() <= 254
            && parts.length == 2
            && LOCAL.matcher(parts[0]).matches()
            && !parts[0].startsWith(".")
            && !parts[0].endsWith(".")
            && !parts[0].contains(".."),
        400,
        error);
    String[] domain = parts[1].split("\\.", -1);
    Core.check(domain.length > 1, 400, error);
    for (String label : domain) Core.check(LABEL.matcher(label).matches(), 400, error);
    return email;
  }

  static String password(JsonNode body, String field, String email, boolean creating) {
    String raw = body.path(field).textValue();
    Core.check(
        raw != null
            && raw.length() <= 512
            && !raw.isBlank()
            && raw.codePoints().noneMatch(c -> c >= 0xd800 && c <= 0xdfff),
        400,
        "Enter a password.");
    String pass = Normalizer.normalize(raw, Normalizer.Form.NFC);
    int count = pass.codePointCount(0, pass.length());
    Core.check(count <= 128 && (!creating || count >= 15), 400, "Use 15 to 128 characters.");
    if (creating) {
      String lower = pass.toLowerCase(Locale.ROOT);
      Core.check(
          !COMMON.contains(lower)
              && !lower.contains(email)
              && pass.codePoints().distinct().limit(2).count() > 1,
          400,
          "Choose a less predictable passphrase without your email.");
    }
    return pass;
  }

  // Do expensive verification outside the transaction. Re-check the same verifier when
  // taking a row lock so a concurrent password change cannot leave a stale session alive.
  String verify(JdbcTemplate db, String email, String pass) {
    var rows =
        db.queryForList(
            "select password_hash from accounts where email in (?,?)",
            String.class,
            contacts.index(email),
            email);
    String hash = rows.isEmpty() ? dummy : rows.getFirst();
    Core.check(
        passwords.verify(pass, hash) && !rows.isEmpty(), 401, "Incorrect email or password.");
    return hash;
  }

  String identify(JdbcTemplate db, String email, String hash, boolean signup) {
    if (signup) {
      Core.check(
          db.queryForList("select 1 from accounts where email=?", email).isEmpty(),
          409,
          "Unable to create this account. Try signing in.");
      String id = Core.uid();
      int created =
          db.update(
              "insert into accounts(id,email,password_hash,address_box) values(?,?,?,?) on"
                  + " conflict(email) do nothing",
              id,
              contacts.index(email),
              hash,
              contacts.box.encrypt(email));
      Core.check(created == 1, 409, "Unable to create this account. Try signing in.");
      return id;
    }
    var users =
        db.queryForList(
            "select id from accounts where email in (?,?) and password_hash=? for share",
            String.class,
            contacts.index(email),
            email,
            hash);
    Core.check(users.size() == 1, 401, "Incorrect email or password.");
    return users.getFirst();
  }
}
