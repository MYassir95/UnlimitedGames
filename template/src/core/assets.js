export function createAssetLoader() {
  const cache = new Map();

  function cached(key, load) {
    if (!cache.has(key)) cache.set(key, load());
    return cache.get(key);
  }

  return {
    loadImage(url) {
      return cached(`image:${url}`, () => new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Failed to load image: ${url}`));
        image.src = url;
      }));
    },

    loadJSON(url) {
      return cached(`json:${url}`, async () => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to load JSON ${url}: ${response.status}`);
        return response.json();
      });
    },

    loadAudio(url) {
      return cached(`audio:${url}`, async () => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to load audio ${url}: ${response.status}`);
        return response.arrayBuffer();
      });
    },

    loadAll(manifest) {
      return Promise.all(Object.entries(manifest).map(async ([name, descriptor]) => {
        const load = this[`load${descriptor.type}`];
        if (typeof load !== "function") throw new Error(`Unknown asset type "${descriptor.type}"`);
        return [name, await load.call(this, descriptor.url)];
      })).then(Object.fromEntries);
    },
  };
}
