let careWaveMarkup = '';

// Draw once. State changes animate the painted layers without polling the microphone.
function panelWave() {
  if (careWaveMarkup) return careWaveMarkup;
  function ribbon(offset, amplitude, frequency) {
    const points = [];
    for (let x = 0; x <= 360; x += 3) {
      const t = x / 360;
      const envelope = Math.pow(Math.sin(Math.PI * t), 1.45);
      const shape = Math.sin(t * frequency + offset) + .33 * Math.sin(t * 20 - offset);
      const y = 75 + envelope * amplitude * shape;
      points.push((x === 0 ? 'M' : 'L') + x + ' ' + y.toFixed(2));
    }
    return points.join(' ');
  }
  const layers = [
    {phase: -.95, height: 25, frequency: 10.5},
    {phase: -.25, height: 36, frequency: 10.7},
    {phase: .48, height: 29, frequency: 10.9},
    {phase: .99, height: 21, frequency: 11.25}
  ];
  const lines = layers.map((line, i) =>
    '<path class="panel-wave-line panel-wave-line-' + i + '" d="' +
    ribbon(line.phase, line.height, line.frequency) + '"/>'
  ).join('');
  careWaveMarkup = '<svg class="panel-wave" viewBox="0 0 360 150" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">' +
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + lines + '</g></svg>';
  return careWaveMarkup;
}
