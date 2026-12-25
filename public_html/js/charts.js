/* What the charts have in common: colours, axes, the month axis, the pointer guide and the tooltip.
   Charts are drawn with d3 into an <svg>; each chart clears it and draws again when the width changes. */

const Charts = (() => {
  // Series colours from the theme (css/theme.css).
  const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'];
  const MUTED = 'var(--cds-chart-muted)';

  // Width of a label at the chart text size, measured in the SVG itself.
  function textWidth(svg, text) {
    const probe = svg.append('text').style('font-size', 'var(--cds-font-size-caption)').text(text);
    const width = probe.node().getComputedTextLength();
    probe.remove();
    return width;
  }

  // An empty <svg> of the given size, ready to draw.
  function resetSvg(svg, width, height, label) {
    svg.selectAll('*').remove();
    return svg.attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`).attr('aria-label', label);
  }

  // ---- Month axis ----

  // Where the 1st of each month falls on an axis of sessions: between two sessions, in proportion
  // to the days between them. sessionDays: [{ position, day }] in order (day: Format.dayNumber).
  function firstOfMonthPositions(sessionDays) {
    const months = [];
    if (!sessionDays.length) return months;
    const start = new Date(sessionDays[0].day * 864e5), end = new Date(sessionDays[sessionDays.length - 1].day * 864e5);
    for (let m = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); m <= end; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
      const day = m.getTime() / 864e5;
      const before = sessionDays.filter((s) => s.day <= day).pop();
      const after = sessionDays.find((s) => s.day > day);
      let position = null;
      if (before && before.day === day) position = sessionDays.find((s) => s.day === day).position;
      else if (before && after) position = before.position + (day - before.day) / (after.day - before.day) * (after.position - before.position);
      else if (!before && after) position = after.position - 1 + Math.max(0, 1 - (after.day - day));
      if (position != null) months.push({ position, text: Format.firstOfMonth(m.getUTCMonth()) });
    }
    return months;
  }

  // The 1st of each month under the session numbers, with a dotted line across the chart.
  // dates: the date of session 1, 2, 3…; months starting before the axis are moved to its start.
  function drawMonthAxis(svg, x, { top, bottom, dates, axisStart }) {
    const sessionDays = dates.map((date, i) => ({ position: i + 1, day: Format.dayNumber(date) })).filter((s) => s.day != null);
    const months = firstOfMonthPositions(sessionDays).map((m) => ({ ...m, position: Math.max(axisStart, m.position) }));
    let lastLabel = -Infinity;
    for (const m of months) { m.labelled = x(m.position) - lastLabel >= 56; if (m.labelled) lastLabel = x(m.position); } // no overlapping labels
    const axis = svg.append('g').attr('class', 'tn-axis tn-axis-dates').attr('transform', `translate(0,${bottom + 28})`);
    axis.selectAll('line').data(months).join('line')
      .attr('x1', (m) => x(m.position)).attr('x2', (m) => x(m.position)).attr('y1', 0).attr('y2', 5);
    axis.selectAll('text').data(months.filter((m) => m.labelled)).join('text')
      .attr('x', (m) => x(m.position)).attr('y', 18).attr('text-anchor', 'middle').text((m) => m.text);
    svg.append('g').attr('class', 'tn-months').selectAll('line').data(months).join('line')
      .attr('x1', (m) => x(m.position)).attr('x2', (m) => x(m.position)).attr('y1', top).attr('y2', bottom)
      .style('stroke', 'var(--cds-chart-grid)').style('stroke-dasharray', '2 3');
  }

  // ---- Line chart frame ----

  // Draws what every line chart of the site has: horizontal grid, values on the left, session numbers
  // at the bottom with the "Session" title, and the month axis under them.
  // Options:
  //   width, height, top, bottom   size of the chart and vertical extent of the plot
  //   y, yTicks, yFormat           vertical scale, its tick values and how to write them
  //   xDomain, xInset              sessions shown, and an optional gap before the first one
  //   xTickCount(frame)            how many session numbers fit
  //   xTickFormat(value)           how to write a session number
  //   dates, monthAxisStart        session dates for the month axis, and where that axis starts
  // Returns { x, left, right, width, top, bottom } for the rest of the drawing.
  function drawFrame(svg, o) {
    const left = (d3.max(o.yTicks, (t) => textWidth(svg, o.yFormat(t))) || 30) + 12;
    const right = (textWidth(svg, 'Session') || 44) + 22;
    const x = d3.scaleLinear(o.xDomain, [left + (o.xInset || 0), o.width - right]);
    const frame = { x, left, right, width: o.width, top: o.top, bottom: o.bottom };

    svg.append('g').attr('class', 'tn-grid').selectAll('line').data(o.yTicks).join('line')
      .attr('x1', left).attr('x2', o.width - right).attr('y1', (t) => o.y(t)).attr('y2', (t) => o.y(t));
    svg.append('g').attr('class', 'tn-axis tn-axis-y').attr('transform', `translate(${left},0)`)
      .call(d3.axisLeft(o.y).tickValues(o.yTicks).tickFormat(o.yFormat).tickSizeOuter(0));
    svg.append('g').attr('class', 'tn-axis tn-axis-x').attr('transform', `translate(0,${o.bottom})`)
      .call(d3.axisBottom(x).ticks(o.xTickCount(frame)).tickFormat(o.xTickFormat).tickSizeOuter(0));
    svg.append('g').attr('class', 'tn-xtitle').append('text').attr('class', 'tn-axis-title')
      .attr('x', o.width - right + 14).attr('y', o.bottom + 9).attr('dy', '0.71em').text('Session');
    drawMonthAxis(svg, x, { top: o.top, bottom: o.bottom, dates: o.dates, axisStart: o.monthAxisStart });
    return frame;
  }

  // A dashed horizontal reference line (starting points, 50 %).
  function referenceLine(svg, frame, y, className) {
    svg.append('g').attr('class', className).append('line')
      .attr('x1', frame.left).attr('x2', frame.width - frame.right).attr('y1', y).attr('y2', y)
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
  }

  // A transparent area over the plot. Moving the pointer over it shows a vertical guide at the
  // nearest session (nearest(pointerX) → session position) and calls show(position, event).
  function followPointer(svg, frame, { nearest, show, hide }) {
    const guide = svg.append('g').attr('class', 'tn-guide-g').append('line').attr('class', 'tn-guide')
      .attr('y1', frame.top).attr('y2', frame.bottom).style('opacity', 0);
    const onMove = (event) => {
      const position = nearest(d3.pointer(event, svg.node())[0]);
      guide.attr('x1', frame.x(position)).attr('x2', frame.x(position)).style('opacity', 1);
      show(position, event);
    };
    svg.append('g').attr('class', 'tn-capture').append('rect')
      .attr('x', frame.left).attr('y', 0).attr('width', Math.max(0, frame.width - frame.right - frame.left)).attr('height', frame.bottom)
      .style('fill', 'transparent')
      .on('pointerenter', onMove).on('pointermove', onMove)
      .on('pointerleave', () => { guide.style('opacity', 0); hide(); });
  }

  // ---- Tooltip ----

  // A tooltip inside a positioned container. Its lines: a title in bold, then details.
  function tooltip(container) {
    const tip = Ui.el('div', 'tn-tooltip');
    tip.hidden = true;
    container.append(tip);
    const fill = ([title, ...details]) => {
      tip.replaceChildren(Ui.el('strong', null, title), ...details.map((d) => Ui.el('span', null, d)));
      tip.hidden = false;
    };
    return {
      // Beside the pointer, on the left near the right edge, kept within the chart height.
      showBeside(event, lines, chartHeight) {
        fill(lines);
        const [px, py] = d3.pointer(event, container);
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        tip.style.left = `${px + 12 + tw > container.clientWidth ? Math.max(0, px - tw - 12) : px + 12}px`;
        tip.style.top = `${Math.max(0, Math.min(py - th / 2, chartHeight - th))}px`;
      },
      // Above the pointer.
      showAbove(event, lines) {
        fill(lines);
        const [px, py] = d3.pointer(event, container);
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        tip.style.left = `${Math.max(0, Math.min(px + 12, container.clientWidth - tw))}px`;
        tip.style.top = `${Math.max(0, py - th - 8)}px`;
      },
      hide() { tip.hidden = true; }
    };
  }

  // Session number labels: whole numbers only, with "Départ" for 0.
  const sessionTick = (value) => (Number.isInteger(value) ? (value === 0 ? 'Départ' : String(value)) : '');

  return { COLORS, MUTED, resetSvg, drawFrame, referenceLine, followPointer, tooltip, sessionTick };
})();
