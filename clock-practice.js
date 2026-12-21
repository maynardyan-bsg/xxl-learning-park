/* 数学 · 认识钟表：可拨动的钟面，供互动题使用。 */
window.ClockPractice = (() => {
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
      const half = value % 60 === 30;
      return {
        label:`${hour} 点${half ? '半' : '整'}`,
        digital:`${hour}:${half ? '30' : '00'}`
      };
    }
  };

  function numbersMarkup(){
    let result = '';
    for (let n = 1; n <= 12; n++){
      const angle = n * Math.PI / 6;
      const x = (120 + 90 * Math.sin(angle)).toFixed(2);
      const y = (120 - 90 * Math.cos(angle)).toFixed(2);
      result += `<text x="${x}" y="${y}">${n}</text>`;
    }
    return result;
  }

  function markup(initialMinutes, options = {}){
    const showReadout = options.readout !== false;
    const showControls = options.controls !== false;
    const minutes = model.normalize(initialMinutes);
    const angles = model.clockAngles(minutes);
    const time = model.formatTime(minutes);
    return '<div class="clock-practice" data-clock-practice data-minutes="'+minutes+'">'
      + '<svg class="math-clock" viewBox="0 0 240 240" role="img" data-clock-face aria-label="'+(showReadout ? '钟表显示 '+time.label : '钟表')+'">'
      + '<circle cx="120" cy="120" r="110" fill="#fffaf0" stroke="#e8b76a" stroke-width="5"/>'
      + '<g fill="#6c563b" font-size="17" font-weight="bold" text-anchor="middle" dominant-baseline="central">'+numbersMarkup()+'</g>'
      + '<line data-clock-hour x1="120" y1="120" x2="120" y2="68" stroke="#d16c47" stroke-width="8" stroke-linecap="round" transform="rotate('+angles.hour+' 120 120)"/>'
      + '<line data-clock-minute x1="120" y1="120" x2="120" y2="43" stroke="#427ca3" stroke-width="5" stroke-linecap="round" transform="rotate('+angles.minute+' 120 120)"/>'
      + '<circle cx="120" cy="120" r="6" fill="#6c563b"/>'
      + '</svg>'
      + (showReadout
        ? '<p class="clock-practice-readout" data-clock-readout aria-live="polite">现在拨到了：<b>'+time.label+'</b>（'+time.digital+'）</p>'
        : '')
      + (showControls
        ? '<div class="clock-practice-actions" aria-label="拨动钟表">'
          + '<button type="button" data-clock-action="hour-minus">时针退一小时</button>'
          + '<button type="button" data-clock-action="hour-plus">时针走一小时</button>'
          + '<button type="button" data-clock-action="minute-minus">分针退半小时</button>'
          + '<button type="button" data-clock-action="minute-plus">分针走半小时</button>'
          + '</div>'
        : '')
      + '</div>';
  }

  function bind(container, initialMinutes, onChange){
    if (!container) return null;
    let minutes = model.normalize(initialMinutes);
    const face = container.querySelector('[data-clock-face]');
    const hourHand = container.querySelector('[data-clock-hour]');
    const minuteHand = container.querySelector('[data-clock-minute]');
    const readout = container.querySelector('[data-clock-readout]');
    const deltas = {'hour-minus':-60, 'hour-plus':60, 'minute-minus':-30, 'minute-plus':30};
    function render(){
      const angles = model.clockAngles(minutes);
      const time = model.formatTime(minutes);
      hourHand.setAttribute('transform', `rotate(${angles.hour} 120 120)`);
      minuteHand.setAttribute('transform', `rotate(${angles.minute} 120 120)`);
      face.setAttribute('aria-label', `钟表显示 ${time.label}`);
      readout.innerHTML = `现在拨到了：<b>${time.label}</b>（${time.digital}）`;
      container.dataset.minutes = String(minutes);
      if (onChange) onChange(minutes);
    }
    container.querySelectorAll('[data-clock-action]').forEach(button => {
      button.onclick = () => {
        if (button.disabled) return;
        minutes = model.changeTime(minutes, deltas[button.dataset.clockAction]);
        render();
      };
    });
    render();
    return {
      getMinutes:() => minutes,
      getLabel:() => model.formatTime(minutes).label,
      setMinutes(value){ minutes = model.normalize(value); render(); }
    };
  }

  return {model, markup, bind};
})();
