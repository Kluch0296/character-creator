/* Pending advancement is saved beside, never over, the committed character. */
function computeAdvancementContext() {
  const abilities=getCreationContext().abilities;
  const creation=activeCreation().derive(character,{abilities});
  return {abilities,baseExtras:creation,proficiencies:activeRules().resolveProficiencies(character,creation)};
}

const memoAdvancementContext = memoizeForCharacter(computeAdvancementContext);
function getAdvancementContext() { return memoAdvancementContext(); }

// Editions with prefilled groups settle a draft after every change: stale answers go, unanswered groups get their default.
function normalizePending(plan, context) {
  const rules = activeLevelUp();
  return rules.normalize ? rules.normalize(character, plan, context) : plan;
}

function advancementSubclassLabel(extra) {
  const multiclass = (extra.classes || []).length > 1;
  return (extra.subclasses || []).map(item => multiclass ? `${extra.classes.find(x => x.id === item.classId)?.label || item.classId}: ${item.label}` : item.label).join(' / ') || extra.subclass?.label || '';
}

function startAdvancement() {
  try {
    const context=getAdvancementContext();
    character.pendingAdvancement=normalizePending(activeLevelUp().begin(character,context),context);
    character.pendingAdvancement.step=0;
    saveDraft('result');renderPage();scrollToPageTop();
  } catch(error) { showValidationErrors([{id:'advancement',message:error.message}]); }
}

function cancelAdvancement() {
  delete character.pendingAdvancement;
  saveDraft('result');renderPage();scrollToPageTop();
}

function advancementSelection(p, id) {
  return Array.isArray(p.choices[id]) ? p.choices[id] : p.choices[id] ? [p.choices[id]] : [];
}

function refreshAdvancement(p, context, focusKey, groupId) {
  if (activeLevelUp().normalize) character.pendingAdvancement = normalizePending(p, context);
  else {
    const active = new Set(activeLevelUp().getChoices(character, p, context).map(group => group.id));
    for (const key of Object.keys(p.choices)) if (!active.has(key)) delete p.choices[key];
    // A group can shrink when an earlier answer changes (two characteristics by +1 -> one by +2): keep no surplus picks.
    for (const group of activeLevelUp().getChoices(character, p, context)) {
      // A prefilled list may hold what a later answer took away (the new subclass keeps that spell prepared anyway).
      if (Array.isArray(group.default) && Array.isArray(p.choices[group.id])) p.choices[group.id] = p.choices[group.id].filter(id => group.options.some(o => o.value === id));
      const value = p.choices[group.id];
      if (Array.isArray(value) && value.length > group.count) p.choices[group.id] = group.count === 1 ? value[0] : value.slice(0, group.count);
    }
  }
  saveDraft('result');renderPage();
  if (focusKey) {
    const target=getApp().querySelector(`[data-focus-key="${focusKey}"]`);
    let node=target,hidden=false;while(node){if(node.hidden)hidden=true;node=node.parentNode;}
    if (target&&!hidden) target.focus({preventScroll:true});
    else if (groupId) {const field=document.getElementById(`field-${groupId}`);(field?.querySelector('input')||field?.querySelector('legend'))?.focus({preventScroll:true});}
  }
}

// On an ability group each card shows the hero's current score and the score after the increase.
function advancementAbilityNote(g, p, value) {
  const match = /(^|:)(asi|feat)_ability$/.exec(g.id);
  if (!match || !ABILITY_LABELS.some(ability => ability.id === value)) return '';
  const now = getDerivedCharacter().abilities?.[value];
  if (!Number.isFinite(now)) return '';
  const mode = advancementSelection(p, `${g.id.slice(0, match.index)}${match[1]}asi_mode`)[0];
  const step = match[2] === 'feat' || mode === 'plus1x2' ? 1 : mode === 'plus2' ? 2 : 0;
  // An Epic Boon raises a score up to 30: its group says so.
  return step ? `Сейчас ${now} → станет ${Math.max(now, Math.min(g.cap || 20, now + step))}` : `Сейчас ${now}`;
}

function advancementField(container, g, p, context) {
  const selected = advancementSelection(p, g.id), spell = isSpellChoice(g);
  const field = createElement('fieldset', `advancement-field pick-group${spell ? ' pick-group--spells' : ''}`);
  field.id = `field-${g.id}`;
  const legend = createElement('legend', 'field-label', g.label);legend.tabIndex=-1;field.appendChild(legend);
  const counter = createElement('span', `pick-counter${selected.length === g.count ? ' is-complete' : ''}`, `${selected.length} / ${g.count}`);
  counter.setAttribute('aria-live', 'polite');field.appendChild(counter);
  if (g.description) field.appendChild(createElement('p', 'choice-help', g.description));
  field.appendChild(createElement('p', 'pick-hint', g.count === 1 ? 'Выберите карточку. Повторное нажатие снимает выбор.' : `Выберите ${g.count}. Нажмите выбранную карточку, чтобы снять выбор.`));
  // A group that starts from what the hero already has: say how to change it and allow going back.
  if (g.default !== undefined && g.default !== 'none' && g.default.length) {
    const initial = Array.isArray(g.default) ? g.default : [g.default];
    field.appendChild(createElement('p', 'choice-help', 'Отмечено то, что у героя есть сейчас. ' + (initial.length < g.count ? 'На новом уровне мест больше: добавьте недостающее. ' : '') + 'Чтобы заменить, снимите один пункт и отметьте другой.'));
    if (initial.length !== selected.length || initial.some(id => !selected.includes(id))) {
      const restore = createElement('button', 'text-button advancement-restore', 'Вернуть прежний выбор');
      restore.type = 'button';restore.setAttribute('data-focus-key', `restore:${g.id}`);
      restore.addEventListener('click', () => {
        p.choices[g.id] = Array.isArray(g.default) ? [...g.default] : g.default;
        refreshAdvancement(p, context, `restore:${g.id}`, g.id);
      });field.appendChild(restore);
    }
  }
  // Selected choices stay removable even when a filter hides their original card.
  const selectedRow = createElement('div', 'advancement-selected');
  selectedRow.setAttribute('aria-label', `Выбрано: ${g.label}`);
  for (const value of selected) {
    // «Не заменять» is the resting state of a swap group: there is nothing to remove.
    if (value === 'none' && g.default === 'none') continue;
    const option = g.options.find(item => item.value === value);
    const clear = createElement('button', 'advancement-selected__clear', `${option?.label || value} ×`);
    clear.type = 'button';clear.setAttribute('aria-label', `Снять выбор: ${option?.label || value}`);
    clear.setAttribute('data-focus-key', `clear:${g.id}:${value}`);
    clear.addEventListener('click', () => {
      const next = selected.filter(id => id !== value);p.choices[g.id] = g.count === 1 ? next[0] || '' : next;
      refreshAdvancement(p, context, `${g.id}:${value}`, g.id);
    });selectedRow.appendChild(clear);
  }
  field.appendChild(selectedRow);
  const cards = g.options.map(option => {
    const on = selected.includes(option.value), locked = g.count > 1 && selected.length >= g.count && !on;
    const card = spell ? createSpellCard(g, option, {selected:on,locked}) : createOptionCard(g, option, {selected:on,locked,multi:g.count > 1});
    const main = spell ? card.querySelector('.spell-card__main') : card;
    const note = advancementAbilityNote(g, p, option.value);
    if (note) main.appendChild(createElement('span', 'pick-card__text advancement-option__ability', note));
    if (!spell && option.source && /(^|:)(subclass|creation_domain|creation_origin|creation_patron)$/.test(g.id)) card.appendChild(createElement('span', 'source-badge advancement-option__source', option.source));
    main.addEventListener('click', () => {
      const next = selected.filter(id => id !== option.value);
      if (!on) {if (g.count > 1 && selected.length >= g.count) return;if (g.count === 1) next.length = 0;next.push(option.value);}
      p.choices[g.id] = g.count === 1 ? next[0] || '' : next;
      refreshAdvancement(p, context, `${g.id}:${option.value}`, g.id);
    });
    if (spell && option.url) {const source = createElement('a', 'reference-link', `${option.source || 'Описание'} ↗`);source.href=option.url;source.target='_blank';source.rel='noopener noreferrer';card.appendChild(source);}
    return {card,option};
  });
  if (!cards.length) field.appendChild(createElement('p', 'choice-help', 'Сначала сделайте предыдущие выборы — варианты появятся здесь.'));
  const filters = renderPickerFilters(g, cards, spell);field.appendChild(filters.bar);
  const grid = createElement('div', spell ? 'spell-grid' : 'pick-grid');cards.forEach(({card}) => grid.appendChild(card));field.appendChild(grid);
  applyPickerFilter(g.id, cards, spell, filters.chips);
  const picked=g.options.find(o=>selected.includes(o.value)&&o.url);
  const link=createElement('a','reference-link',picked?`Подробнее: ${plainLabel(picked.label)} ↗`:'Правила класса ↗');
  link.href=picked?.url||activeEdition().classUrl(p.classId || character.class);
  link.target='_blank';link.rel='noopener noreferrer';field.appendChild(link);container.appendChild(field);
}

function advancementClassCard(option, p, context) {
  const selected = option.value === (p.classId || character.class), die = activeRules().CLASSES[option.value]?.hitDie;
  const item = createElement('div', `advancement-class${selected ? ' is-selected' : ''}${option.level ? ' is-owned' : ''}${option.eligible ? '' : ' is-unavailable'}`);
  const button = createElement('button', 'advancement-class__pick');button.type = 'button';button.disabled = !option.eligible;
  button.setAttribute('aria-pressed', selected ? 'true' : 'false');button.setAttribute('data-focus-key', `advancement-class:${option.value}`);
  const image = getSelectedOption('class', option.value)?.image;
  if (image) {const icon = createElement('img', 'advancement-class__icon');icon.src = Themes.image('class', option.value, image);icon.alt = '';icon.width = 44;icon.height = 44;icon.loading = 'lazy';button.appendChild(icon);}
  const body = createElement('span', 'advancement-class__body'), head = createElement('span', 'advancement-class__head');
  head.appendChild(createElement('span', 'advancement-class__name', plainLabel(option.label)));
  head.appendChild(createElement('span', 'advancement-class__level', option.level ? `${option.level} → ${option.nextLevel}` : 'новый'));
  body.appendChild(head);
  body.appendChild(createElement('span', 'advancement-class__meta', `${option.level ? `${option.nextLevel}-й уровень класса` : 'Первый уровень класса'} · кость хитов к${die}`));
  if (!option.level) {
    // The target's own requirement reads without its class prefix; other classes keep theirs.
    const own = `${option.label}: `, unmet = (option.unmet || []).map(text => text.startsWith(own) ? text.slice(own.length) : text);
    body.appendChild(createElement('span', `advancement-class__req ${unmet.length ? 'is-unmet' : 'is-met'}`, unmet.length ? `Нужно: ${unmet.join('; ')}` : `✓ ${option.requirements}`));
  }
  button.appendChild(body);
  const check = createElement('span', 'pick-card__check advancement-class__check', selected ? '✓' : '');check.setAttribute('aria-hidden', 'true');button.appendChild(check);
  button.addEventListener('click', () => {
    if (selected) return;
    character.pendingAdvancement = normalizePending(activeLevelUp().selectClass(character, p, option.value, context), context);character.pendingAdvancement.step = 0;
    saveDraft('result');renderPage();focusByKey(getApp(), `advancement-class:${option.value}`);
  });
  item.appendChild(button);
  if (option.url) {const source = createElement('a', 'reference-link advancement-class__link', 'Правила класса ↗');source.href = option.url;source.target = '_blank';source.rel = 'noopener noreferrer';item.appendChild(source);}
  return item;
}

function advancementClassPicker(card, p, context, options) {
  card.appendChild(createElement('p', 'choice-help', activeEdition().multiclassNote));
  const fresh = options.filter(option => !option.level);
  const groups = [
    ['Ваши классы', options.filter(option => option.level), ''],
    ['Новый класс', [...fresh.filter(option => option.eligible), ...fresh.filter(option => !option.eligible)], 'Нужно 13+ в основной характеристике нового класса и всех уже имеющихся.']
  ];
  for (const [title, items, note] of groups) {
    if (!items.length) continue;
    const section = createElement('section', 'advancement-classes-group');
    section.appendChild(createElement('h3', 'advancement-classes-group__title', title));
    if (note) section.appendChild(createElement('p', 'advancement-classes-group__note', note));
    const grid = createElement('div', 'advancement-classes');
    items.forEach(option => grid.appendChild(advancementClassCard(option, p, context)));
    section.appendChild(grid);card.appendChild(section);
  }
}

function advancementHp(p, context) {
  if (activeLevelUp().hpGain) return activeLevelUp().hpGain(character,p,context);
  const die=activeRules().CLASSES[p.classId || character.class]?.hitDie,raw=p.hp?.value;
  const constitution=Math.floor((context.abilities.constitution-10)/2),bonus=context.baseExtras.hpBonus||0;
  return {die,raw,constitution,bonus,gain:activeRules().levelHp(raw,constitution,bonus)};
}

// Hit points the maximum grows by: the new level plus what a raised Constitution or Tough adds to the earlier ones (2014).
function advancementHpTotal(hp){return hp.gain+(hp.retroactive||0);}

// The 1-HP minimum applies to die + CON, so the formula shows it whenever it kicks in.
function hpFloorNote(hp){return hp.raw+hp.constitution<1?' → минимум 1':'';}

function advancementHpField(card, p, context, onChange) {
  const die=advancementHp(p,context).die,average=die/2+1,before=getDerivedCharacter().hp;
  const averageGain=advancementHp({...p,hp:{mode:'average',value:average}},context);
  const field=createElement('div','form-field advancement-hp');
  field.appendChild(createElement('p','choice-help',`Кость выбранного класса: к${die}. Минимальная прибавка — 1 хит.`));
  if(p.lssHpInferred===true)field.appendChild(createElement('p','choice-help lss-import-hp-note','Хиты подобраны по листу LSS.'));
  const modes=createElement('div','advancement-hp-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Способ получения хитов');
  const mode=(id,title,text)=>{
    const button=createElement('button',`advancement-hp-mode${p.hp.mode===id?' is-selected':''}`);button.type='button';
    button.setAttribute('aria-pressed',p.hp.mode===id?'true':'false');button.setAttribute('data-focus-key',`advancement-hp:${id}`);
    button.appendChild(createElement('span','advancement-hp-mode__title',title));button.appendChild(createElement('span','advancement-hp-mode__text',text));
    button.addEventListener('click',()=>{if(p.hp.mode===id)return;p.hp={mode:id,value:id==='average'?average:null};delete p.lssHpInferred;saveDraft('result');renderPage();focusByKey(getApp(),id==='roll'?'advancement-hp-roll':`advancement-hp:${id}`);});
    modes.appendChild(button);
  };
  mode('average',`Среднее: +${averageGain.gain} ${activeRules().ruPlural(averageGain.gain,['хит','хита','хитов'])}`,`${average} + ТЕЛ ${signedValue(averageGain.constitution)}${hpFloorNote(averageGain)}${averageGain.bonus ? ` + бонусы ${averageGain.bonus}` : ''} · без броска`);
  mode('roll','Свой бросок',`Бросьте к${die} и введите результат`);
  field.appendChild(modes);
  if (p.hp.mode==='roll') {const caption=createElement('label','field-label','Результат броска');caption.htmlFor='advancement-hp-roll';field.appendChild(caption);const input=createElement('input','mechanic-select advancement-hp-roll');input.type='number';input.id='advancement-hp-roll';input.min=1;input.max=die;input.step=1;input.inputMode='numeric';input.value=p.hp.value??'';input.setAttribute('data-focus-key','advancement-hp-roll');input.addEventListener('input',()=>{p.hp.value=input.value.trim()===''?null:Number(input.value);delete p.lssHpInferred;saveDraft('result');updateStrip();onChange();});field.appendChild(input);}
  const strip=createElement('div','advancement-hp-strip');strip.setAttribute('aria-live','polite');field.appendChild(strip);
  const updateStrip=()=>{
    const hp=advancementHp(p,context),valid=Number.isInteger(hp.raw)&&hp.raw>=1&&hp.raw<=die;strip.textContent='';strip.classList.remove('is-invalid');
    if(!valid){strip.classList.add('is-invalid');strip.textContent=`Введите целый бросок от 1 до ${die}.`;return;}
    const formula=createElement('span','advancement-hp-strip__formula',`${hp.raw} кость + (${signedValue(hp.constitution)}) ТЕЛ${hpFloorNote(hp)}${hp.bonus ? ` + ${hp.bonus} бонусы` : ''} = `);
    formula.appendChild(createElement('strong','advancement-hp-strip__gain',`+${hp.gain} ${activeRules().ruPlural(hp.gain,['хит','хита','хитов'])}`));strip.appendChild(formula);
    if(hp.retroactive)strip.appendChild(createElement('span','advancement-hp-strip__retro',`${signedValue(hp.retroactive)} за прошлые уровни (рост ТЕЛ или «Крепкий орешек»)`));
    strip.appendChild(createElement('span','advancement-hp-strip__total',`Максимум хитов: ${before} → ${before+advancementHpTotal(hp)}`));
  };updateStrip();
  card.appendChild(field);
}

// 2014 has no normalize(): an untouched group with a resting answer («Без замены») starts with it, so it never blocks the level.
function fillAdvancementDefaults(p, context) {
  if (activeLevelUp().normalize) return;
  for (const group of activeLevelUp().getChoices(character, p, context)) if (group.default !== undefined && p.choices[group.id] === undefined) p.choices[group.id] = group.default;
}

function showAdvancement(container) {
  cancelLiveRefresh();liveRefs=null;container.innerHTML='';container.setAttribute('aria-busy','false');
  const pending=character.pendingAdvancement;
  if(!pending||![1,2].includes(pending.version)||!Number.isInteger(pending.from)||!Number.isInteger(pending.to)||!pending.hp||typeof pending.choices!=='object'||Array.isArray(pending.choices)||pending.choices===null){
    const card=createElement('section','result-card advancement-card');card.setAttribute('role','alert');card.appendChild(createElement('h2','','Повреждён черновик повышения'));card.appendChild(createElement('p','','Повышение не применяется. Исходный герой сохранён; отмените повреждённый черновик и начните заново.'));const cancel=createElement('button','secondary-button','Отменить повышение');cancel.type='button';cancel.addEventListener('click',cancelAdvancement);card.appendChild(cancel);container.appendChild(card);return;
  }
  const p=character.pendingAdvancement,context=getAdvancementContext(),shell=createElement('div','app-shell');renderHeader(shell);
  const main=createElement('main','wizard-main advancement-main'),layout=createElement('div','advancement-layout'),card=createElement('section','result-card advancement-card');
  const steps=['Класс','Хиты','Умения и владения','Заклинания','Проверка'];
  if (p.version===1 && p.uiVersion!==2) {p.step=Number.isInteger(p.step)?p.step+1:0;p.uiVersion=2;}
  const step=Number.isInteger(p.step)&&p.step>=0&&p.step<steps.length?p.step:0;
  const classOptions=activeLevelUp().classOptions(character,context),selectedClass=classOptions.find(option=>option.value===(p.classId||character.class));
  const head=createElement('header','advancement-head');
  head.appendChild(createElement('p','advancement-eyebrow',`Общий уровень ${p.from} → ${p.to} · шаг ${step+1} из ${steps.length}`));
  const heading=createElement('h2','advancement-title',steps[step]);heading.tabIndex=-1;head.appendChild(heading);
  const chips=createElement('div','advancement-chips');
  if(selectedClass)chips.appendChild(createElement('span','advancement-chip advancement-chip--class',`${plainLabel(selectedClass.label)} ${selectedClass.level ? `${selectedClass.level} → ${selectedClass.nextLevel}` : '· новый класс'}`));
  chips.appendChild(createElement('span','advancement-chip',`Кость хитов к${activeRules().CLASSES[p.classId||character.class]?.hitDie}`));
  chips.appendChild(createElement('span','advancement-chip advancement-chip--muted','Исходный герой сохранён до подтверждения'));
  head.appendChild(chips);card.appendChild(head);if(character.lssImport&&Number.isInteger(character.lssImport.sourceLevel)&&p.to<=character.lssImport.sourceLevel)card.appendChild(createElement('p','lss-import-note lss-import-note--advancement','Восстановление уровня из листа LSS: проверьте выборы.'));if(lssAdvancementNotice){card.appendChild(createElement('p','lss-import-note lss-import-note--advancement',lssAdvancementNotice));lssAdvancementNotice='';}
  const progress=createElement('ol','advancement-progress');progress.setAttribute('aria-label','Шаги повышения');
  steps.forEach((name,i)=>{
    const item=createElement('li',i<step?'is-done':i===step?'is-current':'');if(i===step)item.setAttribute('aria-current','step');
    const target=i<step?createElement('button','advancement-progress__link'):createElement('span','advancement-progress__link');
    if(i<step){target.type='button';target.addEventListener('click',()=>{p.step=i;saveDraft('result');renderPage();scrollToPageTop();});}
    const index=createElement('span','advancement-progress__index',i<step?'✓':String(i+1));index.setAttribute('aria-hidden','true');
    target.appendChild(index);target.appendChild(createElement('span','advancement-progress__name',name));item.appendChild(target);progress.appendChild(item);
  });card.appendChild(progress);
  // Per-render values are computed once: this page re-renders on every card click, and each rules call replays the ledger.
  fillAdvancementDefaults(p,context);
  const transition=activeLevelUp().transition(character,p,context),errors=transition.errors;
  const groups=step>=2?activeLevelUp().getChoices(character,p,context):[];
  const aside=createElement('aside','character-sheet advancement-sheet');aside.setAttribute('aria-label','Лист персонажа при повышении');
  // The saved hero does not depend on the pending draft, and the preview depends only on the transition state.
  let committedExtras=null,previewCache=null;
  const savedExtras=()=>committedExtras||(committedExtras=activeLevelUp().derive(character,context,context.baseExtras));
  const previewExtras=state=>{if(previewCache?.state!==state)previewCache={state,extras:activeLevelUp().derive(character,context,context.baseExtras,state)};return previewCache.extras;};
  const renderSheet=current=>{
    const extras=current.errors.length?savedExtras():previewExtras(current.state);
    const stats=activeRules().derivedStats(character,extras),hp=advancementHp(p,context);
    const eligible=!!selectedClass?.eligible;
    const validHp=eligible&&Number.isInteger(hp.raw)&&hp.raw>=1&&hp.raw<=hp.die&&(p.hp.mode==='roll'||p.hp.mode==='average'&&hp.raw===hp.die/2+1);
    if (current.errors.length&&validHp) {stats.hp+=advancementHpTotal(hp);stats.maxHp=stats.hp;}
    renderCharacterSheet(aside,null,{character,extras,stats,label:current.errors.length?(validHp?'Предпросмотр хитов':'Сохранённый герой'):'Предпросмотр повышения',note:current.errors.length?(validHp?'Умения и магия показывают сохранённого героя, пока выборы не завершены. Хиты учитывают допустимую прибавку.':'Укажите допустимые класс, хиты и решения. До проверки здесь показан сохранённый герой.'):'Все решения проверены. Изменения применятся после подтверждения.'});
  };
  // The HP input changes the draft without a re-render, so only that path recomputes the transition.
  const updateSheet=()=>renderSheet(activeLevelUp().transition(character,p,context));
  renderSheet(transition);
  if(step===0){
    advancementClassPicker(card,p,context,classOptions);
  } else if(step===1){
    advancementHpField(card,p,context,updateSheet);
  } else if(step<4){
    const visible=groups.filter(g=>step===3?g.section==='spells':g.section!=='spells');
    if(!visible.length)card.appendChild(createElement('p','choice-help','Новых постоянных решений на этом шаге нет. Автоматические умения появятся в проверке.'));
    visible.forEach(g=>advancementField(card,g,p,context));
  } else {
    if(errors.length){const list=createElement('ul','validation-summary');list.setAttribute('role','alert');errors.forEach(e=>list.appendChild(createElement('li','',e.message)));card.appendChild(list);}
    else {
      const extra=previewExtras(transition.state),after=activeRules().derivedStats(character,extra),before=getDerivedCharacter();
      const review=createElement('dl','summary-grid');appendDefinition(review,'Общий уровень',`${p.from} → ${p.to}`);appendDefinition(review,'Классы',characterClassLabel(character,extra));const hp=advancementHp(p,context);appendDefinition(review,'Максимум хитов',`${before.hp} → ${after.hp} (+${advancementHpTotal(hp)}${hp.retroactive?`: ${hp.gain} за новый уровень и ${hp.retroactive} за прошлые`:''})`);appendDefinition(review,'Кости хитов',characterHitDiceLabel(after,extra));appendDefinition(review,'Подклассы',advancementSubclassLabel(extra)||'—');
      appendDefinition(review,'Характеристики',ABILITY_LABELS.filter(a=>before.abilities?.[a.id]!==after.abilities?.[a.id]).map(a=>`${a.label}: ${before.abilities[a.id]} → ${after.abilities[a.id]}`).join(', '));
      const slots=Object.entries(extra.spellcasting?.slotTiers||{}).map(([level,count])=>`${count} × ${level}-й круг`);if(extra.spellcasting?.pactSlots) slots.push(`${extra.spellcasting.pactSlots.count} × ${extra.spellcasting.pactSlots.level}-й круг (договор, короткий отдых)`);appendDefinition(review,'Ячейки',slots.join('; ')||'—');card.appendChild(review);
      appendResultList(card,'Ресурсы',(extra.resources||[]).map(x=>`${x.name}: ${x.max}, ${x.recovery||(x.rest==='short-rest'?'короткий или долгий':'долгий')+' отдых'}`));
      appendResultList(card,'Новые решения',groups.map(g=>g.label+': '+(Array.isArray(p.choices[g.id])?p.choices[g.id]:[p.choices[g.id]]).map(id=>g.options.find(o=>o.value===id)?.label||id).join(', ')));
      appendResultList(card,'Умения',(extra.features||[]).map(f=>f.name+': '+f.description));
      const formsNote=activeEdition().formsNote(extra);if(formsNote)card.appendChild(createElement('p','choice-help',formsNote));
    }
  }
  const actions=createElement('div','result-actions');
  const button=(text,cls,fn)=>{const b=createElement('button',cls,text);b.type='button';b.addEventListener('click',fn);actions.appendChild(b);return b;};
  button('Отменить повышение','text-button',cancelAdvancement);
  if(step>0)button('← Назад','secondary-button',()=>{p.step=step-1;saveDraft('result');renderPage();scrollToPageTop();});
  if(step<4)button('Далее →','primary-button',()=>{p.step=step+1;saveDraft('result');renderPage();scrollToPageTop();});
  else {const commit=button('Применить повышение','primary-button',()=>{try{character=activeLevelUp().commit(character,(({lssHpInferred,...plan})=>plan)(p),context);syncLssBaseline();saveDraft('result');renderPage();scrollToPageTop();}catch(e){showValidationErrors([{id:'advancement',message:e.message}]);}});commit.disabled=errors.length>0;}
  card.appendChild(actions);layout.appendChild(card);layout.appendChild(aside);main.appendChild(layout);shell.appendChild(main);container.appendChild(shell);heading.focus({preventScroll:true});
}

function confirmProgressionResetForEdit(onConfirm=()=>renderPage()) {
  // A present but falsey ledger (advancement: null) is corrupt and still needs an explicit reset.
  if(!Object.hasOwn(character,'advancement')&&!Object.hasOwn(character,'pendingAdvancement'))return true;
  const existing=document.getElementById('progression-reset-dialog');if(existing)return false;
  const previousFocus=document.activeElement;const overlay=createElement('div','progression-reset-overlay'),dialog=createElement('section','result-card progression-reset-dialog');dialog.id='progression-reset-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','progression-reset-title');
  const title=createElement('h2','','Сбросить прокачку для редактирования?');title.id='progression-reset-title';dialog.appendChild(title);
  dialog.appendChild(createElement('p','','Редактирование исходных выборов сбросит повышения до 1-го уровня. Имя, характеристики, снаряжение и решения создания сохранятся. Пока вы не подтвердите, герой останется прежним.'));
  const actions=createElement('div','result-actions'),cancel=createElement('button','secondary-button','Оставить героя'),confirm=createElement('button','primary-button','Сбросить прокачку и продолжить');cancel.type=confirm.type='button';
  const dismiss=()=>{overlay.remove();previousFocus?.focus({preventScroll:true});};cancel.addEventListener('click',dismiss);confirm.addEventListener('click',()=>{character=activeLevelUp().reset(character);saveDraft('result');overlay.remove();onConfirm();});
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dismiss();}if(event.key==='Tab'){event.preventDefault();(document.activeElement===cancel?confirm:cancel).focus();}});
  actions.appendChild(cancel);actions.appendChild(confirm);dialog.appendChild(actions);overlay.appendChild(dialog);getApp().appendChild(overlay);cancel.focus();return false;
}
