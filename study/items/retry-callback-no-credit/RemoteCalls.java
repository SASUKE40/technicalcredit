package app;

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

  public RemoteCalls(InventoryApi api) {
    this.api = api;
  }

  public long fetchPrice(String sku) {
    RuntimeException last = null;
    for (int i = 1; i <= 3; i++) {
      try {
        return api.price(sku);
      } catch (RuntimeException e) {
        last = e;
        pause(i);
      }
    }
    throw new IllegalStateException("price failed", last);
  }

  public int fetchStock(String sku) {
    RuntimeException last = null;
    for (int i = 1; i <= 3; i++) {
      try {
        return api.stock(sku);
      } catch (RuntimeException e) {
        last = e;
        pause(i);
      }
    }
    throw new IllegalStateException("stock failed", last);
  }

  private static void pause(int attempt) {
    try {
      Thread.sleep(100L * attempt);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }
}
