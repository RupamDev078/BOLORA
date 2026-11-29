let careWaveMarkup = '';

// Draw once. State changes animate the painted layers without polling the microphone.
function panelWave() {
  if (careWaveMarkup) return careWaveMarkup;
  // Taper the strands toward shared ends, like a ribbon seen edge-on.
  function strand(phase, height) {
    const points = [];
    for (let x = 0; x <= 480; x += 4) {
      const t = x / 480;
      const envelope = Math.sin(Math.PI * t) ** 1.25;
      const carrier = Math.sin(2 * Math.PI * 1.4 * t + phase);
      const overtone = .26 * Math.sin(2 * Math.PI * 2.6 * t - phase);
      const y = 72 + height * envelope * (carrier + overtone);
      points.push(x + ' ' + y.toFixed(2));
    }
    return points;
  }
  const strands = [
    strand(-1.04, 28), strand(-.65, 33), strand(-.28, 38),
    strand(.12, 42), strand(.54, 39), strand(.95, 34), strand(1.32, 26)
  ];
  const path = points => 'M' + points.join(' L');
  const lines = strands.map((points, i) =>
    '<path class="panel-wave-line panel-wave-line-' + i + '" d="' + path(points) + '"/>'
  ).join('');
  const veil = path(strands[1]) + ' L' + [...strands[5]].reverse().join(' L') + ' Z';
  careWaveMarkup = '<svg class="panel-wave" viewBox="-8 0 496 144" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
    '<path class="panel-wave-veil" d="' + veil + '" fill="currentColor" stroke="none"/>' +
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + lines + '</g></svg>';
  return careWaveMarkup;
}
