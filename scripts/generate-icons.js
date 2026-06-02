const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const iconDir = path.join(root, "icons");
const sizes = [16, 32, 48, 128];

fs.mkdirSync(iconDir, { recursive: true });

for (const size of sizes) {
  const image = createImage(size, size);
  drawRoundedRect(image, 0, 0, size, size, Math.max(2, size * 0.16), [52, 45, 105, 255]);
  drawObsidianLikeCrystal(image);
  drawWechatBadge(image);

  const file = path.join(iconDir, `icon-${size}.png`);
  fs.writeFileSync(file, encodePng(image.width, image.height, image.data));
}

function createImage(width, height) {
  return {
    width,
    height,
    data: new Uint8Array(width * height * 4)
  };
}

function setPixel(image, x, y, color) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
    return;
  }

  const index = (Math.floor(y) * image.width + Math.floor(x)) * 4;
  const alpha = color[3] / 255;
  const inverse = 1 - alpha;

  image.data[index] = Math.round(color[0] * alpha + image.data[index] * inverse);
  image.data[index + 1] = Math.round(color[1] * alpha + image.data[index + 1] * inverse);
  image.data[index + 2] = Math.round(color[2] * alpha + image.data[index + 2] * inverse);
  image.data[index + 3] = Math.round(255 * alpha + image.data[index + 3] * inverse);
}

function drawRoundedRect(image, x, y, width, height, radius, color) {
  for (let py = 0; py < image.height; py += 1) {
    for (let px = 0; px < image.width; px += 1) {
      const dx = Math.max(x - px, 0, px - (x + width - 1));
      const dy = Math.max(y - py, 0, py - (y + height - 1));
      const cornerX = px < x + radius ? x + radius : px > x + width - radius ? x + width - radius : px;
      const cornerY = py < y + radius ? y + radius : py > y + height - radius ? y + height - radius : py;
      const inCorner = px !== cornerX || py !== cornerY;
      const cornerDistance = Math.hypot(px - cornerX, py - cornerY);

      if ((dx === 0 && dy === 0 && !inCorner) || cornerDistance <= radius) {
        setPixel(image, px, py, color);
      }
    }
  }
}

function drawObsidianLikeCrystal(image) {
  const s = image.width;
  const center = s * 0.43;
  const top = s * 0.1;
  const left = s * 0.16;
  const right = s * 0.72;
  const bottom = s * 0.78;

  fillPolygon(image, [
    [center, top],
    [right, s * 0.34],
    [s * 0.6, bottom],
    [s * 0.28, s * 0.66],
    [left, s * 0.34]
  ], [150, 126, 255, 255]);

  fillPolygon(image, [
    [center, top],
    [right, s * 0.34],
    [center, s * 0.4]
  ], [211, 199, 255, 255]);

  fillPolygon(image, [
    [left, s * 0.34],
    [center, top],
    [center, s * 0.4],
    [s * 0.28, s * 0.66]
  ], [116, 91, 226, 255]);

  fillPolygon(image, [
    [center, s * 0.4],
    [right, s * 0.34],
    [s * 0.6, bottom],
    [s * 0.28, s * 0.66]
  ], [88, 70, 190, 255]);

  fillPolygon(image, [
    [center, s * 0.4],
    [s * 0.6, bottom],
    [s * 0.42, s * 0.7],
    [s * 0.28, s * 0.66]
  ], [196, 143, 255, 230]);
}

function drawWechatBadge(image) {
  const s = image.width;
  const badgeSize = s * 0.42;
  const badgeX = s - badgeSize - s * 0.04;
  const badgeY = s - badgeSize - s * 0.04;
  const radius = badgeSize * 0.24;

  drawRoundedRect(image, badgeX - s * 0.025, badgeY - s * 0.025, badgeSize + s * 0.05, badgeSize + s * 0.05, radius, [255, 255, 255, 245]);
  drawRoundedRect(image, badgeX, badgeY, badgeSize, badgeSize, radius, [27, 196, 82, 255]);
  fillEllipse(image, badgeX + badgeSize * 0.4, badgeY + badgeSize * 0.43, badgeSize * 0.28, badgeSize * 0.2, [255, 255, 255, 255]);
  fillEllipse(image, badgeX + badgeSize * 0.61, badgeY + badgeSize * 0.56, badgeSize * 0.24, badgeSize * 0.18, [255, 255, 255, 255]);
  fillCircle(image, badgeX + badgeSize * 0.31, badgeY + badgeSize * 0.4, Math.max(1, badgeSize * 0.035), [27, 196, 82, 255]);
  fillCircle(image, badgeX + badgeSize * 0.46, badgeY + badgeSize * 0.4, Math.max(1, badgeSize * 0.035), [27, 196, 82, 255]);
}

function fillEllipse(image, cx, cy, rx, ry, color) {
  const minX = Math.floor(cx - rx);
  const maxX = Math.ceil(cx + rx);
  const minY = Math.floor(cy - ry);
  const maxY = Math.ceil(cy + ry);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const value = ((x - cx) ** 2) / (rx ** 2) + ((y - cy) ** 2) / (ry ** 2);
      if (value <= 1) {
        setPixel(image, x, y, color);
      }
    }
  }
}

function fillCircle(image, cx, cy, radius, color) {
  fillEllipse(image, cx, cy, radius, radius, color);
}

function fillPolygon(image, points, color) {
  const minX = Math.floor(Math.min(...points.map(([x]) => x)));
  const maxX = Math.ceil(Math.max(...points.map(([x]) => x)));
  const minY = Math.floor(Math.min(...points.map(([, y]) => y)));
  const maxY = Math.ceil(Math.max(...points.map(([, y]) => y)));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (isPointInPolygon(x + 0.5, y + 0.5, points)) {
        setPixel(image, x, y, color);
      }
    }
  }
}

function isPointInPolygon(x, y, points) {
  let inside = false;

  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = points[i][0];
    const yi = points[i][1];
    const xj = points[j][0];
    const yj = points[j][1];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);

  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", Buffer.from([
      ...uint32(width),
      ...uint32(height),
      8,
      6,
      0,
      0,
      0
    ])),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const body = Buffer.concat([typeBuffer, data]);
  return Buffer.concat([
    Buffer.from(uint32(data.length)),
    body,
    Buffer.from(uint32(crc32(body)))
  ]);
}

function uint32(value) {
  return [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255
  ];
}

function crc32(buffer) {
  let crc = 0xffffffff;

  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}
