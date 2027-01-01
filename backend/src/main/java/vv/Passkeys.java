package vv;

import static vv.Core.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.yubico.webauthn.*;
import com.yubico.webauthn.data.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.web.server.ResponseStatusException;

final class Passkeys implements CredentialRepository {
  final Gateway g;
  final RelyingParty rp;

  Passkeys(Gateway gateway) {
    g = gateway;
    rp =
        RelyingParty.builder()
            .identity(
                RelyingPartyIdentity.builder()
                    .id(URI.create(g.origin).getHost())
                    .name("VenueVerse")
                    .build())
            .credentialRepository(this)
            .origins(Set.of(g.origin))
            .build();
  }

  static ByteArray bytes(String b) {
    try {
      return ByteArray.fromBase64Url(b);
    } catch (Exception e) {
      throw new IllegalArgumentException();
    }
  }

  static ByteArray handle(String id) {
    return new ByteArray(id.getBytes(StandardCharsets.UTF_8));
  }

  public Optional<ByteArray> getUserHandleForUsername(String name) {
    return Optional.of(handle(name));
  }

  public Optional<String> getUsernameForUserHandle(ByteArray h) {
    return Optional.of(new String(h.getBytes(), StandardCharsets.UTF_8));
  }

  public Set<PublicKeyCredentialDescriptor> getCredentialIdsForUsername(String id) {
    Set<PublicKeyCredentialDescriptor> out = new HashSet<>();
    for (var key :
        g.db.queryForList(
            "select credential from passkeys where owner_id=? and not disabled", String.class, id))
      out.add(PublicKeyCredentialDescriptor.builder().id(bytes(key)).build());
    return out;
  }

  public Set<RegisteredCredential> lookupAll(ByteArray id) {
    var rows =
        g.db.queryForList(
            "select * from passkeys where credential=? and not disabled", id.getBase64Url());
    if (rows.isEmpty()) return Set.of();
    var row = rows.getFirst();
    return Set.of(
        RegisteredCredential.builder()
            .credentialId(id)
            .userHandle(handle((String) row.get("owner_id")))
            .publicKeyCose(bytes((String) row.get("public_key")))
            .signatureCount((long) row.get("counter"))
            .build());
  }

  public Optional<RegisteredCredential> lookup(ByteArray id, ByteArray h) {
    return lookupAll(id).stream().filter(k -> k.getUserHandle().equals(h)).findFirst();
  }

  JsonNode start(String token, String actor, boolean register, boolean staff) {
    String key = "vv:webauthn:" + (register ? "add" : staff ? "staff" : "login") + ":" + token;
    try {
      if (register) {
        var credentials = getCredentialIdsForUsername(actor);
        check(credentials.size() < 8, 409, "Remove an old passkey first.");
        var req =
            rp.startRegistration(
                StartRegistrationOptions.builder()
                    .user(
                        UserIdentity.builder()
                            .name(actor)
                            .displayName("VenueVerse " + actor.substring(0, 8))
                            .id(handle(actor))
                            .build())
                    .authenticatorSelection(
                        AuthenticatorSelectionCriteria.builder()
                            .residentKey(ResidentKeyRequirement.REQUIRED)
                            .userVerification(UserVerificationRequirement.REQUIRED)
                            .build())
                    .build());
        g.redis.setex(key, 180, req.toJson());
        return g.read(req.toCredentialsCreateJson());
      }
      var req =
          rp.startAssertion(
              StartAssertionOptions.builder()
                  .userVerification(UserVerificationRequirement.REQUIRED)
                  .build());
      g.redis.setex(key, 180, req.toJson());
      return g.read(req.toCredentialsGetJson());
    } catch (ResponseStatusException e) {
      throw e;
    } catch (Exception e) {
      throw new ResponseStatusException(
          org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "Passkeys unavailable");
    }
  }

  record Verified(String actor, String credential) {}

  Verified finish(String token, String actor, JsonNode data, boolean register, boolean staff) {
    String request =
        g.redis.getDel(
            "vv:webauthn:" + (register ? "add" : staff ? "staff" : "login") + ":" + token);
    check(request != null, 409, "Challenge expired. Start again.");
    try {
      if (register) {
        var result =
            rp.finishRegistration(
                FinishRegistrationOptions.builder()
                    .request(PublicKeyCredentialCreationOptions.fromJson(request))
                    .response(PublicKeyCredential.parseRegistrationResponseJson(g.encode(data)))
                    .build());
        check(result.isUserVerified(), 403, "Verify on this device.");
        String credential = result.getKeyId().getId().getBase64Url();
        check(
            g.db.update(
                    "insert into passkeys(credential,owner_id,public_key,counter) values(?,?,?,?)"
                        + " on conflict do nothing",
                    credential,
                    actor,
                    result.getPublicKeyCose().getBase64Url(),
                    result.getSignatureCount())
                == 1,
            409,
            "Passkey already registered.");
        return new Verified(actor, credential);
      }
      var result =
          rp.finishAssertion(
              FinishAssertionOptions.builder()
                  .request(AssertionRequest.fromJson(request))
                  .response(PublicKeyCredential.parseAssertionResponseJson(g.encode(data)))
                  .build());
      check(result.isSuccess() && result.isUserVerified(), 403, "Verification failed.");
      var id = result.getCredential().getCredentialId().getBase64Url();
      long counter = result.getSignatureCount();
      check(
          g.db.update(
                  "update passkeys set counter=? where credential=? and owner_id=? and not disabled"
                      + " and (counter<? or (counter=0 and ?=0))",
                  counter,
                  id,
                  result.getUsername(),
                  counter,
                  counter)
              == 1,
          403,
          "Passkey changed.");
      return new Verified(result.getUsername(), id);
    } catch (ResponseStatusException e) {
      throw e;
    } catch (Exception e) {
      throw new ResponseStatusException(
          org.springframework.http.HttpStatus.FORBIDDEN, "Could not verify this passkey.");
    }
  }
}
