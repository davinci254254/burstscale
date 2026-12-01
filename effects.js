export const adjustableEffects = new Set(['gaussian-blur', 'sharpen', 'pixelate']);

function canvasFor(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function grayscale(pixels) {
  for (let i = 0; i < pixels.length; i += 4) {
    const gray = .299 * pixels[i] + .587 * pixels[i + 1] + .114 * pixels[i + 2];
    pixels[i] = pixels[i + 1] = pixels[i + 2] = gray;
  }
}

function convolve(context, input, kernel, monochrome) {
  const {width, height, data} = input;
  const output = context.createImageData(width, height);
  output.data.set(data);
  const stride = width * 4;
  const offsets = [-stride - 4, -stride, -stride + 4, -4, 0, 4, stride - 4, stride, stride + 4];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const pixel = y * stride + x * 4;
      for (let channel = 0; channel < (monochrome ? 1 : 3); channel += 1) {
        let sum = 0;
        for (let i = 0; i < offsets.length; i += 1) {
          sum += data[pixel + channel + offsets[i]] * kernel[i];
        }
        output.data[pixel + channel] = sum;
      }
      if (monochrome) output.data[pixel + 1] = output.data[pixel + 2] = output.data[pixel];
    }
  }
  context.putImageData(output, 0, 0);
}

export function applyEffect(bitmap, effect, strength) {
  if (effect === 'none') return bitmap;
  const {width, height} = bitmap;
  const canvas = canvasFor(width, height);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);

  if (effect === 'gaussian-blur') {
    context.globalCompositeOperation = 'source-atop';
    context.filter = `blur(${strength}px)`;
    context.drawImage(bitmap, 0, 0);
  } else if (effect === 'pixelate') {
    const block = strength * 4;
    const reduced = canvasFor(Math.ceil(width / block), Math.ceil(height / block));
    const reducedContext = reduced.getContext('2d');
    reducedContext.imageSmoothingQuality = 'high';
    reducedContext.drawImage(bitmap, 0, 0, reduced.width, reduced.height);
    context.globalCompositeOperation = 'source-atop';
    context.imageSmoothingEnabled = false;
    context.drawImage(reduced, 0, 0, width, height);
  } else {
    const pixels = context.getImageData(0, 0, width, height);
    if (effect === 'grayscale' || effect === 'edge-detection') grayscale(pixels.data);
    if (effect === 'grayscale') {
      context.putImageData(pixels, 0, 0);
    } else if (effect === 'edge-detection') {
      convolve(context, pixels, [-1, -1, -1, -1, 8, -1, -1, -1, -1], true);
    } else {
      const weight = strength * .04;
      convolve(context, pixels, [0, -weight, 0, -weight, 1 + 4 * weight, -weight, 0, -weight, 0], false);
    }
  }
  return canvas;
}
