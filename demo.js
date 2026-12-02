import { adjustableEffects, applyEffect } from './effects.js';
import { sampleImage } from './samples.js';
import {addLocalJob, refreshLocalJobs, showOutputs} from './dashboard.js?v=3';

const form = document.querySelector('#process-form');
const input = document.querySelector('#file');
const preset = document.querySelector('#preset');
const effect = document.querySelector('#effect');
const strength = document.querySelector('#strength');
const sampleButton = document.querySelector('#sample');
const sampleChoice = document.querySelector('#sample-image');
const status = document.querySelector('#status');
const selected = document.querySelector('#selected-files');
const dropzone = document.querySelector('#dropzone');
const acceptedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
let selectedFiles = [];
let processing = false;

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

function selectFiles(files) {
  selectedFiles = [...files];
  selected.textContent = selectedFiles.length
    ? `${selectedFiles.length} ${selectedFiles.length === 1 ? 'file' : 'files'} selected` : 'No files selected';
}

async function processImages(files, sample = false) {
  if (processing) return;
  processing = true;
  for (const control of form.elements) control.disabled = true;

  const options = {preset: preset.value, effect: effect.value, strength: Number(strength.value)};
  let completed = 0;
  let first;
  delete status.dataset.error;
  try {
    for (const [index, file] of files.entries()) {
      const job = {
        ...options, id: crypto.randomUUID(), source: 'Browser', created: Date.now(),
        filename: sample ? sampleChoice.selectedOptions[0].text : file.name,
        status: 'running',
      };
      addLocalJob(job);
      status.textContent = `Processing image ${index + 1} of ${files.length}…`;
      try {
        Object.assign(job, await variants(file, job.preset, job.effect, job.strength), {status: 'completed'});
        completed++;
        first ??= job;
      } catch (error) {
        Object.assign(job, {status: 'failed', error: error.message});
      }
      refreshLocalJobs();
    }
    const failures = files.length - completed;
    status.textContent = `${completed} ${completed === 1 ? 'image' : 'images'} processed.` +
      (failures ? ` ${failures} failed. See Recent Jobs.` : '');
    if (failures) status.dataset.error = '';
    if (files.length === 1 && first) showOutputs(first);
  } finally {
    processing = false;
    for (const control of form.elements) control.disabled = false;
  }
}

effect.addEventListener('change', () => {
  document.querySelector('#strength-control').hidden = !adjustableEffects.has(effect.value);
});
strength.addEventListener('input', () => {
  document.querySelector('#strength-value').value = strength.value;
});
dropzone.addEventListener('click', () => input.click());
dropzone.addEventListener('dragover', event => {
  event.preventDefault();
  if (!processing) dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', event => {
  event.preventDefault();
  dropzone.classList.remove('dragover');
  if (!processing) {
    input.value = '';
    selectFiles(event.dataTransfer.files);
  }
});
input.addEventListener('change', () => selectFiles(input.files));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (processing) return;
  if (!selectedFiles.length) {
    status.textContent = 'Select at least one image to process.';
    status.dataset.error = '';
    return;
  }
  await processImages(selectedFiles);
  input.value = '';
  selectFiles([]);
});

sampleButton.addEventListener('click', async () => {
  if (processing) return;
  sampleButton.disabled = true;
  try {
    await processImages([await sampleImage(sampleChoice.value)], true);
  } catch (error) {
    status.textContent = error.message;
    status.dataset.error = '';
  } finally {
    sampleButton.disabled = false;
  }
});
