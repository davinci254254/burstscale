import {ec2DemoUrl} from './cloud-config.js?v=3';

const $ = id => document.getElementById(id);
const effectNames = Object.fromEntries([...$('effect').options].map(option => [option.value, option.text]));
const localJobs = [];
const historyLimit = 25;
const list = $('job-list');
const dialog = $('output-dialog');
const outputUrls = [];
const series = [];
const maxPoints = 40;
let cloudJobs = [];
let previousRows = '';

function element(tag, className, text) {
  const item = document.createElement(tag);
  item.className = className;
  item.textContent = text;
  return item;
}

function card(output, comparisonLabel) {
  const figure = element('figure', 'output-card', '');
  const preview = document.createElement('img');
  const label = comparisonLabel ?? `${output.name} · ${output.width} × ${output.height}`;
  const url = output.blob ? URL.createObjectURL(output.blob) : ec2DemoUrl + output.url;
  if (output.blob) outputUrls.push(url);
  preview.src = url;
  preview.alt = comparisonLabel ?? output.name;
  figure.append(preview, element('figcaption', '', label));
  if (!comparisonLabel) {
    const download = element('a', '', 'Download');
    download.href = output.blob ? url : url + '?download=true';
    download.download = output.name;
    download.setAttribute('aria-label', `Download ${output.name}`);
    figure.append(download);
  }
  return figure;
}

export function showOutputs(job) {
  $('output-title').textContent = job.filename;
  $('output-gallery').replaceChildren(...job.outputs.map(output => card(output)));
  $('comparison').hidden = !job.original;
  if (job.original) {
    $('comparison-images').replaceChildren(card(job.original, 'Original'), card(job.outputs[0], effectNames[job.effect]));
  }
  dialog.showModal();
}

dialog.addEventListener('close', () => {
  $('output-gallery').replaceChildren();
  $('comparison-images').replaceChildren();
  for (const url of outputUrls.splice(0)) URL.revokeObjectURL(url);
  renderJobs();
});

function jobRow(job) {
  const row = element('div', 'job-row', '');
  const info = element('div', 'job-primary', '');
  const preset = job.preset === 'web-gallery' ? 'Web Gallery' : 'Thumbnail';
  const detail = [job.source, preset];
  if (job.effect !== 'none') detail.push(effectNames[job.effect]);
  if (job.attempts > 1) detail.push(`Attempt ${job.attempts}`);
  if (job.status === 'failed') detail.push(job.error || 'Processing failed');
  info.append(element('strong', 'job-name', job.filename), element('p', 'job-detail', detail.join(' · ')));
  if (job.outputs?.length) {
    const button = element('button', 'output-button', `View ${job.outputs.length === 1 ? '1 image' : job.outputs.length + ' images'}`);
    button.type = 'button';
    button.addEventListener('click', () => showOutputs(job));
    info.append(button);
  }
  row.append(info, element('span', `state state-${job.status}`, job.status));
  return row;
}

function renderJobs() {
  if (dialog.open) return;
  const recent = [...localJobs, ...cloudJobs].sort((a, b) => b.created - a.created).slice(0, historyLimit);
  const signature = JSON.stringify(recent.map(job => [job.id, job.status, job.attempts]));
  if (signature === previousRows) return;
  previousRows = signature;
  $('jobs-count').textContent = `${recent.length} ${recent.length === 1 ? 'job' : 'jobs'}`;
  list.replaceChildren(...(recent.length ? recent.map(jobRow)
    : [element('p', 'empty-state', 'No jobs yet. Select images or start an EC2 sample batch.')]));
}

export function addLocalJob(job) {
  localJobs.unshift(job);
  if (localJobs.length > historyLimit) localJobs.pop();
  renderJobs();
}

export function refreshLocalJobs() {
  renderJobs();
}

function drawChart() {
  const canvas = $('trend');
  const {width, height} = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const yMax = Math.max(4, Math.ceil(Math.max(0, ...series.flat()) / 4) * 4);
  const innerWidth = width - 48;
  const innerHeight = height - 28;
  ctx.font = '12px system-ui';
  ctx.textAlign = 'right';
  for (let step = 0; step <= 4; step++) {
    const y = 12 + step * innerHeight / 4;
    ctx.strokeStyle = '#2d3a54';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(37, y);
    ctx.lineTo(width - 11, y);
    ctx.stroke();
    ctx.fillStyle = '#a6b4ce';
    ctx.fillText(String(yMax * (4 - step) / 4), 30, y + 4);
  }
  for (const [index, color] of ['#73deb9', '#8eb8ff'].entries()) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let lastPoint;
    series.forEach((reading, i) => {
      const x = 37 + i * innerWidth / (maxPoints - 1);
      const y = 12 + innerHeight * (1 - reading[index] / yMax);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      lastPoint = [x, y];
    });
    ctx.stroke();
    if (lastPoint) {
      ctx.beginPath();
      ctx.arc(...lastPoint, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

export function updateCloud(health, totals, jobs) {
  cloudJobs = jobs;
  renderJobs();
  for (const [id, text] of Object.entries({
    'queued': totals.queued,
    'in-flight': totals.running,
    'completed': totals.completed,
    'submitted': totals.total,
    'failed': totals.failed,
    'workers': health.workers_ready,
    'queue-mode': health.queue,
    'storage-mode': health.storage,
  })) $(id).textContent = text;
  series.push([totals.queued, health.workers_ready]);
  if (series.length > maxPoints) series.shift();
  drawChart();
}

new ResizeObserver(drawChart).observe($('trend'));
