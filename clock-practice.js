/* 数学 · 认识钟表：点钟面数字选小时，再选整点或半点。 */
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
    },
    guidance(minutes){
      const value = model.normalize(minutes);
      const hour = Math.floor(value / 60) || 12;
      const nextHour = hour % 12 + 1;
      return value % 60 === 30
        ? `长针指向 6，短针在 ${hour} 和 ${nextHour} 中间`
        : `短针指向 ${hour}，长针指向 12`;
    }
  };

  function numbersMarkup(){
    let result = '';
    for (let n = 1; n <= 12; n++){
      const angle = n * Math.PI / 6;
      const x = (120 + 90 * Math.sin(angle)).toFixed(2);
      const y = (120 - 90 * Math.cos(angle)).toFixed(2);
      result += '<g class="clock-number-option" data-clock-number="'+n+'" role="button" tabindex="0" aria-label="选择 '+n+' 点钟">'
        + '<circle cx="'+x+'" cy="'+y+'" r="19"/>'
        + '<text x="'+x+'" y="'+y+'">'+n+'</text></g>';
    }
    return result;
  }

  function markup(initialMinutes, options = {}){
    const showControls = options.controls !== false;
    const showReadout = options.readout === true;
    const minutes = model.normalize(initialMinutes);
    const angles = model.clockAngles(minutes);
    const guidance = model.guidance(minutes);
    return '<div class="clock-practice" data-clock-practice data-minutes="'+minutes+'">'
      + '<svg class="math-clock" viewBox="0 0 240 240" role="img" data-clock-face aria-label="'+(showControls ? '可拨动的钟表' : '钟表')+'">'
      + '<circle cx="120" cy="120" r="110" fill="#fffaf0" stroke="#e8b76a" stroke-width="5"/>'
      + '<g class="clock-numbers" fill="#6c563b" font-size="17" font-weight="bold" text-anchor="middle" dominant-baseline="central">'+numbersMarkup()+'</g>'
      + '<line data-clock-hour x1="120" y1="120" x2="120" y2="68" stroke="#d16c47" stroke-width="8" stroke-linecap="round" pointer-events="none" transform="rotate('+angles.hour+' 120 120)"/>'
      + '<line data-clock-minute x1="120" y1="120" x2="120" y2="43" stroke="#427ca3" stroke-width="5" stroke-linecap="round" pointer-events="none" transform="rotate('+angles.minute+' 120 120)"/>'
      + '<circle cx="120" cy="120" r="6" fill="#6c563b"/>'
      + '</svg>'
      + (showControls
        ? '<p class="clock-practice-guidance" data-clock-guidance aria-live="polite">现在：<b>'+guidance+'</b></p>'
          + '<div class="clock-picker-title">先点钟面上的数字选小时，再选整点或半点</div>'
          + '<div class="clock-practice-actions" aria-label="设置分钟">'
          + '<button type="button" class="clock-time-option" data-clock-action="set-whole" aria-pressed="'+(minutes % 60 === 0)+'"><b>整点</b><small>:00 · 长针指向 12</small></button>'
          + '<button type="button" class="clock-time-option" data-clock-action="set-half" aria-pressed="'+(minutes % 60 === 30)+'"><b>半点</b><small>:30 · 长针指向 6</small></button>'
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
    const history = [];
    const face = container.querySelector('[data-clock-face]');
    const hourHand = container.querySelector('[data-clock-hour]');
    const minuteHand = container.querySelector('[data-clock-minute]');
    const guidance = container.querySelector('[data-clock-guidance]');
    const numberOptions = Array.from(container.querySelectorAll('[data-clock-number]'));
    const actions = Array.from(container.querySelectorAll('[data-clock-action]'));
    const actionButton = name => actions.find(button => button.dataset.clockAction === name);

    function apply(value, recordHistory = true){
      const next = model.normalize(value);
      if (next === minutes) return;
      if (recordHistory) history.push(minutes);
      minutes = next;
      render();
    }
    function selectHour(hour){
      const normalizedHour = hour % 12;
      apply(normalizedHour * 60 + (minutes % 60));
    }
    function render(){
      const angles = model.clockAngles(minutes);
      const text = model.guidance(minutes);
      const hour = Math.floor(minutes / 60) || 12;
      const half = minutes % 60 === 30;
      hourHand.setAttribute('transform', `rotate(${angles.hour} 120 120)`);
      minuteHand.setAttribute('transform', `rotate(${angles.minute} 120 120)`);
      face.setAttribute('aria-label', `可拨动的钟表，${text}`);
      guidance.innerHTML = `现在：<b>${text}</b>`;
      container.dataset.minutes = String(minutes);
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
        whole.setAttribute('aria-pressed', String(!half));
        whole.classList.toggle('selected', !half);
      }
      if (halfButton){
        halfButton.setAttribute('aria-pressed', String(half));
        halfButton.classList.toggle('selected', half);
      }
      if (undo) undo.disabled = history.length === 0;
      if (reset) reset.disabled = minutes === initial && history.length === 0;
      if (onChange) onChange(minutes);
    }

    numberOptions.forEach(option => {
      const choose = () => {
        if (option.disabled) return;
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
        if (button.disabled) return;
        const action = button.dataset.clockAction;
        if (action === 'set-whole') apply(Math.floor(minutes / 60) * 60);
        else if (action === 'set-half') apply(Math.floor(minutes / 60) * 60 + 30);
        else if (action === 'undo' && history.length) apply(history.pop(), false);
        else if (action === 'reset'){
          history.length = 0;
          minutes = initial;
          render();
        }
      };
    });
    render();
    return {
      getMinutes:() => minutes,
      getLabel:() => model.formatTime(minutes).label,
      undo(){ if (history.length) apply(history.pop(), false); },
      reset(){ history.length = 0; minutes = initial; render(); },
      setMinutes(value){ apply(value); }
    };
  }

  return {model, markup, bind};
})();
