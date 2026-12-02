import {ec2DemoUrl} from './cloud-config.js?v=3';
import {updateCloud} from './dashboard.js?v=3';

const buttons = document.querySelectorAll('#cloud-batches button[data-count]');
const status = document.querySelector('#cloud-status');
const progress = document.querySelector('#cloud-progress');
const connection = document.querySelector('#connection');
const storageKey = 'burstscale-sample-batches';
const counts = ['total', 'queued', 'running', 'completed', 'failed'];
const oneDay = 24 * 60 * 60 * 1000;
let batches = readBatches();
let submitting = false;
let monitoring = false;
let submissionError = '';

function readBatches() {
  try {
    const records = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
    return records.filter(record => Date.now() - record.created < oneDay).slice(0, 4);
  } catch {
    return [];
  }
}

function saveBatches() {
  const records = batches.map(({id, created}) => ({id, created}));
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    // The current page can still track recent batches when storage is unavailable.
  }
}

function setButtons(ready) {
  for (const button of buttons) button.disabled = !ready;
}

async function request(path, options) {
  const response = await fetch(ec2DemoUrl + path, {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(12000),
  });
  const data = response.headers.get('content-type')?.includes('application/json')
    ? await response.json() : null;
  if (response.ok && data) return data;
  const message = typeof data?.detail === 'string' ? data.detail : 'The EC2 sample service is unavailable.';
  throw Object.assign(new Error(message), {code: response.status});
}

async function refreshBatch(batch) {
  if (batch.state && batch.state.completed + batch.state.failed === batch.state.total) return;
  try {
    batch.state = await request('/batches/' + encodeURIComponent(batch.id) + '?include_jobs=true');
  } catch (error) {
    if (error.code === 404) batch.expired = true;
    else if (!batch.state) throw error;
  }
}

function renderProgress(active) {
  if (submitting) return;
  const newest = batches[0]?.state;
  progress.hidden = !newest;
  if (newest) {
    progress.max = newest.total;
    progress.value = newest.completed + newest.failed;
  }
  if (submissionError) status.textContent = submissionError;
  else if (!newest) status.textContent = 'Choose a batch size.';
  else if (active) status.textContent = `EC2 completed ${newest.completed} of ${newest.total} jobs. ${newest.queued} queued, ${newest.running} running.`;
  else if (newest.failed) status.textContent = `EC2 completed ${newest.completed} jobs. ${newest.failed} failed.`;
  else status.textContent = `EC2 completed all ${newest.total} jobs.`;
}

async function refresh() {
  if (monitoring) return;
  monitoring = true;
  try {
    const health = await request('/health');
    await Promise.all(batches.map(refreshBatch));
    batches = batches.filter(batch => !batch.expired && Date.now() - batch.created < oneDay);
    saveBatches();

    const totals = Object.fromEntries(counts.map(key => [key, 0]));
    const jobs = [];
    for (const batch of batches) {
      if (!batch.state) continue;
      for (const key of counts) totals[key] += batch.state[key];
      jobs.push(...batch.state.jobs.map(job => ({...job, source: 'EC2', created: batch.created})));
    }
    updateCloud(health, totals, jobs);
    const active = totals.running + totals.queued > 0;
    connection.textContent = health.workers_ready ? 'EC2 connected' : 'EC2 connected · no ready workers';
    connection.dataset.online = String(health.workers_ready > 0);
    setButtons(!submitting && !active && health.workers_ready > 0);
    renderProgress(active);
    if (!health.workers_ready && !active && !submitting) status.textContent = 'Waiting for a ready EC2 worker.';
  } catch {
    connection.textContent = 'EC2 unavailable';
    connection.dataset.online = 'false';
    if (!submitting) status.textContent = 'Waiting for the EC2 sample service to reconnect.';
    setButtons(false);
  } finally {
    monitoring = false;
  }
}

async function submit(event) {
  const count = Number(event.currentTarget.dataset.count);
  submitting = true;
  submissionError = '';
  setButtons(false);
  status.textContent = `Submitting ${count} sample jobs to EC2…`;
  try {
    const batch = await request('/batches', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        count,
        preset: document.querySelector('#preset').value,
        effect: document.querySelector('#effect').value,
        strength: Number(document.querySelector('#strength').value),
      }),
    });
    batches.unshift({id: batch.batch_id, created: Date.now()});
    batches = batches.slice(0, 4);
    saveBatches();
  } catch (error) {
    submissionError = error.code ? error.message : 'Could not reach the EC2 sample service.';
  } finally {
    submitting = false;
    refresh();
  }
}

for (const button of buttons) button.addEventListener('click', submit);
refresh();
setInterval(refresh, 2000);
