package vv;

import java.awt.image.BufferedImage;
import java.io.*;
import java.util.*;
import javax.imageio.*;
import javax.imageio.stream.*;

final class Avatar {
  static byte[] clean(String input) {
    try {
      if (input.length() > 54616) throw new IOException();
      byte[] data = Base64.getDecoder().decode(input);
      if (data.length > 40960) throw new IOException();
      try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(data))) {
        var readers = ImageIO.getImageReaders(stream);
        if (!readers.hasNext()) throw new IOException();
        var reader = readers.next();
        try {
          reader.setInput(stream, true, true);
          if (!Set.of("PNG", "JPEG").contains(reader.getFormatName().toUpperCase(Locale.ROOT))
              || reader.getWidth(0) > 1024
              || reader.getHeight(0) > 1024) throw new IOException();
          var img = reader.read(0);
          int edge = Math.min(img.getWidth(), img.getHeight());
          var out = new BufferedImage(128, 128, BufferedImage.TYPE_INT_RGB);
          var g = out.createGraphics();
          int x = (img.getWidth() - edge) / 2, y = (img.getHeight() - edge) / 2;
          try {
            g.drawImage(img, 0, 0, 128, 128, x, y, x + edge, y + edge, null);
          } finally {
            g.dispose();
          }
          var bytes = new ByteArrayOutputStream();
          try (var streamOut = new MemoryCacheImageOutputStream(bytes)) {
            if (!ImageIO.write(out, "jpg", streamOut)) throw new IOException();
          }
          return bytes.toByteArray();
        } finally {
          reader.dispose();
        }
      }
    } catch (Exception ex) {
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.BAD_REQUEST,
          "Use a PNG or JPEG up to 40 KiB and 1024 × 1024.");
    }
  }
}
