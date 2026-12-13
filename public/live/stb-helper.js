// Read-only guide. Local by default. Only the previewed fields may be sent after explicit consent.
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
    if (/remain|service|hardware|counterbore|countersink|spotface|bore/i.test(question)) {
      const facts = evidence(context);
      return [facts.limits, facts.hardware, facts.services, facts.remaining].join(' ');
    }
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
          lines.push(compare(context));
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
    return 'I cannot answer that from the current screen. Try measurements, saved work or the Store answer.';
  }

  function compare(c) {
    const {board:b,previous:a} = c;
    if (!a || !b || a.storePin !== b.storePin || a.receiptHash === b.receiptHash)
      return 'A prior breakdown is unavailable here for comparison.';
    const changed = (name,x,y) => name + (x === y ? ' stayed at '+money(y) : ' changed from '+money(x)+' to '+money(y)) + '.';
    return 'Previous '+a.length+' in · '+money(a.q)+'. Current '+b.length+' in · '+money(b.q)+'. '+
      changed('Material',a.material,b.material)+' '+changed('Machine service',a.machine,b.machine);
  }
  function evidence(c) {
    const services = c.services?.join(', ');
    const facts = {
      stage:(c.stage || 'Project selection')+' · '+guidance(c),
      project:c.project || 'No active project verified.',
      store:answer('store',c),
      wood:answer('wood',c),
      reuse:answer('resume',c),
      services:services ? 'Separate planning requests · '+services+'. Excluded from the offer. Arrange separate evaluation.' :
        'No separate services verified. A planning request does not commit the yard.',
      hardware:'A hardware requirement does not establish stock, supply or preparation. Check the itemized Store answer.',
      limits:'A pointed spot is not a bore, through-hole, countersink, counterbore or flat-bottom spotface. Only the Store evaluates this job.',
      remaining:c.unresolved?.length ? 'Unresolved · '+c.unresolved.join(', ') :
        'No complete assembly or remaining-work list verified. Review exclusions before deciding.'
    };
    if (c.controls.length) facts.controls = 'Screen controls only · '+c.controls.join(', ')+'. Adjust through the Bench. New requirements return to Intent.';
    if (c.revision) facts.revision = 'Active revision '+c.revision+'. '+(c.board ? c.result.status : 'Confirmation is not inferred.');
    if (c.parts || Object.keys(c.dimensions || {}).length)
      facts.dimensions = (c.parts?'Part lengths (in) · '+c.parts.join(', ')+'. ':'')+JSON.stringify(c.dimensions);
    if (c.board) facts.comparison = compare(c);
    if (c.sku || c.spotDemand || c.result?.spots != null)
      facts.operations = [c.sku && 'Selected stock '+c.sku,c.offered?.length && 'Offering · '+c.offered.join(', '),
        c.spotDemand && 'Spots requested',c.result?.spots != null && 'Reported spots · '+c.result.spots,
        'Verify actual operations against the Store record.'].filter(Boolean).join('. ');
    return facts;
  }

  const session = crypto.randomUUID();
  let panel, observer, timer, detach;
  function remove() {
    clearInterval(timer);
    detach?.(); detach = null;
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
      </style><p></p><p>Local guidance · AI requires separate consent.</p>
      <form><label>Ask about this screen<input type="text" maxlength="1600" autocomplete="off" placeholder="Measurements?"></label>
      <button>Ask</button></form><button type="button">Store answer</button>
      <button type="button" data-check>Check AI availability</button>
      <p role="status"></p>
      <div data-preview style="white-space:pre-wrap;max-height:14em;overflow:auto"></div>
      <button type="button" data-send hidden></button>
      <a href="/live/component-tool.html#assist-panel" target="_blank" rel="noopener">Describe a separate component set ↗</a>
      <button data-off type="button">Turn off Helper</button>`;
    const input = root.querySelector('input'), status = root.querySelector('[role=status]');
    box.addEventListener('toggle', () => {
      if (!box.open) return;
      try { root.querySelector('p').textContent = guidance(readContext(page, rail) || mode); }
      catch { root.querySelector('p').textContent = introductions[mode.door]; }
    });
    const preview = root.querySelector('[data-preview]');
    const send = root.querySelector('[data-send]');
    const check = root.querySelector('[data-check]');
    const clarifications = {
      none:'', measurement:'Which measurement is missing, and in what units?',
      material:'Which wood or grade are you considering?',
      finishedFeature:'What finished feature do you need, including its size and depth?',
      missingEvidence:'The available information does not establish that.'
    };
    let pending, version;
    function resetRemote() {
      pending?.abort();
      pending = null;
      version = null;
      preview.textContent = '';
      send.hidden = true;
      send.onclick = null;
      check.disabled = false;
    }
    detach = resetRemote;
    function snapshot() {
      if (panel !== box || !box.isConnected || !box.open || !doc.defaultView.STBGuideScope().enabled) return null;
      let current;
      try { current = readContext(page, rail); } catch { return null; }
      return current && JSON.stringify([input.value, current]);
    }
    function startRemote() {
      resetRemote();
      clearInterval(timer);
      const key = snapshot();
      if (!key || !input.value.trim()) { status.textContent = 'Enter a question for the current screen.'; return; }
      version = key;
      const controller = pending = new AbortController();
      const current = () => pending === controller && version === key && snapshot() === key;
      check.disabled = true;
      status.textContent = 'Checking availability…';
      function changed() {
        resetRemote();
        clearInterval(timer);
        status.textContent = 'The question or project changed. Ask again for this version.';
      }
      timer = setInterval(() => { if (!current()) changed(); },250);
      const failure = () => {
        if (pending !== controller) return;
        if (!current()) return changed();
        resetRemote();
        clearInterval(timer);
        status.textContent = 'No verified AI response. Your work is unchanged. Ask locally or try again.';
      };
      const signal = () => AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
      fetch('/api/intake',{cache:'no-store',signal:signal()}).then(async response => {
        const info = await response.json();
        if (!current()) return;
        if (!response.ok || !info.machine || !info.guide || !['fixture','openai'].includes(info.mode)) {
          resetRemote(); clearInterval(timer);
          status.textContent = 'AI assistance is unavailable. Use Ask for local guidance.';
          return;
        }
        const [question,c] = JSON.parse(key);
        if (new TextEncoder().encode(question).length > info.guide.maxBytes) {
          resetRemote(); clearInterval(timer);
          status.textContent = 'Question exceeds the '+info.guide.maxBytes+' byte limit. Nothing sent.';
          return;
        }
        if (c.result?.pin && c.result.pin !== info.machine.release) throw Error();
        const facts = evidence(c);
        const fixture = info.mode === 'fixture';
        status.textContent = fixture ? 'Local simulation only. Use synthetic inputs.' :
          'OpenAI '+info.guide.model+' · abuse monitoring may retain data up to 30 days or longer under exceptions. Omit private information.';
        preview.textContent = [question,c.door,...Object.values(facts),'Registration '+info.machine.release+
          ' · '+info.machine.requestTypes.join(', ')+' · physical authority off'].join('\n');
        send.textContent = fixture ? 'Run local simulation' : 'Send these fields to OpenAI';
        send.hidden = false;
        send.onclick = async () => {
          if (!current()) return changed();
          send.hidden = true;
          send.onclick = null;
          const nonce = crypto.randomUUID();
          status.textContent = 'Waiting for assistance…';
          try {
            const reply = await fetch('/api/intake',{method:'POST',signal:signal(),cache:'no-store',
              headers:{'Content-Type':'application/json','x-intake-request':nonce,'x-intake-purpose':'guide'},
              body:JSON.stringify({question,door:c.door,facts,session,consent:true,mode:info.mode,nonce})});
            const data = await reply.json();
            if (!current()) return;
            if (!reply.ok || data.nonce !== nonce || data.mode !== info.mode || data.release !== info.machine.release ||
                !Object.hasOwn(clarifications,data.clarify) || !Array.isArray(data.evidence) ||
                data.evidence.some(k => !Object.hasOwn(facts,k))) throw Error();
            preview.textContent = '';
            check.disabled = false;
            status.textContent = [fixture?'Simulation':'AI-selected guidance',...data.evidence.map(k=>facts[k]),
              clarifications[data.clarify]].filter(Boolean).join(' ');
          } catch { failure(); }
        };
      }).catch(failure);
    }
    check.onclick = startRemote;
    input.oninput = () => { if (pending) { resetRemote(); clearInterval(timer); status.textContent = ''; } };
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
      resetRemote();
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
      if (box === panel && !box.open) { resetRemote(); clearInterval(timer); input.value = ''; status.textContent = ''; }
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
