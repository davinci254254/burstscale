import { ec2DemoUrl } from './cloud-config.js';

const buttons = document.querySelectorAll('#cloud-batches button[data-count]');
const status = document.querySelector('#cloud-status');
const progress = document.querySelector('#cloud-progress');

function allowSubmissions(allowed) {
  for (const button of buttons) button.disabled = !allowed;
}

async function request(path, options) {
  const response = await fetch(ec2DemoUrl + path, {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (response.headers.get('content-type')?.includes('application/json')) {
    const body = await response.json();
    if (response.ok) return body;
    if (typeof body.detail === 'string') throw new Error(body.detail);
  }
  throw new Error('The EC2 sample service is unavailable. Try again in a moment.');
}

async function monitor(batch) {
  progress.max = batch.total;
  progress.value = 0;
  progress.hidden = false;
  let deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline) {
    const state = await request('/batches/' + encodeURIComponent(batch.batch_id));
    const settled = state.completed + state.failed;
    progress.value = settled;
    if (settled === state.total) {
      status.textContent = state.failed
        ? `EC2 finished ${state.completed} of ${state.total} jobs. ${state.failed} failed.`
        : `EC2 completed all ${state.total} jobs.`;
      return;
    }
    status.textContent = `EC2 completed ${state.completed} of ${state.total}. ${state.queued} queued, ${state.running} running.`;
    await new Promise(resolve => setTimeout(resolve, 1800));
  }
  status.textContent = 'The EC2 worker is still processing this batch.';
}

async function submit(event) {
  const count = Number(event.currentTarget.dataset.count);
  allowSubmissions(false);
  progress.hidden = true;
  status.textContent = `Submitting ${count} sample jobs to EC2…`;
  try {
    const settings = {
      count,
      preset: document.querySelector('#preset').value,
      effect: document.querySelector('#effect').value,
      strength: Number(document.querySelector('#strength').value),
    };
    const batch = await request('/batches', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(settings),
    });
    status.textContent = `Queued ${batch.total} jobs on EC2.`;
    await monitor(batch);
  } catch (error) {
    status.textContent = error.message === 'Failed to fetch'
      ? 'Could not reach the EC2 sample service. Try again in a moment.'
      : error.message;
  } finally {
    allowSubmissions(true);
  }
}

for (const button of buttons) button.addEventListener('click', submit);
request('/health').then(() => {
  status.textContent = 'EC2 sample worker ready.';
  allowSubmissions(true);
}).catch(() => {
  status.textContent = 'The EC2 sample service is currently unavailable.';
});
