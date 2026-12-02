package app;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

interface PriceLookup {
  Long priceOf(String sku);

  long priceOrDefault(String sku, long fallback);
}

public class PriceList implements PriceLookup {
  public Map<String, Long> prices;
  public List<String> skus = new ArrayList<>();

  public PriceList(HashMap<String, Long> prices) {
    this.prices = prices;
    this.skus.addAll(prices.keySet());
  }

  @Override
  public Long priceOf(String sku) {
    return prices.get(sku);
  }

  @Override
  public long priceOrDefault(String sku, long fallback) {
    Long price = prices.get(sku);
    return price == null ? fallback : price;
  }

  public List<String> getSkus() {
    return skus;
  }

  public void setPrice(String sku, long cents) {
    prices.put(sku, cents);
    skus.add(sku);
  }
}
