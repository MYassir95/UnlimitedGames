function imageDimensions(image) {
  return {
    width: image?.naturalWidth || image?.width,
    height: image?.naturalHeight || image?.height,
  };
}

export function validateTilemap(tilemap) {
  if (!tilemap || !Number.isInteger(tilemap.width) || tilemap.width <= 0
      || !Number.isInteger(tilemap.height) || tilemap.height <= 0
      || !Number.isFinite(tilemap.tileSize) || tilemap.tileSize <= 0
      || !Array.isArray(tilemap.layers)) {
    throw new TypeError("Tilemap needs positive width, height, tileSize, and a layer array");
  }
  for (const layer of tilemap.layers) {
    if (!layer || typeof layer.name !== "string" || !Array.isArray(layer.data)
        || layer.data.length !== tilemap.width * tilemap.height
        || layer.data.some((id) => !Number.isInteger(id) || id < 0)) {
      throw new TypeError("Each tilemap layer needs a name and width * height non-negative integer tile IDs");
    }
  }
  const descriptor = tilemap.tileset?.image ? tilemap.tileset : { image: tilemap.tileset };
  const dimensions = imageDimensions(descriptor.image);
  if (!descriptor.image || !Number.isFinite(dimensions.width) || !Number.isFinite(dimensions.height)
      || dimensions.width <= 0 || dimensions.height <= 0) {
    throw new TypeError("Tilemap tileset needs a loaded image");
  }
  const tileWidth = descriptor.tileWidth ?? tilemap.tileSize;
  const tileHeight = descriptor.tileHeight ?? tileWidth;
  const columns = descriptor.columns ?? Math.floor(dimensions.width / tileWidth);
  const rows = descriptor.rows ?? Math.floor(dimensions.height / tileHeight);
  if (![tileWidth, tileHeight, columns, rows].every(Number.isFinite)
      || tileWidth <= 0 || tileHeight <= 0 || !Number.isInteger(columns) || !Number.isInteger(rows)
      || columns <= 0 || rows <= 0 || columns * tileWidth > dimensions.width || rows * tileHeight > dimensions.height) {
    throw new RangeError("Tilemap tileset dimensions do not fit its image");
  }
  return { image: descriptor.image, tileWidth, tileHeight, columns, rows, dimensions };
}

export function drawTilemap(context, tilemap, { x = 0, y = 0, layer = null, tileScale = 1 } = {}) {
  if (!context || typeof context.drawImage !== "function") throw new TypeError("drawTilemap requires a Canvas 2D context");
  if (![x, y, tileScale].every(Number.isFinite) || tileScale <= 0) {
    throw new TypeError("Tilemap offset must be finite and tileScale positive");
  }
  const tileset = validateTilemap(tilemap);
  const layers = layer === null ? tilemap.layers : tilemap.layers.filter((entry) => entry.name === layer);
  if (layer !== null && layers.length === 0) throw new RangeError(`Unknown tilemap layer "${layer}"`);
  const destinationSize = tilemap.tileSize * tileScale;
  let drawn = 0;
  for (const mapLayer of layers) {
    for (let index = 0; index < mapLayer.data.length; index += 1) {
      const tileId = mapLayer.data[index];
      if (tileId === 0) continue;
      const tileIndex = tileId - 1;
      const sourceX = (tileIndex % tileset.columns) * tileset.tileWidth;
      const sourceY = Math.floor(tileIndex / tileset.columns) * tileset.tileHeight;
      if (sourceY + tileset.tileHeight > tileset.dimensions.height) {
        throw new RangeError(`Tile ID ${tileId} exceeds the tileset frame count`);
      }
      const destinationX = x + (index % tilemap.width) * destinationSize;
      const destinationY = y + Math.floor(index / tilemap.width) * destinationSize;
      context.drawImage(
        tileset.image,
        sourceX, sourceY, tileset.tileWidth, tileset.tileHeight,
        destinationX, destinationY, destinationSize, destinationSize,
      );
      drawn += 1;
    }
  }
  return drawn;
}
