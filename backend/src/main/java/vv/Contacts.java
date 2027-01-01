package vv;

import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.crypto.encrypt.*;

/** The gateway is the only service with lookup and encryption keys. */
public final class Contacts {
  static String key(String name) {
    String raw = System.getenv(name);
    if (raw == null || !raw.matches("[a-fA-F0-9]{32,128}"))
      throw new IllegalStateException("Configure " + name + " before starting");
    return raw;
  }

  final TextEncryptor box = Encryptors.delux(key("CONTACT_KEY"), "56454e554556455253452d763236");
  final SecretKeySpec lookup =
      new SecretKeySpec(key("LOOKUP_KEY").getBytes(StandardCharsets.US_ASCII), "HmacSHA256");

  String index(String email) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(lookup);
      return HexFormat.of().formatHex(mac.doFinal(email.getBytes(StandardCharsets.UTF_8)));
    } catch (java.security.GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  String address(Map<String, Object> row) {
    return row.get("address_box") == null
        ? (String) row.get("email")
        : box.decrypt((String) row.get("address_box"));
  }

  // Run offline from the maintenance container, never with the gateway service role.
  public static void main(String[] args) throws Exception {
    var c = new Contacts();
    try (var db =
        DriverManager.getConnection(
            System.getenv("DB_URL"),
            System.getenv("POSTGRES_USER"),
            System.getenv("POSTGRES_PASSWORD"))) {
      db.setAutoCommit(false);
      try (var stmt = db.createStatement();
          var update =
              db.prepareStatement("update gateway.accounts set email=?,address_box=? where id=?")) {
        stmt.execute("lock table gateway.accounts in exclusive mode");
        stmt.setFetchSize(200);
        int count = 0;
        try (var rows = stmt.executeQuery("select id,email,address_box from gateway.accounts")) {
          while (rows.next()) {
            var address = rows.getString(2);
            if (rows.getString(3) != null) {
              if (!c.index(c.box.decrypt(rows.getString(3))).equals(address))
                throw new IllegalStateException("Wrong lookup key");
              continue;
            }
            update.setString(1, c.index(address));
            update.setString(2, c.box.encrypt(address));
            update.setString(3, rows.getString(1));
            update.executeUpdate();
            count++;
          }
        }
        db.commit();
        System.out.println("Encrypted legacy contacts: " + count);
      }
    }
  }
}
