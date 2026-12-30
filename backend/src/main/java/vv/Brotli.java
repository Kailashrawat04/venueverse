package vv;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.nio.file.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@ConditionalOnProperty(name = "unit", havingValue = "gateway")
class Brotli extends OncePerRequestFilter {
  static boolean accepted(String header) {
    if (header == null) return false;
    for (String token : header.split(",")) {
      String[] parts = token.trim().split("\\s*;\\s*");
      if (!parts[0].equalsIgnoreCase("br")) continue;
      if (parts.length == 1) return true;
      return parts.length == 2
          && parts[1].matches("(?i)q=(?:1(?:\\.0{0,3})?|0\\.[0-9]{1,3})")
          && Double.parseDouble(parts[1].substring(2)) > 0;
    }
    return false;
  }

  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws IOException, ServletException {
    String path = req.getRequestURI();
    if (path.matches("/assets/[A-Za-z0-9._-]+\\.(js|css|svg|json)")
        && (req.getMethod().equals("GET") || req.getMethod().equals("HEAD"))) {
      res.addHeader("Vary", "Accept-Encoding");
      Path br = Path.of(Core.env("WEB_ROOT", "/app/web"), path.substring(1) + ".br");
      if (accepted(req.getHeader("Accept-Encoding"))
          && req.getHeader("Range") == null
          && Files.isRegularFile(br)) {
        res.setHeader("Content-Encoding", "br");
        res.setHeader("Cache-Control", "public,max-age=31536000,immutable");
        res.setContentType(
            switch (path.substring(path.lastIndexOf('.') + 1)) {
              case "js" -> "text/javascript";
              case "css" -> "text/css";
              case "svg" -> "image/svg+xml";
              default -> "application/json";
            });
        res.setContentLengthLong(Files.size(br));
        if (!req.getMethod().equals("HEAD")) Files.copy(br, res.getOutputStream());
        return;
      }
    }
    chain.doFilter(req, res);
  }
}
