// Local, read-only guide. No prompt, project data or answer leaves this page.
window.installSTBHelper = function installSTBHelper(doc, readContext) {
  const unavailable = 'There is no verified Store answer for this version here. Check the Bench for missing choices or an inquiry in progress.';
  const money = value => '$' + value.toFixed(2);
  const introductions = {
    'new-user':'Choose the closest project. Check the space it must fit and enter your own measurements in Intent.',
    returning:'Open My Projects for copies saved on this device. A previous price needs a fresh Store answer.',
    professional:'Check part dimensions, quantities, material, features and hardware against the project requirements before confirmation.'
  };
  function guidance({stage,door,saved}) {
    if (saved) return 'Your saved copy is open. Check the current values before making changes.';
    switch (stage) {
      case 'Idea': return 'Compare the example with what you want to make. Check the fit before moving to Intent.';
      case 'Intent': return 'Check the measurements, material and required features. Only confirmed choices carry forward.';
      case 'The bench': return 'Adjust an available control. Wait for a fresh Store answer before confirming this version.';
      case 'The Store answers': return 'Check the scope, price and any work the Store left out before deciding.';
      case 'Your call': return 'Review the exact version and terms. Only you can accept or decline.';
      case 'We cut it': return 'This is a simulation. No cutting has been authorized.';
      case 'Pick up & build': return 'Check the project record for parts and work left to complete. Pickup is simulated.';
      default: return introductions[door];
    }
  }
  function answer(question, context) {
    const {result, controls, saved, stage, project} = context;
    const lead = project ? project + ' · ' + stage + '. ' : '';
    if (/price|cost|store|quote|refus|support|estimate|yard|total|hole|drill|spot/i.test(question)) {
      const holes = /hole|drill|spot/i.test(question);
      const note = holes ? 'A pointed spot only locates a hole. It does not complete a bore or countersink. Verify the operations on the Store record. ' : '';
      if (!result) return note + unavailable;
      const {status, q, material, machine, reasons, pin, spots} = result;
      const lines = [lead + 'Store Zero' + (pin ? ' (' + pin.slice(0,8) + ')' : '') + (status === 'BUDGETARY' ? '.' : ' · ' + status + '.')];
      if (Number.isFinite(q)) {
        lines.push('Budgetary total ' + money(q) + '.');
        if (Number.isFinite(material)) lines.push('Material ' + money(material) + '.');
        if (Number.isFinite(machine)) lines.push('Machine service ' + money(machine) + '.');
        if (/change|differ|more|less|higher|lower|why/i.test(question))
          lines.push('The Store priced the current requirements. A prior breakdown is unavailable here for comparison.');
      }
      if (holes && Number.isFinite(spots)) lines.push('Reported spots · ' + spots + '.');
      if (reasons?.length) lines.push(reasons.join(' · '));
      return note + lines.join(' ');
    }
    if (/save|resume|repeat|record|copy/i.test(question))
      return saved ? 'You opened a saved copy on this device. Check the current values before requesting a new price.' :
        'Use My Projects to reopen a saved copy on this device. Opening a library project alone does not save it.';
    if (/wood|species|material|measure|dimension|length|control|adjust|size/i.test(question)) {
      const wood = /wood|species|material/i.test(question);
      const fields = controls.filter(x => !wood || /wood|material|species|grade|stock/i.test(x));
      return lead + (fields.length ? 'Visible controls · ' + fields.join(', ') + '. ' :
        'I cannot verify those choices on this screen. ') + (wood ?
        'Check the material options in Intent. Only the Store can confirm supply for a particular job.' :
        'Use Intent to define measurements and the Bench to adjust them. Your question changes no values.');
    }
    if (/next|start|make|begin|here|what do i do/i.test(question))
      return lead + guidance(context) +
        (controls.length ? ' Current controls · ' + controls.join(', ') + '.' : '');
    return 'I cannot answer that from the current screen. Try measurements, saved work or the Store answer. Live AI is off.';
  }

  let panel, observer, timer;
  function remove() {
    clearInterval(timer);
    panel?.remove();
    panel = null;
  }
  function place() {
    const page = doc.querySelector('.page.on');
    const mode = doc.defaultView.STBGuideScope();
    if (!mode.door || !page || (!mode.enabled && !mode.used && page.id === 'projects') || ['landing','new-user','professional','returning'].includes(page.id)) return remove();
    const frame = page.querySelector('#window-seat-frame,#outdoor-bench-leg-frame');
    const rail = frame ? frame.contentDocument?.querySelector('.step.on aside[data-guide-id], .view:not([hidden]) aside[data-guide-id]') :
      page.querySelector(':scope > aside.rail');
    if (!rail) return remove();
    if (panel?.parentNode === rail) return;
    remove();
    const d = rail.ownerDocument;
    panel = d.createElement(mode.enabled ? 'details' : 'button');
    const box = panel;
    if (mode.enabled) box.dataset.stbHelper = '';
    else box.dataset.stbEnable = '';
    box.style.cssText = 'margin:0 0 14px;font-size:13px;line-height:1.45;overflow-wrap:anywhere;min-width:0;color:var(--text)';
    if (mode.enabled) box.innerHTML = '<summary style="cursor:pointer;padding:5px 0;color:var(--accent)"></summary>';
    const summary = box.firstChild || box;
    rail.prepend(box);
    if (!mode.enabled) {
      box.type = 'button';
      box.style.cssText += ';padding:5px 0;border:0;background:none;color:var(--accent);text-align:left;cursor:pointer';
      summary.textContent = 'Enable STB Helper';
      summary.onclick = e => { e.preventDefault(); mode.setEnabled(true); remove(); place(); if (panel) { panel.open = true; panel.querySelector('summary').focus(); } };
      return;
    }
    summary.textContent = 'Ask STB Helper…';
    const body = d.createElement('div');
    box.append(body);
    const root = body.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      p{margin:6px 0}button,input{font:inherit;color:inherit;background:var(--surface,white);padding:6px;border:1px solid var(--border,#aaa);border-radius:5px;max-width:100%;box-sizing:border-box}
      input{width:100%;font-size:16px}button{cursor:pointer;margin:4px 3px 2px 0;text-align:left}
      a{color:inherit;display:block;margin:8px 0}button[data-off]{background:none;border:none;text-decoration:underline;padding:5px 0}
      </style><p></p><p>Local guidance · Live AI is off.</p>
      <form><label>Ask about this screen<input type="text" maxlength="160" autocomplete="off" placeholder="Measurements?"></label>
      <button>Ask</button></form><button type="button">Store answer</button>
      <p role="status"></p>
      <a href="/live/component-tool.html#assist-panel" target="_blank" rel="noopener">Describe a separate component set ↗</a>
      <button data-off type="button">Turn off Helper</button>`;
    const input = root.querySelector('input'), status = root.querySelector('[role=status]');
    box.addEventListener('toggle', () => {
      if (!box.open) return;
      try { root.querySelector('p').textContent = guidance(readContext(page, rail) || mode); }
      catch { root.querySelector('p').textContent = introductions[mode.door]; }
    });
    let question = '';
    function refresh() {
      if (panel !== box || !box.open || !box.isConnected) return;
      try {
        const context = readContext(page, rail);
        const text = context ? answer(question, context) : unavailable;
        if (status.textContent !== text) status.textContent = text;
      } catch { status.textContent = unavailable; }
    }
    function ask(value) {
      question = value.trim() || 'next';
      refresh();
      clearInterval(timer);
      // No answer cache. Re-read only while an explanation is visible, including pending Store changes.
      timer = setInterval(refresh, 300);
    }
    root.querySelector('form').onsubmit = e => { e.preventDefault(); ask(input.value); };
    root.querySelector('form + button').onclick = () => ask('store');
    root.querySelector('button[data-off]').onclick = () => { mode.setEnabled(false); remove(); place(); panel?.focus(); };
    box.ontoggle = () => {
      if (box === panel && !box.open) { clearInterval(timer); input.value = ''; status.textContent = ''; }
    };
    box.onkeydown = e => { if (e.key === 'Escape') { box.open = false; summary.focus(); } };
  }
  // Only observe project visibility and guide replacement after explicit opt-in.
  function watch() {
    observer?.disconnect();
    remove();
    if (!doc.defaultView.STBGuideScope().door) return;
    observer = new MutationObserver(place);
    for (const page of doc.querySelectorAll('.page')) {
      observer.observe(page,{attributes:true,attributeFilter:['class','data-rev-stage'],childList:true});
      const rail = page.querySelector(':scope > aside.rail');
      if (rail) observer.observe(rail,{childList:true});
    }
    for (const frame of doc.querySelectorAll('#window-seat-frame,#outdoor-bench-leg-frame')) {
      const child = frame.contentDocument;
      for (const step of child?.querySelectorAll('section[data-section]') || [])
        observer.observe(step,{attributes:true,attributeFilter:['hidden','class']});
    }
    place();
  }
  doc.addEventListener('stb-guide-choice',watch);
  doc.addEventListener('load',e => { if (['window-seat-frame','outdoor-bench-leg-frame'].includes(e.target.id)) watch(); },true);
  watch();
};
