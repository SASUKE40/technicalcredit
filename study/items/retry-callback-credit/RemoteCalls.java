package app;

import java.util.function.Supplier;

class InventoryApi {
  long price(String sku) {
    return 1299;
  }

  int stock(String sku) {
    return 4;
  }
}

public class RemoteCalls {
  private final InventoryApi api;
  private final int attempts;

  public RemoteCalls(InventoryApi api, int attempts) {
    this.api = api;
    this.attempts = attempts;
  }

  public <T> T withRetry(Supplier<T> action) {
    RuntimeException last = null;
    for (int i = 1; i <= attempts; i++) {
      try {
        return action.get();
      } catch (RuntimeException e) {
        last = e;
        pause(i);
      }
    }
    throw new IllegalStateException("Gave up after " + attempts, last);
  }

  public long fetchPrice(String sku) {
    return withRetry(() -> api.price(sku));
  }

  public int fetchStock(String sku) {
    return withRetry(() -> api.stock(sku));
  }

  private static void pause(int attempt) {
    try {
      Thread.sleep(100L * attempt);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }
}
