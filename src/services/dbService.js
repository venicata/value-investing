import { openDB } from 'idb';

const DB_NAME = 'ValueInvestingDB';
const STORE_NAME = 'stocks';
const VERSION = 2; // Increased version for schema change

export const dbService = {
  async init() {
    return openDB(DB_NAME, VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 2) {
          if (db.objectStoreNames.contains(STORE_NAME)) {
            db.deleteObjectStore(STORE_NAME);
          }
        }
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          // Use a composite key or a unique auto-incrementing ID to allow multiple entries per ticker
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
          store.createIndex('by-ticker', 'ticker');
          store.createIndex('by-date', 'updatedAt');
        }
      },
    });
  },

  async saveStock(stock) {
    const db = await this.init();
    // Create a plain object to avoid DataCloneError from Vue Proxies
    const cleanStock = JSON.parse(JSON.stringify(stock));
    return db.put(STORE_NAME, cleanStock);
  },

  async getHistoryForTicker(ticker) {
    const db = await this.init();
    const all = await db.getAllFromIndex(STORE_NAME, 'by-ticker', ticker);
    return all.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  },

  async getAllLatest() {
    const db = await this.init();
    const all = await db.getAll(STORE_NAME);
    
    // Group by ticker and take the latest one
    const latestMap = new Map();
    all.forEach(item => {
      const existing = latestMap.get(item.ticker);
      if (!existing || new Date(item.updatedAt) > new Date(existing.updatedAt)) {
        latestMap.set(item.ticker, item);
      }
    });
    
    return Array.from(latestMap.values());
  },

  async deleteStock(id) {
    const db = await this.init();
    return db.delete(STORE_NAME, id);
  },

  async deleteTickerHistory(ticker) {
    const db = await this.init();
    const items = await db.getAllFromIndex(STORE_NAME, 'by-ticker', ticker);
    const tx = db.transaction(STORE_NAME, 'readwrite');
    for (const item of items) {
      tx.store.delete(item.id);
    }
    await tx.done;
  },

  async toggleFavorite(ticker, isFavorite) {
    const db = await this.init();
    const items = await db.getAllFromIndex(STORE_NAME, 'by-ticker', ticker);
    const tx = db.transaction(STORE_NAME, 'readwrite');
    for (const item of items) {
      item.isFavorite = isFavorite;
      tx.store.put(item);
    }
    await tx.done;
  },

  async saveNote(ticker, note) {
    const db = await this.init();
    const items = await db.getAllFromIndex(STORE_NAME, 'by-ticker', ticker);
    const tx = db.transaction(STORE_NAME, 'readwrite');
    for (const item of items) {
      item.note = note;
      tx.store.put(item);
    }
    await tx.done;
  }
};
