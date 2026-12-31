/* 数学 · 认识钟表：支持顺时针逐渐拨动分针观察时针走向，也可直接选小时与整点/半点。 */
window.ClockPractice = (() => {
  function polarPoint(cx, cy, radius, deg){
    const rad = deg * Math.PI / 180;
    return {
      x:Number((cx + radius * Math.sin(rad)).toFixed(2)),
      y:Number((cy - radius * Math.cos(rad)).toFixed(2))
    };
  }

  const model = {
    normalize(minutes){ return ((minutes % 720) + 720) % 720; },
    changeTime(minutes, delta){ return model.normalize(minutes + delta); },
    clockAngles(minutes){
      const value = model.normalize(minutes);
      return {hour:value / 2, minute:(value % 60) * 6};
    },
    formatTime(minutes){
      const value = model.normalize(minutes);
      const hour = Math.floor(value / 60) || 12;
      const rem = value % 60;
      if (rem === 0) return {label:`${hour} 点整`, digital:`${hour}:00`};
      if (rem === 30) return {label:`${hour} 点半`, digital:`${hour}:30`};
      return {
        label:`${hour} 点 ${rem} 分`,
        digital:`${hour}:${String(rem).padStart(2, '0')}`
      };
    },
    guidance(minutes){
      const value = model.normalize(minutes);
      const hour = Math.floor(value / 60) || 12;
      const nextHour = hour % 12 + 1;
      const rem = value % 60;
      if (rem === 0) return `短针指向 ${hour}，长针指向 12`;
      if (rem === 30) return `长针指向 6，短针在 ${hour} 和 ${nextHour} 中间`;
      if (rem % 5 === 0){
        const minMark = rem / 5;
        return rem < 30
          ? `长针顺时针指向 ${minMark}，短针离开 ${hour} 正慢慢走向 ${nextHour}`
          : `长针顺时针指向 ${minMark}，短针快走到 ${nextHour} 了`;
      }
      const prevMark = Math.floor(rem / 5) || 12;
      const nextMark = Math.floor(rem / 5) + 1;
      return rem < 30
        ? `长针顺时针走过 ${prevMark}，短针正从 ${hour} 慢慢移向 ${nextHour}`
        : `长针顺时针快到 ${nextMark}，短针越来越靠近 ${nextHour}`;
    },
    sweepSummary(anchorMinutes, deltaMinutes){
      const delta = Math.round(deltaMinutes || 0);
      if (delta === 0){
        return '↻ 顺时针慢慢拨动蓝色的长针，看橙色短针怎样跟着往前走';
      }
      if (delta < 0){
        return `↺ 往回逆时针拨了 ${Math.abs(delta)} 分钟；向右顺着 1→2→3 走才是顺时针哦`;
      }
      const startHour = Math.floor(model.normalize(anchorMinutes) / 60) || 12;
      const endHour = Math.floor(model.normalize(anchorMinutes + delta) / 60) || 12;
      const nextHour = startHour % 12 + 1;
      const turns = Math.floor(delta / 60);
      const rem = delta % 60;
      if (rem === 0){
        return `🎉 长针顺时针走完 ${turns} 整圈，短针顺时针走了 ${turns} 大格（从 ${startHour} 走到 ${endHour}）！`;
      }
      if (turns > 0){
        return `↻ 长针顺时针走了 ${turns} 圈多 ${rem} 分钟，橙色短针一直顺时针往前走`;
      }
      if (rem === 30){
        return `↻ 长针顺时针走了半圈（30分钟），橙色短针走到了 ${startHour} 和 ${nextHour} 正中间！`;
      }
      return rem < 30
        ? `↻ 长针顺时针走了 ${rem} 分钟，橙色短针正离开 ${startHour} 慢慢走向 ${nextHour}`
        : `↻ 长针顺时针走了 ${rem} 分钟，橙色短针已经过半，快走到 ${nextHour} 啦！`;
    },
    arcPath(cx, cy, radius, startDeg, sweepDeg){
      if (!Number.isFinite(sweepDeg) || Math.abs(sweepDeg) < 0.5) return '';
      if (Math.abs(sweepDeg) >= 359.5){
        const p1 = polarPoint(cx, cy, radius, startDeg);
        const pMid = polarPoint(cx, cy, radius, startDeg + 180);
        return `M ${p1.x} ${p1.y} A ${radius} ${radius} 0 1 1 ${pMid.x} ${pMid.y} A ${radius} ${radius} 0 1 1 ${p1.x} ${p1.y}`;
      }
      const start = polarPoint(cx, cy, radius, startDeg);
      const end = polarPoint(cx, cy, radius, startDeg + sweepDeg);
      const largeArc = Math.abs(sweepDeg) > 180 ? 1 : 0;
      const sweepFlag = sweepDeg >= 0 ? 1 : 0;
      return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} ${sweepFlag} ${end.x} ${end.y}`;
    }
  };

  function ticksMarkup(){
    let result = '';
    for (let i = 0; i < 60; i++){
      const major = i % 5 === 0;
      const inner = major ? 103 : 106;
      const p1 = polarPoint(120, 120, inner, i * 6);
      const p2 = polarPoint(120, 120, 109.5, i * 6);
      result += '<line x1="'+p1.x+'" y1="'+p1.y+'" x2="'+p2.x+'" y2="'+p2.y+'"'
        + ' stroke="'+(major ? '#c89b5a' : '#e6cfa8')+'" stroke-width="'+(major ? '2.2' : '1.2')+'" stroke-linecap="round"/>';
    }
    return result;
  }

  function numbersMarkup(){
    let result = '';
    for (let n = 1; n <= 12; n++){
      const p = polarPoint(120, 120, 88, n * 30);
      result += '<g class="clock-number-option" data-clock-number="'+n+'" role="button" tabindex="0" aria-label="选择 '+n+' 点钟">'
        + '<circle cx="'+p.x+'" cy="'+p.y+'" r="18"/>'
        + '<text x="'+p.x+'" y="'+p.y+'">'+n+'</text></g>';
    }
    return result;
  }

  function clockwiseGuideMarkup(){
    const guideArc = model.arcPath(120, 120, 62, 18, 56);
    const tip = polarPoint(120, 120, 62, 74);
    const left = polarPoint(120, 120, 57, 66);
    const right = polarPoint(120, 120, 67, 66);
    return '<g class="clock-cw-guide" pointer-events="none" aria-hidden="true">'
      + '<path d="'+guideArc+'" fill="none" stroke="#c99f62" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round" opacity="0.65"/>'
      + '<polygon points="'+tip.x+','+tip.y+' '+left.x+','+left.y+' '+right.x+','+right.y+'" fill="#c99f62" opacity="0.75"/>'
      + '</g>';
  }

  function markup(initialMinutes, options = {}){
    const showControls = options.controls !== false;
    const showReadout = options.readout === true;
    const minutes = model.normalize(initialMinutes);
    const angles = model.clockAngles(minutes);
    const guidance = model.guidance(minutes);
    const rem = minutes % 60;
    return '<div class="clock-practice" data-clock-practice data-minutes="'+minutes+'">'
      + '<svg class="math-clock'+(showControls ? ' interactive' : '')+'" viewBox="0 0 240 240" role="img" data-clock-face aria-label="'+(showControls ? '可拨动的钟表' : '钟表')+'">'
      + '<circle cx="120" cy="120" r="110" fill="#fffaf0" stroke="#e8b76a" stroke-width="5"/>'
      + '<g class="clock-ticks" pointer-events="none">'+ticksMarkup()+'</g>'
      + (showControls
        ? clockwiseGuideMarkup()
          + '<path class="clock-minute-arc" data-clock-minute-arc d="" fill="none" pointer-events="none"/>'
          + '<path class="clock-hour-arc" data-clock-hour-arc d="" fill="none" pointer-events="none"/>'
          + '<line class="clock-hour-origin" data-clock-hour-origin x1="120" y1="120" x2="120" y2="70" pointer-events="none" opacity="0" transform="rotate('+angles.hour+' 120 120)"/>'
        : '')
      + '<g class="clock-numbers" fill="#6c563b" font-size="17" font-weight="bold" text-anchor="middle" dominant-baseline="central">'+numbersMarkup()+'</g>'
      + '<line data-clock-hour x1="120" y1="120" x2="120" y2="68" stroke="#d16c47" stroke-width="8" stroke-linecap="round" pointer-events="none" transform="rotate('+angles.hour+' 120 120)"/>'
      + '<line data-clock-minute x1="120" y1="120" x2="120" y2="43" stroke="#427ca3" stroke-width="5" stroke-linecap="round" pointer-events="none" transform="rotate('+angles.minute+' 120 120)"/>'
      + (showControls
        ? '<g class="clock-minute-handle" data-clock-minute-handle transform="rotate('+angles.minute+' 120 120)" aria-label="拖动蓝色长针顺时针旋转">'
          + '<line x1="120" y1="120" x2="120" y2="43" stroke="transparent" stroke-width="24"/>'
          + '<circle cx="120" cy="43" r="18" fill="transparent"/>'
          + '<circle class="clock-minute-knob" cx="120" cy="43" r="7.5"/>'
          + '<circle class="clock-minute-knob-dot" cx="120" cy="43" r="2.6"/>'
          + '</g>'
        : '')
      + '<circle cx="120" cy="120" r="6" fill="#6c563b" pointer-events="none"/>'
      + '</svg>'
      + (showControls
        ? '<p class="clock-practice-guidance" data-clock-guidance aria-live="polite">现在：<b>'+guidance+'</b></p>'
          + '<div class="clock-clockwise-panel" aria-label="顺时针逐渐拨动分针">'
          + '<div class="clock-sweep-note" data-clock-sweep-note>'+model.sweepSummary(minutes, 0)+'</div>'
          + '<div class="clock-slider-row">'
          + '<span class="clock-slider-edge">起点</span>'
          + '<input type="range" class="clock-minute-slider" data-clock-slider min="0" max="60" step="1" value="0" aria-label="顺时针逐渐拨动分针，观察时针走向"/>'
          + '<span class="clock-slider-edge">顺时针一圈</span>'
          + '</div>'
          + '<div class="clock-clockwise-buttons">'
          + '<button type="button" class="clock-cw-btn" data-clock-action="step-5">↻ +5分</button>'
          + '<button type="button" class="clock-cw-btn" data-clock-action="step-15">↻ +15分</button>'
          + '<button type="button" class="clock-cw-btn play" data-clock-action="play-clockwise" aria-pressed="false">▶️ 顺时针走一圈</button>'
          + '</div>'
          + '</div>'
          + '<div class="clock-picker-title">也可直接点钟面数字选小时，再选整点或半点</div>'
          + '<div class="clock-practice-actions" aria-label="设置分钟">'
          + '<button type="button" class="clock-time-option" data-clock-action="set-whole" aria-pressed="'+(rem === 0)+'"><b>整点</b><small>:00 · 长针指向 12</small></button>'
          + '<button type="button" class="clock-time-option" data-clock-action="set-half" aria-pressed="'+(rem === 30)+'"><b>半点</b><small>:30 · 长针指向 6</small></button>'
          + '</div>'
          + '<div class="clock-practice-secondary" aria-label="调整操作">'
          + '<button type="button" data-clock-action="undo">↶ 撤销一步</button>'
          + '<button type="button" data-clock-action="reset">重新开始</button>'
          + '</div>'
        : '')
      + (showReadout
        ? '<p class="clock-practice-readout" data-clock-readout>钟表显示：<b>'+model.formatTime(minutes).label+'</b></p>'
        : '')
      + '</div>';
  }

  function bind(container, initialMinutes, onChange){
    if (!container) return null;
    const initial = model.normalize(initialMinutes);
    let minutes = initial;
    let sweepAnchor = initial;
    let sweepDelta = 0;
    let locked = false;
    let animTimer = null;
    let animRemaining = 0;
    let animMode = '';
    const history = [];
    const face = container.querySelector('[data-clock-face]');
    const hourHand = container.querySelector('[data-clock-hour]');
    const minuteHand = container.querySelector('[data-clock-minute]');
    const minuteHandle = container.querySelector('[data-clock-minute-handle]');
    const minuteArc = container.querySelector('[data-clock-minute-arc]');
    const hourArc = container.querySelector('[data-clock-hour-arc]');
    const hourOrigin = container.querySelector('[data-clock-hour-origin]');
    const guidance = container.querySelector('[data-clock-guidance]');
    const sweepNote = container.querySelector('[data-clock-sweep-note]');
    const slider = container.querySelector('[data-clock-slider]');
    const numberOptions = Array.from(container.querySelectorAll('[data-clock-number]'));
    const actions = Array.from(container.querySelectorAll('[data-clock-action]'));
    const actionButton = name => actions.find(button => button.dataset.clockAction === name);
    const hasTimers = typeof window !== 'undefined'
      && typeof window.setInterval === 'function'
      && typeof window.clearInterval === 'function';

    function stopAnimation(flushStep = false){
      if (flushStep && animMode === 'step' && animRemaining > 0){
        minutes = model.normalize(minutes + animRemaining);
        sweepDelta += animRemaining;
        animRemaining = 0;
        if (animTimer !== null && hasTimers) window.clearInterval(animTimer);
        animTimer = null;
        animMode = '';
        render();
        return;
      }
      if (animTimer !== null && hasTimers){
        window.clearInterval(animTimer);
      }
      animTimer = null;
      animRemaining = 0;
      animMode = '';
      updatePlayButton();
    }

    function updatePlayButton(){
      const playBtn = actionButton('play-clockwise');
      if (!playBtn) return;
      const playing = animTimer !== null && animMode === 'play';
      playBtn.setAttribute('aria-pressed', String(playing));
      playBtn.classList.toggle('playing', playing);
      playBtn.textContent = playing ? '⏸ 暂停演示' : '▶️ 顺时针走一圈';
    }

    function resetSweep(){
      sweepAnchor = minutes;
      sweepDelta = 0;
    }

    function apply(value, recordHistory = true, keepSweep = false){
      const next = model.normalize(value);
      if (next === minutes) return;
      if (recordHistory) history.push(minutes);
      minutes = next;
      if (!keepSweep) resetSweep();
      render();
    }

    function selectHour(hour){
      if (locked) return;
      stopAnimation();
      const normalizedHour = hour % 12;
      apply(normalizedHour * 60 + (minutes % 60));
    }

    function advanceClockwise(stepMinutes, mode){
      if (locked || !stepMinutes) return;
      const wasSameStep = animTimer !== null && animMode === 'step' && mode === 'step';
      if (!wasSameStep){
        stopAnimation();
        if (sweepDelta < 0 || sweepDelta >= 60){
          resetSweep();
        }
        history.push(minutes);
      }
      if (!hasTimers){
        minutes = model.normalize(minutes + stepMinutes);
        sweepDelta += stepMinutes;
        render();
        return;
      }
      animMode = mode;
      animRemaining += stepMinutes;
      updatePlayButton();
      if (animTimer !== null) return;
      const intervalMs = mode === 'play' ? 65 : (stepMinutes <= 5 ? 45 : 28);
      animTimer = window.setInterval(() => {
        if (locked || container.isConnected === false || animRemaining <= 0){
          stopAnimation();
          return;
        }
        const playBtn = actionButton('play-clockwise');
        if (playBtn && playBtn.disabled){
          stopAnimation();
          return;
        }
        minutes = model.normalize(minutes + 1);
        sweepDelta += 1;
        animRemaining -= 1;
        render();
        if (animRemaining <= 0){
          stopAnimation();
        }
      }, intervalMs);
    }

    function render(){
      const angles = model.clockAngles(minutes);
      const text = model.guidance(minutes);
      const hour = Math.floor(minutes / 60) || 12;
      const rem = minutes % 60;
      const isWhole = rem === 0;
      const isHalf = rem === 30;
      hourHand.setAttribute('transform', `rotate(${angles.hour} 120 120)`);
      minuteHand.setAttribute('transform', `rotate(${angles.minute} 120 120)`);
      if (minuteHandle) minuteHandle.setAttribute('transform', `rotate(${angles.minute} 120 120)`);
      face.setAttribute('aria-label', `可拨动的钟表，${text}`);
      guidance.innerHTML = `现在：<b>${text}</b>`;
      container.dataset.minutes = String(minutes);

      const anchorAngles = model.clockAngles(sweepAnchor);
      if (minuteArc){
        const clampedMinSweep = Math.max(-360, Math.min(360, sweepDelta * 6));
        minuteArc.setAttribute('d', model.arcPath(120, 120, 72, anchorAngles.minute, clampedMinSweep));
      }
      if (hourArc){
        const clampedHourSweep = Math.max(-360, Math.min(360, sweepDelta / 2));
        hourArc.setAttribute('d', model.arcPath(120, 120, 48, anchorAngles.hour, clampedHourSweep));
      }
      if (hourOrigin){
        hourOrigin.setAttribute('transform', `rotate(${anchorAngles.hour} 120 120)`);
        hourOrigin.setAttribute('opacity', sweepDelta !== 0 ? '1' : '0');
      }
      if (sweepNote){
        sweepNote.textContent = model.sweepSummary(sweepAnchor, sweepDelta);
        sweepNote.classList.toggle('active', sweepDelta > 0);
        sweepNote.classList.toggle('reverse', sweepDelta < 0);
      }
      if (slider){
        const sliderVal = Math.max(0, Math.min(60, sweepDelta));
        slider.value = String(sliderVal);
      }

      numberOptions.forEach(option => {
        const selected = Number(option.dataset.clockNumber) === hour;
        option.setAttribute('aria-pressed', String(selected));
        option.classList.toggle('selected', selected);
      });
      const whole = actionButton('set-whole');
      const halfButton = actionButton('set-half');
      const undo = actionButton('undo');
      const reset = actionButton('reset');
      if (whole){
        whole.setAttribute('aria-pressed', String(isWhole));
        whole.classList.toggle('selected', isWhole);
      }
      if (halfButton){
        halfButton.setAttribute('aria-pressed', String(isHalf));
        halfButton.classList.toggle('selected', isHalf);
      }
      if (undo) undo.disabled = locked || history.length === 0;
      if (reset) reset.disabled = locked || (minutes === initial && history.length === 0 && sweepDelta === 0);
      updatePlayButton();
      if (onChange) onChange(minutes);
    }

    function setDisabled(disabled){
      locked = !!disabled;
      if (locked) stopAnimation();
      actions.forEach(button => { button.disabled = locked; });
      if (slider) slider.disabled = locked;
      numberOptions.forEach(option => { option.disabled = locked; });
      if (!locked) render();
    }

    if (slider){
      let sliderHistorySaved = false;
      const onSliderStart = () => {
        if (locked) return;
        stopAnimation();
        sliderHistorySaved = false;
        if (sweepDelta < 0 || sweepDelta > 60){
          resetSweep();
        }
      };
      const onSliderInput = () => {
        if (locked) return;
        stopAnimation();
        const val = Math.max(0, Math.min(60, Math.round(Number(slider.value) || 0)));
        if (sweepDelta < 0 || sweepDelta > 60){
          sweepAnchor = model.normalize(minutes - val);
        }
        const next = model.normalize(sweepAnchor + val);
        if (!sliderHistorySaved && next !== minutes){
          history.push(minutes);
          sliderHistorySaved = true;
        }
        minutes = next;
        sweepDelta = val;
        render();
      };
      const onSliderEnd = () => { sliderHistorySaved = false; };
      if (slider.addEventListener){
        slider.addEventListener('pointerdown', onSliderStart);
        slider.addEventListener('input', onSliderInput);
        slider.addEventListener('change', onSliderEnd);
      } else {
        slider.oninput = onSliderInput;
      }
    }

    if (minuteHandle && minuteHandle.addEventListener && face && typeof face.getBoundingClientRect === 'function'){
      let dragging = false;
      let dragPointerId = null;
      let dragPrevMin = 0;
      let dragHistorySaved = false;

      const angleFromPointer = event => {
        const rect = face.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const rad = Math.atan2(event.clientX - cx, -(event.clientY - cy));
        return ((rad * 180 / Math.PI) + 360) % 360;
      };

      minuteHandle.addEventListener('pointerdown', event => {
        if (locked) return;
        const playBtn = actionButton('play-clockwise');
        if (playBtn && playBtn.disabled) return;
        stopAnimation();
        if (event.preventDefault) event.preventDefault();
        dragging = true;
        dragPointerId = event.pointerId;
        dragPrevMin = minutes % 60;
        dragHistorySaved = false;
        if (sweepDelta === 0) sweepAnchor = minutes;
        if (face.classList) face.classList.add('dragging');
        if (minuteHandle.setPointerCapture && event.pointerId !== undefined){
          try { minuteHandle.setPointerCapture(event.pointerId); } catch(e){}
        }
      });

      minuteHandle.addEventListener('pointermove', event => {
        if (!dragging || (dragPointerId !== null && event.pointerId !== dragPointerId)) return;
        if (locked){ dragging = false; return; }
        const angle = angleFromPointer(event);
        const nextMinInHour = Math.round(angle / 6) % 60;
        const step = ((nextMinInHour - dragPrevMin + 90) % 60) - 30;
        if (step === 0) return;
        dragPrevMin = nextMinInHour;
        if (!dragHistorySaved){
          history.push(minutes);
          dragHistorySaved = true;
        }
        minutes = model.normalize(minutes + step);
        sweepDelta += step;
        render();
      });

      const endDrag = event => {
        if (!dragging) return;
        if (dragPointerId !== null && event && event.pointerId !== undefined && event.pointerId !== dragPointerId) return;
        dragging = false;
        dragPointerId = null;
        if (face.classList) face.classList.remove('dragging');
      };
      minuteHandle.addEventListener('pointerup', endDrag);
      minuteHandle.addEventListener('pointercancel', endDrag);
    }

    numberOptions.forEach(option => {
      const choose = () => {
        if (locked || option.disabled) return;
        selectHour(Number(option.dataset.clockNumber));
      };
      option.onclick = choose;
      if (option.addEventListener){
        option.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' '){
            event.preventDefault();
            choose();
          }
        });
      }
    });

    actions.forEach(button => {
      button.onclick = () => {
        if (locked || button.disabled) return;
        const action = button.dataset.clockAction;
        if (action === 'set-whole'){
          stopAnimation();
          apply(Math.floor(minutes / 60) * 60);
        } else if (action === 'set-half'){
          stopAnimation();
          apply(Math.floor(minutes / 60) * 60 + 30);
        } else if (action === 'step-5'){
          advanceClockwise(5, 'step');
        } else if (action === 'step-15'){
          advanceClockwise(15, 'step');
        } else if (action === 'play-clockwise'){
          if (animTimer !== null && animMode === 'play'){
            stopAnimation();
          } else {
            advanceClockwise(60, 'play');
          }
        } else if (action === 'undo' && history.length){
          stopAnimation();
          apply(history.pop(), false);
        } else if (action === 'reset'){
          stopAnimation();
          history.length = 0;
          minutes = initial;
          resetSweep();
          render();
        }
      };
    });

    render();
    return {
      getMinutes:() => minutes,
      getLabel:() => model.formatTime(minutes).label,
      getSweepDelta:() => sweepDelta,
      undo(){ if (history.length){ stopAnimation(); apply(history.pop(), false); } },
      reset(){ stopAnimation(); history.length = 0; minutes = initial; resetSweep(); render(); },
      setMinutes(value){ stopAnimation(); apply(value); },
      stepClockwise(delta){ advanceClockwise(delta, 'step'); },
      stopAnimation,
      setDisabled
    };
  }

  return {model, markup, bind};
})();
