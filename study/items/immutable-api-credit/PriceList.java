package app;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

interface PriceLookup {
  Optional<Long> priceOf(String sku);

  default long priceOrDefault(String sku, long fallback) {
    return priceOf(sku).orElse(fallback);
  }
}

public final class PriceList implements PriceLookup {
  private final Map<String, Long> prices;
  private final List<String> skus;

  private PriceList(Map<String, Long> prices) {
    this.prices = Map.copyOf(prices);
    this.skus = List.copyOf(prices.keySet());
  }

  public static PriceList of(Map<String, Long> prices) {
    return new PriceList(prices);
  }

  @Override
  public Optional<Long> priceOf(String sku) {
    return Optional.ofNullable(prices.get(sku));
  }

  public List<String> skus() {
    return skus;
  }

  public PriceList withPrice(String sku, long cents) {
    Map<String, Long> next = new HashMap<>(prices);
    next.put(sku, cents);
    return new PriceList(next);
  }
}
