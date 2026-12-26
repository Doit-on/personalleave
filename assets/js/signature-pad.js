/**
 * ============================================================================
 * TWP & Pedoed Leave System — Precision Touch / Mouse / Stylus Signature Pad
 * Dynamic ResizeObserver + Exact Inner-Box Mapping (100% coverage) +
 * Quadratic Bezier Smoothing + Undo + Fullscreen Pad + Auto-Trim PNG (<= 50 KB)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var INK_COLOR = '#1B1D3B';

  function mapStrokeFit(st, dstW, dstH) {
    if (st.baseW && st.baseH && (Math.abs(st.baseW - dstW) > 1 || Math.abs(st.baseH - dstH) > 1)) {
      var fit = Math.min(dstW / st.baseW, dstH / st.baseH);
      return { scale: fit, ox: (dstW - st.baseW * fit) / 2, oy: (dstH - st.baseH * fit) / 2 };
    }
    return { scale: 1, ox: 0, oy: 0 };
  }

  function drawStrokeList(ctx, strokes, dstW, dstH, transform) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK_COLOR;
    ctx.fillStyle = INK_COLOR;

    for (var s = 0; s < strokes.length; s++) {
      var st = strokes[s];
      var pts = st.points || [];
      if (!pts.length) continue;

      var tf = transform
        ? { scale: transform.scale, ox: transform.offsetX, oy: transform.offsetY }
        : mapStrokeFit(st, dstW, dstH);

      var mapPt = function (p) {
        return { x: p.x * tf.scale + tf.ox, y: p.y * tf.scale + tf.oy, w: Math.max(1.2, (p.w || 2.2) * tf.scale) };
      };

      var p0 = mapPt(pts[0]);
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, Math.max(1.3, p0.w * 0.55), 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      var prev = p0;
      var prevMid = p0;
      for (var i = 1; i < pts.length; i++) {
        var curr = mapPt(pts[i]);
        var mid = { x: (prev.x + curr.x) / 2, y: (prev.y + curr.y) / 2 };
        ctx.beginPath();
        ctx.lineWidth = (prev.w + curr.w) / 2;
        ctx.moveTo(prevMid.x, prevMid.y);
        ctx.quadraticCurveTo(prev.x, prev.y, mid.x, mid.y);
        ctx.stroke();
        prev = curr;
        prevMid = mid;
      }
      ctx.beginPath();
      ctx.lineWidth = prev.w;
      ctx.moveTo(prevMid.x, prevMid.y);
      ctx.lineTo(prev.x, prev.y);
      ctx.stroke();
    }
  }

  function cloneStrokes(list) {
    return (list || []).map(function (st) {
      return {
        baseW: st.baseW,
        baseH: st.baseH,
        points: (st.points || []).map(function (p) { return { x: p.x, y: p.y, w: p.w }; })
      };
    });
  }

  function attachPadChrome(canvasEl) {
    canvasEl.dataset.sigEnhanced = '1';
    var wrap = document.createElement('div');
    wrap.className = 'sig-pad-wrap';
    canvasEl.parentNode.insertBefore(wrap, canvasEl);

    var stage = document.createElement('div');
    stage.className = 'sig-stage';
    stage.appendChild(canvasEl);

    var guideEl = document.createElement('div');
    guideEl.className = 'sig-guide-overlay';
    guideEl.innerHTML =
      '<div class="sig-guide-hint">เซ็นชื่อบนเส้นประนี้ (ใช้นิ้ว เมาส์ หรือปากกา)</div>' +
      '<div class="sig-guide-line"></div>';
    stage.appendChild(guideEl);
    wrap.appendChild(stage);

    var bar = document.createElement('div');
    bar.className = 'sig-tools-bar';
    bar.innerHTML =
      '<span class="sig-status-text text-[11px] text-[var(--muted)]">พร้อมเซ็นชื่อเต็มกรอบ</span>' +
      '<div class="flex items-center gap-1.5">' +
        '<button type="button" class="sig-mini-btn" data-sig-undo disabled aria-label="ย้อนกลับ 1 เส้น">↩️ ย้อนกลับ</button>' +
        '<button type="button" class="sig-mini-btn sig-mini-expand" data-sig-expand aria-label="ขยายกรอบเซ็นเต็มจอ">⛶ ขยายเซ็นเต็มจอ</button>' +
      '</div>';
    wrap.appendChild(bar);

    return {
      guideEl: guideEl,
      statusEl: bar.querySelector('.sig-status-text'),
      undoBtn: bar.querySelector('[data-sig-undo]'),
      expandBtn: bar.querySelector('[data-sig-expand]')
    };
  }

  function create(canvasEl, options) {
    if (!canvasEl) return null;
    var opts = options || {};
    var strokes = [];
    var activeStroke = null;
    var drawing = false;
    var lastRaw = null;
    var lastWidth = 2.3;
    var cssW = 360;
    var cssH = 200;
    var ratio = Math.max(window.devicePixelRatio || 1, 1);
    var ctx = canvasEl.getContext('2d');
    var chrome = (!opts.minimal && !canvasEl.dataset.sigEnhanced) ? attachPadChrome(canvasEl) : {};

    function updateUiState() {
      var hasAny = strokes.length > 0;
      if (chrome.guideEl) chrome.guideEl.classList.toggle('sig-guide-has-ink', hasAny);
      if (chrome.undoBtn) chrome.undoBtn.disabled = !hasAny;
      if (chrome.statusEl) {
        chrome.statusEl.textContent = hasAny ? ('✓ บันทึกเส้นแล้ว ' + strokes.length + ' เส้น') : 'พร้อมเซ็นชื่อเต็มกรอบ';
      }
      if (typeof opts.onChange === 'function') opts.onChange(hasAny);
    }

    function redraw() {
      ctx.save();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      drawStrokeList(ctx, strokes, cssW, cssH, null);
      ctx.restore();
    }

    function syncCanvasSize() {
      var rect = canvasEl.getBoundingClientRect();
      var bL = canvasEl.clientLeft || 0;
      var bT = canvasEl.clientTop || 0;
      var measuredW = Math.round(canvasEl.clientWidth || (rect.width - bL * 2));
      var measuredH = Math.round(canvasEl.clientHeight || (rect.height - bT * 2));
      if (measuredW < 20 || measuredH < 20) return;

      var newRatio = Math.max(window.devicePixelRatio || 1, 1);
      if (measuredW === cssW && measuredH === cssH && newRatio === ratio && canvasEl.width > 0) return;
      cssW = measuredW;
      cssH = measuredH;
      ratio = newRatio;
      canvasEl.width = Math.round(cssW * ratio);
      canvasEl.height = Math.round(cssH * ratio);
      redraw();
    }

    function getPos(ev) {
      var r = canvasEl.getBoundingClientRect();
      var bL = canvasEl.clientLeft || 0;
      var bT = canvasEl.clientTop || 0;
      var contentW = Math.max(1, r.width - bL * 2);
      var contentH = Math.max(1, r.height - bT * 2);
      return {
        x: Math.max(0, Math.min(cssW, ((ev.clientX - r.left - bL) / contentW) * cssW)),
        y: Math.max(0, Math.min(cssH, ((ev.clientY - r.top - bT) / contentH) * cssH)),
        t: Date.now(),
        pressure: typeof ev.pressure === 'number' ? ev.pressure : 0.5,
        pointerType: ev.pointerType || 'mouse'
      };
    }

    function computeStrokeWidth(p, prev) {
      if (p.pointerType === 'pen' && p.pressure > 0 && p.pressure <= 1) {
        return Math.max(1.3, Math.min(3.8, 1.2 + p.pressure * 2.5));
      }
      if (!prev) return 2.3;
      var dist = Math.sqrt(Math.pow(p.x - prev.x, 2) + Math.pow(p.y - prev.y, 2));
      var velocity = dist / Math.max(1, p.t - prev.t);
      var target = Math.max(1.5, Math.min(3.1, 3.0 - velocity * 0.85));
      return lastWidth * 0.7 + target * 0.3;
    }

    function drawLiveSegment(pts) {
      var n = pts.length;
      ctx.save();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK_COLOR;
      ctx.fillStyle = INK_COLOR;
      if (n === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, Math.max(1.3, pts[0].w * 0.55), 0, Math.PI * 2);
        ctx.fill();
      } else {
        var pPrev = pts[n - 2];
        var pCurr = pts[n - 1];
        var pPrev2 = n >= 3 ? pts[n - 3] : pPrev;
        var mid1 = { x: (pPrev2.x + pPrev.x) / 2, y: (pPrev2.y + pPrev.y) / 2 };
        var mid2 = { x: (pPrev.x + pCurr.x) / 2, y: (pPrev.y + pCurr.y) / 2 };
        ctx.beginPath();
        ctx.lineWidth = (pPrev.w + pCurr.w) / 2;
        ctx.moveTo(mid1.x, mid1.y);
        ctx.quadraticCurveTo(pPrev.x, pPrev.y, mid2.x, mid2.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function onPointerDown(ev) {
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
      ev.preventDefault();
      syncCanvasSize();
      drawing = true;
      var p = getPos(ev);
      lastWidth = computeStrokeWidth(p, null);
      activeStroke = { baseW: cssW, baseH: cssH, points: [{ x: p.x, y: p.y, w: lastWidth }] };
      strokes.push(activeStroke);
      lastRaw = p;
      drawLiveSegment(activeStroke.points);
      updateUiState();
      if (canvasEl.setPointerCapture) {
        try { canvasEl.setPointerCapture(ev.pointerId); } catch (e) { /* pointer capture optional */ }
      }
    }

    function addMoveSample(sampleEv) {
      var p = getPos(sampleEv);
      if (lastRaw && (Math.pow(p.x - lastRaw.x, 2) + Math.pow(p.y - lastRaw.y, 2) < 1.2)) return;
      lastWidth = computeStrokeWidth(p, lastRaw);
      activeStroke.points.push({ x: p.x, y: p.y, w: lastWidth });
      drawLiveSegment(activeStroke.points);
      lastRaw = p;
    }

    function onPointerMove(ev) {
      if (!drawing || !activeStroke) return;
      ev.preventDefault();
      var samples = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : null;
      if (samples && samples.length > 0) {
        for (var i = 0; i < samples.length; i++) addMoveSample(samples[i]);
      } else {
        addMoveSample(ev);
      }
    }

    function onPointerUp(ev) {
      if (!drawing) return;
      drawing = false;
      if (activeStroke && activeStroke.points.length >= 2) {
        var pts = activeStroke.points;
        var pLast = pts[pts.length - 1];
        var pPrev = pts[pts.length - 2];
        ctx.save();
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.lineCap = 'round';
        ctx.strokeStyle = INK_COLOR;
        ctx.lineWidth = pLast.w;
        ctx.beginPath();
        ctx.moveTo((pPrev.x + pLast.x) / 2, (pPrev.y + pLast.y) / 2);
        ctx.lineTo(pLast.x, pLast.y);
        ctx.stroke();
        ctx.restore();
      }
      activeStroke = null;
      lastRaw = null;
      if (ev && canvasEl.releasePointerCapture) {
        try { canvasEl.releasePointerCapture(ev.pointerId); } catch (e) { /* release fallback */ }
      }
    }

    function preventTouchScroll(ev) { ev.preventDefault(); }

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerUp);
    canvasEl.addEventListener('touchstart', preventTouchScroll, { passive: false });
    canvasEl.addEventListener('touchmove', preventTouchScroll, { passive: false });

    var resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncCanvasSize);
      resizeObserver.observe(canvasEl);
    }
    window.addEventListener('resize', syncCanvasSize);
    syncCanvasSize();
    requestAnimationFrame(syncCanvasSize);
    setTimeout(syncCanvasSize, 160);

    function apiToPngDataUrl() {
      if (!strokes.length) return '';
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      var normalized = strokes.map(function (st) {
        var tf = mapStrokeFit(st, cssW, cssH);
        var pts = (st.points || []).map(function (p) {
          var nx = p.x * tf.scale + tf.ox;
          var ny = p.y * tf.scale + tf.oy;
          var nw = Math.max(1.2, (p.w || 2.2) * tf.scale);
          if (nx - nw < minX) minX = nx - nw;
          if (ny - nw < minY) minY = ny - nw;
          if (nx + nw > maxX) maxX = nx + nw;
          if (ny + nw > maxY) maxY = ny + nw;
          return { x: nx, y: ny, w: nw };
        });
        return { baseW: cssW, baseH: cssH, points: pts };
      });
      if (!isFinite(minX) || !isFinite(maxX)) return '';

      var contentW = Math.max(24, maxX - minX);
      var contentH = Math.max(24, maxY - minY);
      var outW = 480, outH = 180;
      var scale = Math.min((outW - 36) / contentW, (outH - 28) / contentH, 2.2);
      var offsetX = (outW - contentW * scale) / 2 - minX * scale;
      var offsetY = (outH - contentH * scale) / 2 - minY * scale;

      var exportCanvas = document.createElement('canvas');
      exportCanvas.width = outW;
      exportCanvas.height = outH;
      drawStrokeList(exportCanvas.getContext('2d'), normalized, outW, outH, { scale: scale, offsetX: offsetX, offsetY: offsetY });
      return exportCanvas.toDataURL('image/png');
    }

    var controller = {
      isEmpty: function () { return strokes.length === 0; },
      clear: function () { strokes = []; activeStroke = null; drawing = false; redraw(); updateUiState(); },
      undo: function () { if (!strokes.length) return; strokes.pop(); redraw(); updateUiState(); },
      getStrokes: function () { return cloneStrokes(strokes); },
      setStrokes: function (next) { strokes = cloneStrokes(next); syncCanvasSize(); redraw(); updateUiState(); },
      resize: syncCanvasSize,
      toPngDataUrl: apiToPngDataUrl,
      destroy: function () { if (resizeObserver) resizeObserver.disconnect(); window.removeEventListener('resize', syncCanvasSize); }
    };

    if (chrome.undoBtn) chrome.undoBtn.addEventListener('click', controller.undo);
    if (chrome.expandBtn) chrome.expandBtn.addEventListener('click', function () { openFullscreenPad(controller); });
    updateUiState();
    return controller;
  }

  function openFullscreenPad(sourcePad) {
    var existing = document.getElementById('sigFullscreenOverlay');
    if (existing) existing.parentNode.removeChild(existing);

    var overlay = document.createElement('div');
    overlay.id = 'sigFullscreenOverlay';
    overlay.className = 'sig-fullscreen-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML =
      '<div class="sig-fullscreen-card">' +
        '<div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--outline-soft)]">' +
          '<div><h3 class="text-base sm:text-lg font-bold m-0">โหมดเซ็นชื่อเต็มหน้าจอ</h3>' +
          '<p class="text-xs text-[var(--muted)] m-0">เซ็นด้วยนิ้ว ปากกา หรือเมาส์ได้อย่างอิสระ ระบบจะตัดขอบว่างและจัดกึ่งกลางให้อัตโนมัติ</p></div>' +
          '<button type="button" id="sigFsCloseBtn" class="twp-btn-secondary !px-3 !min-w-[44px]" aria-label="ปิดโหมดเซ็นเต็มจอ"><span class="material-symbols-outlined text-lg">close</span></button>' +
        '</div>' +
        '<div class="sig-stage my-3">' +
          '<canvas id="sigFullscreenCanvas" class="sig-canvas sig-canvas-fullscreen"></canvas>' +
          '<div id="sigFsGuide" class="sig-guide-overlay"><div class="sig-guide-hint">เซ็นชื่อบนเส้นประนี้ได้เลย</div><div class="sig-guide-line"></div></div>' +
        '</div>' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex items-center gap-2">' +
            '<button type="button" id="sigFsUndoBtn" class="twp-btn-secondary !text-xs">↩️ ย้อนกลับ</button>' +
            '<button type="button" id="sigFsClearBtn" class="twp-btn-secondary !text-xs">ล้างทั้งหมด</button>' +
          '</div>' +
          '<div class="flex items-center gap-2">' +
            '<button type="button" id="sigFsCancelBtn" class="twp-btn-secondary !text-xs">ยกเลิก</button>' +
            '<button type="button" id="sigFsApplyBtn" class="twp-btn-primary !text-sm">ใช้ลายเซ็นนี้</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    var fsGuide = document.getElementById('sigFsGuide');
    var fsUndo = document.getElementById('sigFsUndoBtn');
    var fsPad = create(document.getElementById('sigFullscreenCanvas'), {
      minimal: true,
      onChange: function (hasInk) {
        if (fsGuide) fsGuide.classList.toggle('sig-guide-has-ink', hasInk);
        if (fsUndo) fsUndo.disabled = !hasInk;
      }
    });
    if (sourcePad && !sourcePad.isEmpty()) fsPad.setStrokes(sourcePad.getStrokes());

    function closeFs() {
      fsPad.destroy();
      document.removeEventListener('keydown', onEsc, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }
    function onEsc(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); closeFs(); } }
    document.addEventListener('keydown', onEsc, true);

    fsUndo.addEventListener('click', fsPad.undo);
    document.getElementById('sigFsClearBtn').addEventListener('click', fsPad.clear);
    document.getElementById('sigFsCloseBtn').addEventListener('click', closeFs);
    document.getElementById('sigFsCancelBtn').addEventListener('click', closeFs);
    document.getElementById('sigFsApplyBtn').addEventListener('click', function () {
      if (sourcePad) sourcePad.setStrokes(fsPad.getStrokes());
      closeFs();
    });
  }

  TWP.SignaturePad = { create: create, openFullscreenPad: openFullscreenPad };
  global.TWP = TWP;
})(window);
