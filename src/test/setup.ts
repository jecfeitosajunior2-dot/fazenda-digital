import "@testing-library/jest-dom";

const ls = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (k: string) => ls.get(k) ?? null,
    setItem: (k: string, v: string) => ls.set(k, v),
    removeItem: (k: string) => ls.delete(k),
    clear: () => ls.clear(),
    key: (i: number) => Array.from(ls.keys())[i] ?? null,
    get length() {
      return ls.size;
    },
  },
  writable: true,
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
