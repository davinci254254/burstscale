const form = document.querySelector('#process-form');
const input = document.querySelector('#file');
const preset = document.querySelector('#preset');
const sampleButton = document.querySelector('#sample');
const status = document.querySelector('#status');
const gallery = document.querySelector('#gallery');
const placeholder = document.querySelector('#placeholder');
const acceptedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
let urls = [];

function createVariant(bitmap, name, type, width, height, crop) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (type === 'image/jpeg') {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = 'high';
  if (crop) {
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, width, height);
  } else {
    context.drawImage(bitmap, 0, 0, width, height);
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      canvas.width = canvas.height = 0;
      if (!blob || blob.type !== type) {
        reject(new Error('This browser could not export the selected format. Try the Thumbnail preset or another browser.'));
        return;
      }
      resolve({name, width, height, blob});
    }, type, 0.85);
  });
}

async function variants(file, recipe) {
  if (!acceptedTypes.has(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose an image under 10 MiB.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('The selected image could not be decoded.');
  }
  try {
    if (bitmap.width * bitmap.height > 20_000_000) throw new Error('Choose an image under 20 megapixels.');
    if (recipe === 'thumbnail') {
      const ratio = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
      return [await createVariant(bitmap, 'thumbnail.jpg', 'image/jpeg',
        Math.max(1, Math.round(bitmap.width * ratio)), Math.max(1, Math.round(bitmap.height * ratio)), false)];
    }
    const side = Math.min(256, bitmap.width, bitmap.height);
    const outputs = [await createVariant(bitmap, 'preview.webp', 'image/webp', side, side, true)];
    for (const width of [640, 1280, 1920]) {
      const height = Math.max(1, Math.round(bitmap.height * width / bitmap.width));
      if (width > bitmap.width || height > 16383) break;
      outputs.push(await createVariant(bitmap, `web-${width}.webp`, 'image/webp', width, height, false));
    }
    return outputs;
  } finally {
    bitmap.close();
  }
}

function card(output) {
  const url = URL.createObjectURL(output.blob);
  urls.push(url);
  const figure = document.createElement('figure');
  figure.className = 'output-card';
  const preview = document.createElement('img');
  preview.src = url;
  preview.alt = output.name;
  const label = document.createElement('figcaption');
  label.textContent = `${output.name} · ${output.width} × ${output.height}`;
  const link = document.createElement('a');
  link.href = url;
  link.download = output.name;
  link.textContent = 'Download';
  link.setAttribute('aria-label', `Download ${output.name}`);
  figure.append(preview, label, link);
  return figure;
}

async function processImage(getFile) {
  for (const control of form.elements) control.disabled = true;
  gallery.replaceChildren();
  urls.forEach(url => URL.revokeObjectURL(url));
  urls = [];
  placeholder.hidden = true;
  delete status.dataset.error;
  status.textContent = 'Processing image…';
  try {
    const outputs = await variants(await getFile(), preset.value);
    gallery.replaceChildren(...outputs.map(card));
    status.textContent = outputs.length === 1 ? '1 image ready.' : `${outputs.length} images ready.`;
  } catch (error) {
    status.dataset.error = '';
    status.textContent = error.message;
    placeholder.hidden = false;
  } finally {
    for (const control of form.elements) control.disabled = false;
  }
}

preset.addEventListener('change', () => {
  document.querySelector('#preset-description').textContent = preset.value === 'thumbnail'
    ? 'A JPEG that fits within 256 × 256 pixels.'
    : 'A square preview and WebP images at up to three widths.';
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const [file] = input.files;
  if (file) processImage(() => file);
});
function sampleImage() {
  const canvas = document.createElement('canvas');
  canvas.width = 2240;
  canvas.height = 1260;
  const context = canvas.getContext('2d');
  const sky = context.createLinearGradient(0, 0, 0, 900);
  sky.addColorStop(0, '#294e86');
  sky.addColorStop(1, '#f5a66d');
  context.fillStyle = sky;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffe9b5';
  context.beginPath();
  context.arc(1560, 410, 130, 0, Math.PI * 2);
  context.fill();
  const layers = [
    ['#69789a', 770, 155, 1.4],
    ['#406787', 920, 205, 3.8],
    ['#193d58', 1090, 190, 5],
  ];
  for (const [color, baseline, amplitude, phase] of layers) {
    context.beginPath();
    context.moveTo(0, canvas.height);
    for (let x = 0; x <= canvas.width; x += 14) {
      const ridge = Math.abs(Math.sin(x / 359 + phase)) + 0.34 * Math.sin(x / 69 + phase);
      context.lineTo(x, baseline - amplitude * ridge);
    }
    context.lineTo(canvas.width, canvas.height);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not generate the sample.')), 'image/jpeg', 0.9);
  });
}

sampleButton.addEventListener('click', () => processImage(sampleImage));
