/* One reusable vector scene. Projection and sampling happen only once. */
let boloraOrbSvg = '';

function orbMarkup() {
  if (boloraOrbSvg) return boloraOrbSvg;
  const radians = Math.PI / 180;
  const tilt = 18 * radians;
  const radius = 85;
  function project(lat, lon) {
    const phi = lat * radians;
    const theta = lon * radians;
    const x = Math.cos(phi) * Math.sin(theta);
    const y = Math.sin(phi);
    const z = Math.cos(phi) * Math.cos(theta);
    return [
      160 + radius * x,
      148 - radius * (y * Math.cos(tilt) - z * Math.sin(tilt)),
      y * Math.sin(tilt) + z * Math.cos(tilt)
    ];
  }
  const bounds = (count, start, end) => Array.from({length: count}, (_, i) => start + (end - start) * i / (count - 1));
  const mesh = [];
  function addCurve(points) {
    let stroke = '';
    let visible = false;
    for (const [x, y, z] of points) {
      if (z >= 0) stroke += (visible ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      visible = z >= 0;
    }
    if (stroke) mesh.push('<path d="' + stroke + '"/>');
  }
  for (const lat of bounds(13, -75, 75)) addCurve(bounds(73, -180, 180).map(lon => project(lat, lon)));
  for (const lon of bounds(26, -180, 166)) addCurve(bounds(37, -90, 90).map(lat => project(lat, lon)));
  const points = [];
  for (let row = 0; row < 19; row++) {
    const lat = -81 + row * 9;
    const columns = Math.max(7, Math.round(45 * Math.cos(lat * radians)));
    for (let i = 0; i < columns; i++) {
      const [x, y, z] = project(lat, (i + row % 2 / 2) * 360 / columns);
      if (z < -.15) continue;
      const spark = (row * 7 + i * 3) % 13 === 0;
      points.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (spark ? 1.25 : .65) + '" opacity="' + (.27 + .65 * Math.max(0, z)).toFixed(2) + '"/>');
    }
  }
  boloraOrbSvg = `<div class="orb" aria-hidden="true"><svg viewBox="0 0 320 290" focusable="false">
    <defs>
      <radialGradient id="bolora-halo"><stop stop-color="#ff7c12" stop-opacity=".24"/><stop offset=".64" stop-color="#cc550e" stop-opacity=".14"/><stop offset="1" stop-color="#ff8810" stop-opacity="0"/></radialGradient>
      <radialGradient id="bolora-shell" cx=".38" cy=".33" r=".7"><stop stop-color="#63321b"/><stop offset=".45" stop-color="#261b17"/><stop offset=".85" stop-color="#442514"/><stop offset=".97" stop-color="#a95d25"/><stop offset="1" stop-color="#ffd18a"/></radialGradient>
      <linearGradient id="bolora-track"><stop stop-color="#ff8526" stop-opacity=".12"/><stop offset=".32" stop-color="#ff9d43"/><stop offset=".53" stop-color="#fff4c8"/><stop offset=".79" stop-color="#da681a"/><stop offset="1" stop-color="#ff9c4d" stop-opacity=".12"/></linearGradient>
    </defs>
    <ellipse class="orb-halo" cx="160" cy="150" rx="151" ry="133" fill="url(#bolora-halo)"/>
    <g class="orb-rotation" fill="none" stroke="currentColor">
      <circle cx="160" cy="148" r="108" stroke-dasharray="140 27 13 14 57 428" stroke-width="1.3" opacity=".67"/>
      <circle cx="160" cy="148" r="112" stroke-dasharray="1 8" stroke-width="2" opacity=".45"/>
      <circle cx="160" cy="148" r="117" stroke-dasharray="40 695" stroke-width="2"/>
    </g>
    <ellipse cx="160" cy="148" rx="141" ry="42" transform="rotate(-19 160 148)" fill="none" stroke="url(#bolora-track)" opacity=".48"/>
    <g transform="rotate(-16 160 148)">
      <circle cx="160" cy="148" r="85" fill="url(#bolora-shell)"/>
      <g fill="none" stroke="currentColor" stroke-width=".55" opacity=".58">${mesh.join('')}</g>
      <g fill="#ffcb7e">${points.join('')}</g>
      <circle cx="160" cy="148" r="85.4" stroke="#ffb06c" stroke-width=".85" fill="none"/>
    </g>
    <path transform="rotate(-19 160 148)" d="M19 148a141 42 0 0 0 282 0" stroke="url(#bolora-track)" stroke-width="2" fill="none"/>
    <g class="orb-tracer" fill="none" stroke="#ffd998">
      <circle cx="160" cy="148" r="96" stroke-width="1.7" stroke-dasharray="14 590"/>
      <circle cx="160" cy="148" r="99" stroke-width=".75" stroke-dasharray="57 565"/>
    </g>
  </svg></div>`;
  return boloraOrbSvg;
}
