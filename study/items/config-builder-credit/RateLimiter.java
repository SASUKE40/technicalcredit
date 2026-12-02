package app;

import java.time.Duration;
import java.util.Properties;

final class LimiterConfig {
  final int maxRequests;
  final Duration window;

  private LimiterConfig(Builder b) {
    this.maxRequests = b.maxRequests;
    this.window = b.window;
  }

  static LimiterConfig from(Properties p) {
    return new Builder()
        .maxRequests(Integer.parseInt(p.getProperty("limiter.max", "100")))
        .window(Duration.parse(p.getProperty("limiter.window", "PT1S")))
        .build();
  }

  static final class Builder {
    private int maxRequests = 100;
    private Duration window = Duration.ofSeconds(1);

    Builder maxRequests(int n) {
      this.maxRequests = n;
      return this;
    }

    Builder window(Duration d) {
      this.window = d;
      return this;
    }

    LimiterConfig build() {
      return new LimiterConfig(this);
    }
  }
}

public class RateLimiter {
  private final LimiterConfig config;
  private long windowStart = System.nanoTime();
  private int used;

  public RateLimiter(LimiterConfig config) {
    this.config = config;
  }

  public synchronized boolean tryAcquire() {
    long now = System.nanoTime();
    if (now - windowStart >= config.window.toNanos()) {
      windowStart = now;
      used = 0;
    }
    if (used < config.maxRequests) {
      used++;
      return true;
    }
    return false;
  }
}
