package app;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

interface CacheStats {
  CacheStats NONE = new CacheStats() {};

  default void hit(String key) {}

  default void miss(String key, long loadNanos) {}

  default void evicted(String key) {}
}

public class PriceCache {
  private final Map<String, Long> entries = new LinkedHashMap<>();
  private final Function<String, Long> loader;
  private final CacheStats stats;
  private final int capacity;

  public PriceCache(Function<String, Long> loader, int capacity, CacheStats stats) {
    this.loader = loader;
    this.capacity = capacity;
    this.stats = stats == null ? CacheStats.NONE : stats;
  }

  public long get(String sku) {
    Long cached = entries.get(sku);
    if (cached != null) {
      stats.hit(sku);
      return cached;
    }
    long start = System.nanoTime();
    long price = loader.apply(sku);
    stats.miss(sku, System.nanoTime() - start);
    if (entries.size() >= capacity) {
      String oldest = entries.keySet().iterator().next();
      entries.remove(oldest);
      stats.evicted(oldest);
    }
    entries.put(sku, price);
    return price;
  }
}
