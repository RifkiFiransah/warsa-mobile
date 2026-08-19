export interface Item {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  quantity: number;
  location: {
    rack: string;
    shelf: string;
    position: string;
  };
  status: "available" | "reserved" | "damaged" | "missing";
  condition: "excellent" | "good" | "fair" | "poor";
  lastUpdated: string;
  warehouse?: string;
}

export interface ScanResult {
  item: Item;
  scannedAt: string;
  scannedBy?: string;
}
