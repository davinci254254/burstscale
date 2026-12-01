function drawLandscape(context) {
  const {canvas} = context;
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
}

function drawCity(context) {
  const {width, height} = context.canvas;
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#14143d');
  sky.addColorStop(.6, '#914e78');
  sky.addColorStop(1, '#f6a174');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.beginPath();
  context.arc(900, 540, 207, 0, Math.PI * 2);
  context.fillStyle = '#ffe6bc';
  context.fill();

  const skyline = [610, 870, 720, 1120, 790, 970, 670, 1010, 900];
  skyline.forEach((buildingHeight, i) => {
    const x = i * 165;
    const y = height - buildingHeight;
    context.fillStyle = i % 2 ? '#202140' : '#292947';
    context.fillRect(x, y, 157, buildingHeight);
    for (let row = 0; row < (buildingHeight - 40) / 85; row += 1) {
      for (let column = 0; column < 3; column += 1) {
        context.fillStyle = (row * 3 + column + i) % 5 < 3 ? '#f8bf79' : '#3a3c57';
        context.fillRect(x + 20 + column * 43, y + 33 + row * 85, 19, 33);
      }
    }
  });
}

function drawBotanical(context) {
  const {width, height} = context.canvas;
  context.fillStyle = '#f6eed9';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#b6a481';
  context.lineWidth = 5;
  context.strokeRect(88, 88, width - 176, height - 176);
  context.translate(width / 2, 1340);

  context.strokeStyle = '#395848';
  context.lineWidth = 13;
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(-122, -560, 10, -1040);
  context.stroke();

  const greens = ['#377059', '#77a17a', '#315647', '#a9b77e'];
  for (let i = 0; i < 8; i += 1) {
    context.save();
    context.translate(-35, -140 - i * 110);
    context.rotate(i % 2 ? .85 : -.97);
    const length = 400 - i * 29;
    context.beginPath();
    context.moveTo(0, 0);
    context.bezierCurveTo(-130, -length * .38, -82, -length * .82, 0, -length);
    context.bezierCurveTo(105, -length * .76, 82, -length * .33, 0, 0);
    context.fillStyle = greens[i % greens.length];
    context.fill();
    context.restore();
  }
}

function drawBadge(context) {
  context.translate(192, 192);
  context.beginPath();
  for (let point = 0; point < 24; point += 1) {
    const angle = point * Math.PI / 12 - Math.PI / 2;
    const radius = point % 2 ? 122 : 161;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (point === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fillStyle = '#73deb9';
  context.fill();
  context.strokeStyle = '#19364a';
  context.lineJoin = 'round';
  context.lineWidth = 9;
  context.stroke();

  context.lineWidth = 18;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(-53, 54);
  context.lineTo(49, -48);
  context.lineTo(-11, -48);
  context.moveTo(49, -48);
  context.lineTo(49, 15);
  context.stroke();
}

const samples = {
  landscape: {width: 2240, height: 1260, type: 'image/jpeg', draw: drawLandscape},
  city: {width: 1440, height: 2160, type: 'image/jpeg', draw: drawCity},
  botanical: {width: 1600, height: 1600, type: 'image/jpeg', draw: drawBotanical},
  badge: {width: 384, height: 384, type: 'image/png', draw: drawBadge},
};

export function sampleImage(name) {
  const {width, height, type, draw} = samples[name];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      canvas.width = canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new Error('Could not generate the sample.'));
    }, type, .9);
  });
}
