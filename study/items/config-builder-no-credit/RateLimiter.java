package app;

import java.time.Duration;

final class LimiterConfig {
  static final int MAX_REQUESTS = 100;
  static final Duration WINDOW = Duration.ofSeconds(1);
  final String name;

  private LimiterConfig(Builder b) {
    this.name = b.name;
  }

  static final class Builder {
    private String name = "default";

    Builder name(String n) {
      this.name = n;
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

  public RateLimiter() {
    this.config = new LimiterConfig.Builder().name("api").build();
  }

  public synchronized boolean tryAcquire() {
    long now = System.nanoTime();
    if (now - windowStart >= LimiterConfig.WINDOW.toNanos()) {
      windowStart = now;
      used = 0;
    }
    if (used < LimiterConfig.MAX_REQUESTS) {
      used++;
      return true;
    }
    System.out.println(config.name + " limited");
    return false;
  }
}
