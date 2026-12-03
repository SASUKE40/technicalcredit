package app;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

public class PriceCache {
  private final Map<String, Long> entries = new LinkedHashMap<>();
  private final Function<String, Long> loader;
  private final int capacity;
  private int hits;
  private int misses;

  public PriceCache(Function<String, Long> loader, int capacity) {
    this.loader = loader;
    this.capacity = capacity;
  }

  public long get(String sku) {
    Long cached = entries.get(sku);
    if (cached != null) {
      hits++;
      System.out.println("cache hit " + sku + " (" + hits + ")");
      return cached;
    }
    long start = System.nanoTime();
    long price = loader.apply(sku);
    misses++;
    System.out.println("miss " + sku + " took " + (System.nanoTime() - start));
    if (entries.size() >= capacity) {
      String oldest = entries.keySet().iterator().next();
      entries.remove(oldest);
      System.out.println("evict " + oldest);
    }
    entries.put(sku, price);
    return price;
  }
}
