import { adjustableEffects, applyEffect } from './effects.js';
import { sampleImage } from './samples.js';

const form = document.querySelector('#process-form');
const input = document.querySelector('#file');
const preset = document.querySelector('#preset');
const effect = document.querySelector('#effect');
const strength = document.querySelector('#strength');
const comparison = document.querySelector('#comparison');
const comparisonImages = document.querySelector('#comparison-images');
const sampleButton = document.querySelector('#sample');
const sampleChoice = document.querySelector('#sample-image');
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

async function variants(file, recipe, selectedEffect, level) {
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
    const thumbnail = recipe === 'thumbnail';
    const ratio = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const side = Math.min(256, bitmap.width, bitmap.height);
    const width = thumbnail ? Math.max(1, Math.round(bitmap.width * ratio)) : side;
    const height = thumbnail ? Math.max(1, Math.round(bitmap.height * ratio)) : side;
    const original = selectedEffect === 'none' ? null
      : await createVariant(bitmap, 'Original', 'image/png', width, height, !thumbnail);
    const edited = applyEffect(bitmap, selectedEffect, level);
    const outputs = [await createVariant(edited,
      thumbnail ? 'thumbnail.jpg' : 'preview.webp',
      thumbnail ? 'image/jpeg' : 'image/webp', width, height, !thumbnail)];
    if (!thumbnail) {
      for (const candidateWidth of [640, 1280, 1920]) {
        const candidateHeight = Math.max(1, Math.round(bitmap.height * candidateWidth / bitmap.width));
        if (candidateWidth > bitmap.width || candidateHeight > 16383) break;
        outputs.push(await createVariant(edited, `web-${candidateWidth}.webp`, 'image/webp',
          candidateWidth, candidateHeight, false));
      }
    }
    return {original, outputs};
  } finally {
    bitmap.close();
  }
}

function card(output, comparisonLabel) {
  const url = URL.createObjectURL(output.blob);
  urls.push(url);
  const figure = document.createElement('figure');
  figure.className = 'output-card';
  const preview = document.createElement('img');
  preview.src = url;
  preview.alt = comparisonLabel ?? output.name;
  const label = document.createElement('figcaption');
  label.textContent = comparisonLabel ?? `${output.name} · ${output.width} × ${output.height}`;
  figure.append(preview, label);
  if (comparisonLabel) return figure;
  const link = document.createElement('a');
  link.href = url;
  link.download = output.name;
  link.textContent = 'Download';
  link.setAttribute('aria-label', `Download ${output.name}`);
  figure.append(link);
  return figure;
}

async function processImage(getFile) {
  for (const control of form.elements) control.disabled = true;
  gallery.replaceChildren();
  comparison.hidden = true;
  comparisonImages.replaceChildren();
  urls.forEach(url => URL.revokeObjectURL(url));
  urls = [];
  placeholder.hidden = true;
  delete status.dataset.error;
  status.textContent = 'Processing image…';
  try {
    const {original, outputs} = await variants(await getFile(), preset.value, effect.value, +strength.value);
    gallery.replaceChildren(...outputs.map(output => card(output)));
    if (original) {
      const effectName = effect.selectedOptions[0].text;
      comparisonImages.append(card(original, 'Original'), card(outputs[0], effectName));
      comparison.hidden = false;
    }
    status.textContent = outputs.length === 1 ? '1 image ready.' : `${outputs.length} images ready.`;
  } catch (error) {
    status.dataset.error = '';
    status.textContent = error.message;
    placeholder.hidden = false;
  } finally {
    for (const control of form.elements) control.disabled = false;
  }
}

effect.addEventListener('change', () => {
  document.querySelector('#strength-control').hidden = !adjustableEffects.has(effect.value);
});
strength.addEventListener('input', () => {
  document.querySelector('#strength-value').value = strength.value;
});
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

sampleButton.addEventListener('click', () => {
  processImage(() => sampleImage(sampleChoice.value));
});
