/* 自由操作工具不写入学习记录。 */
window.MathTools = (() => {
  const shapeNames = {circle:'圆形', square:'正方形', triangle:'三角形', rectangle:'长方形', erase:'橡皮擦'};
  const model = {
    clamp(value, min, max){ return Math.max(min, Math.min(max, value)); },
    changeTime(minutes, delta){ return ((minutes + delta) % 720 + 720) % 720; },
    clockAngles(minutes){
      return {hour:minutes / 2, minute:(minutes % 60) * 6};
    },
    countResult(a, b, operation){
      if (operation === 'subtract' && b > a) return `${a} − ${b}：第二组比第一组多，先调整数量再来试试。`;
      return operation === 'add' ? `${a} + ${b} = ${a + b}` : `${a} − ${b} = ${a - b}`;
    }
  };
  let state;
  let root;
  const byId = id => document.getElementById(id);
  const button = action => root.querySelector(`[data-action="${action}"]`);

  function renderCount(){
    byId('mathCountA').textContent = state.a ? '🍎'.repeat(state.a) : '还没有苹果';
    byId('mathCountB').textContent = state.b ? '🍎'.repeat(state.b) : '还没有苹果';
    byId('mathCountA').setAttribute('aria-label', `第一组 ${state.a} 个苹果`);
    byId('mathCountB').setAttribute('aria-label', `第二组 ${state.b} 个苹果`);
    byId('mathCountResult').textContent = model.countResult(state.a, state.b, state.operation);
    for (const [group, value] of [['a', state.a], ['b', state.b]]){
      button(`count-${group}-minus`).disabled = value === 0;
      button(`count-${group}-plus`).disabled = value === 10;
    }
    button('operation-add').setAttribute('aria-pressed', String(state.operation === 'add'));
    button('operation-subtract').setAttribute('aria-pressed', String(state.operation === 'subtract'));
  }
  function renderLine(message){
    root.querySelectorAll('[data-number]').forEach(node => {
      node.setAttribute('aria-pressed', String(Number(node.dataset.number) === state.position));
    });
    byId('mathLineResult').textContent = message || `现在在 ${state.position}`;
    button('line-minus').disabled = state.position === 0;
    button('line-plus').disabled = state.position === 20;
  }
  function revealPosition(){
    const line = byId('mathNumberLine');
    const selected = line.querySelector(`[data-number="${state.position}"]`);
    const left = selected.offsetLeft;
    if (left < line.scrollLeft) line.scrollLeft = left;
    else if (left + selected.offsetWidth > line.scrollLeft + line.clientWidth){
      line.scrollLeft = left + selected.offsetWidth - line.clientWidth;
    }
  }
  function renderClock(){
    const angles = model.clockAngles(state.minutes);
    byId('mathHourHand').setAttribute('transform', `rotate(${angles.hour} 120 120)`);
    byId('mathMinuteHand').setAttribute('transform', `rotate(${angles.minute} 120 120)`);
    const hour = Math.floor(state.minutes / 60) || 12;
    const half = state.minutes % 60 === 30;
    const time = `${hour} 点${half ? '半' : '整'}`;
    byId('mathClockResult').textContent = `${time}（${hour}:${half ? '30' : '00'}）`;
    byId('mathClock').setAttribute('aria-label', `钟表显示 ${time}`);
  }
  function renderPalette(){
    root.querySelectorAll('[data-shape]').forEach(node => {
      node.setAttribute('aria-pressed', String(node.dataset.shape === state.shape));
    });
  }
  function renderCell(index){
    const cell = root.querySelector(`[data-cell="${index}"]`);
    const shape = state.cells[index];
    cell.innerHTML = shape ? `<span class="math-shape ${shape}" aria-hidden="true"></span>` : '';
    cell.setAttribute('aria-label', `第 ${Math.floor(index / 6) + 1} 行第 ${index % 6 + 1} 格，${shape ? shapeNames[shape] : '空'}`);
  }
  function showTab(tab){
    root.querySelectorAll('[data-tab]').forEach(node => node.setAttribute('aria-pressed', String(node.dataset.tab === tab)));
    root.querySelectorAll('[data-panel]').forEach(node => { node.hidden = node.dataset.panel !== tab; });
  }
  function handleClick(event){
    const target = event.target.closest('button');
    if (!target || !root.contains(target)) return;
    if (target.dataset.tab){
      showTab(target.dataset.tab);
      if (target.dataset.tab === 'line') revealPosition();
      return;
    }
    if (target.dataset.shape){
      state.shape = target.dataset.shape;
      renderPalette();
      byId('mathShapeStatus').textContent = `已选择${shapeNames[state.shape]}，点格子${state.shape === 'erase' ? '擦除' : '摆放'}。`;
      return;
    }
    if (target.dataset.cell !== undefined){
      const index = Number(target.dataset.cell);
      state.cells[index] = state.shape === 'erase' ? null : state.shape;
      renderCell(index);
      byId('mathShapeStatus').textContent = `第 ${Math.floor(index / 6) + 1} 行第 ${index % 6 + 1} 格${state.shape === 'erase' ? '已擦除' : `摆放了${shapeNames[state.shape]}`}。`;
      return;
    }
    const action = target.dataset.action;
    if (!action) return;
    if (action.startsWith('count-')){
      if (action === 'count-reset'){ state.a = 0; state.b = 0; state.operation = 'add'; }
      else {
        const [, group, direction] = action.split('-');
        state[group] = model.clamp(state[group] + (direction === 'plus' ? 1 : -1), 0, 10);
      }
      renderCount();
    } else if (action.startsWith('operation-')){
      state.operation = action.slice('operation-'.length);
      renderCount();
    } else if (action.startsWith('line-')){
      const old = state.position;
      state.position = action === 'line-reset' ? 0 : model.clamp(old + (action === 'line-plus' ? 1 : -1), 0, 20);
      renderLine(action === 'line-reset' ? '回到 0' : `${old} ${state.position > old ? '+' : '−'} 1 = ${state.position}`);
      revealPosition();
    } else if (action.startsWith('clock-')){
      const deltas = {'clock-hour-minus':-60, 'clock-hour-plus':60, 'clock-minute-minus':-30, 'clock-minute-plus':30};
      state.minutes = action === 'clock-reset' ? 0 : model.changeTime(state.minutes, deltas[action]);
      renderClock();
    } else if (action === 'shapes-reset'){
      state.cells.fill(null);
      state.cells.forEach((_, index) => renderCell(index));
      byId('mathShapeStatus').textContent = '画板已清空。';
    }
  }
  function initialize(){
    root = byId('mathTools');
    const line = byId('mathNumberLine');
    for (let n = 0; n <= 20; n++){
      const node = document.createElement('button');
      node.type = 'button';
      node.dataset.number = String(n);
      node.textContent = n;
      node.setAttribute('aria-label', `选择数字 ${n}`);
      line.appendChild(node);
    }
    const numbers = byId('mathClockNumbers');
    for (let n = 1; n <= 12; n++){
      const angle = n * Math.PI / 6;
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      node.setAttribute('x', 120 + 90 * Math.sin(angle));
      node.setAttribute('y', 120 - 90 * Math.cos(angle));
      node.textContent = n;
      numbers.appendChild(node);
    }
    const board = byId('mathShapeBoard');
    for (let index = 0; index < 36; index++){
      const node = document.createElement('button');
      node.type = 'button';
      node.dataset.cell = String(index);
      board.appendChild(node);
    }
    root.addEventListener('click', event => {
      const target = event.target.closest('button');
      if (target && target.dataset.number !== undefined && root.contains(target)){
        state.position = Number(target.dataset.number);
        renderLine();
      } else handleClick(event);
    });
  }
  function open(tab){
    if (!root) initialize();
    state = {a:0, b:0, operation:'add', position:0, minutes:0, shape:'circle', cells:Array(36).fill(null)};
    showTab(tab || 'count');
    renderCount();
    renderLine();
    renderClock();
    renderPalette();
    state.cells.forEach((_, index) => renderCell(index));
    byId('mathShapeStatus').textContent = '已选择圆形，点格子摆放。';
    if (tab === 'line') revealPosition();
  }
  return {open, model};
})();
