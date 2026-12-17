function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

export async function compressImageFile(
  file: File,
  maxDimension = 1000,
  quality = 0.72,
  squareCrop = false
): Promise<string> {
  const rawDataUrl = await readFileAsDataURL(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let sx = 0;
        let sy = 0;
        let sWidth = img.width;
        let sHeight = img.height;

        if (squareCrop && img.width > 0 && img.height > 0) {
          const side = Math.min(img.width, img.height);
          sx = Math.round((img.width - side) / 2);
          sy = Math.round((img.height - side) / 2);
          sWidth = side;
          sHeight = side;
        }

        let width = sWidth;
        let height = sHeight;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed || rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const LOGIN_BG_PRESETS: ReadonlyArray<{
  width: number;
  height: number;
  quality: number;
}> = [
  { width: 780, height: 1688, quality: 0.82 },
  { width: 585, height: 1266, quality: 0.76 },
  { width: 390, height: 844, quality: 0.78 },
  { width: 390, height: 844, quality: 0.58 },
];

export async function fitImageToAspect(
  file: File,
  targetWidth: number,
  targetHeight: number,
  quality = 0.8
): Promise<string> {
  const rawDataUrl = await readFileAsDataURL(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = Math.max(1, img.naturalWidth || img.width);
        const srcH = Math.max(1, img.naturalHeight || img.height);
        const srcRatio = srcW / srcH;
        const targetRatio = targetWidth / targetHeight;

        let sx = 0;
        let sy = 0;
        let sWidth = srcW;
        let sHeight = srcH;

        // Center-crop ("cover") to match exact target aspect ratio without stretching
        if (srcRatio > targetRatio) {
          sWidth = srcH * targetRatio;
          sx = (srcW - sWidth) / 2;
        } else if (srcRatio < targetRatio) {
          sHeight = srcW / targetRatio;
          sy = (srcH - sHeight) / 2;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#121213';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed || rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function saveLoginBackgroundFromFile(
  file: File,
  onSave: (dataUrl: string) => boolean
): Promise<boolean> {
  for (const preset of LOGIN_BG_PRESETS) {
    const dataUrl = await fitImageToAspect(
      file,
      preset.width,
      preset.height,
      preset.quality
    );
    if (onSave(dataUrl)) {
      return true;
    }
  }
  return false;
}

export function safeSetLocalStorage(key: string, value: string): boolean {
  try {
    if (!value) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
    return true;
  } catch {
    return false;
  }
}

export function safeGetLocalStorage(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}
