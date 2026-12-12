type Frame = {x: number; y: number; width: number; height: number};
const full: Frame = {x: 0, y: 0, width: 1, height: 1};
const frames = new Map<string, Frame>();

// Look for two solid black margins. Dark scenes and unpadded 4:3 thumbnails
// should keep their original framing.
export function videoFrame({data, width, height}: ImageData): Frame {
  function margins(length: number, across: number, step: number, stride: number) {
    function edge(start: number, direction: number) {
      let size = 0;
      for (; size < length * .4; size++) {
        let sum = 0;
        for (let i = 0; i < across; i++) {
          const at = 4 * ((start + size * direction) * step + i * stride);
          const value = Math.max(data[at], data[at + 1], data[at + 2]);
          if (value > 32 || data[at + 3] < 240) return size;
          sum += value;
        }
        if (sum > 10 * across) break;
      }
      return size;
    }
    const a = edge(0, 1), b = edge(length - 1, -1);
    if (Math.min(a,b) < 2 || Math.max(a,b) >= length * .4 || Math.max(a,b) > Math.min(a,b) * 1.5) return [0, 1];
    // Skip the boundary samples too, where JPEG compression mixes the band with the picture.
    return [(a + 1) / length, 1 - (a + b + 2) / length];
  }
  const [x, w] = margins(width, height, 1, width);
  const [y, h] = margins(height, width, width, 1);
  return {x, y, width: w, height: h};
}

export function imageFrame(image: HTMLImageElement, trimBars?: boolean) {
  if (!trimBars) return full;
  const url = image.currentSrc || image.src;
  const cached = frames.get(url);
  if (cached) return cached;
  const sample = document.createElement('canvas');
  sample.width = sample.height = 128;
  const ctx = sample.getContext('2d', {willReadFrequently: true});
  if (!ctx) return full;
  try {
    ctx.drawImage(image, 0, 0, 128, 128);
    const frame = videoFrame(ctx.getImageData(0, 0, 128, 128));
    frames.set(url, frame);
    return frame;
  } catch {
    // A remote host may allow display only.
    return full;
  }
}

// Expand the image inside its clipped parent. Keep object-fit: cover working
// relative to the visible frame, even when the card changes size.
export function fitVideoCover(image: HTMLImageElement) {
  const {x, y, width, height} = imageFrame(image, true);
  if (width === 1 && height === 1) return;
  image.style.left = -100 * x / width + '%';
  image.style.top = -100 * y / height + '%';
  image.style.width = 100 / width + '%';
  image.style.height = 100 / height + '%';
  image.style.objectPosition = (x + .5 * width) * 100 + '% ' + (y + .36 * height) * 100 + '%';
}
