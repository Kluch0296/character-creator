const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');
const test = require('node:test');

const projectRoot = path.join(__dirname, '..');
const {createDOM, loadScript, flush, readConfig, editionConfigs, pickEdition, lssFile, buttonNamed, chooseLssFile} = require('./fixtures/dom.js');

function fillWizard(context, overrides = {}) {
  context.fixture = overrides;
  return vm.runInContext(`
    character = { level: 1, class: 'rogue', race: 'tabaxi', background: 'criminal', name: 'Проверка',
      abilities: {strength:8,dexterity:15,constitution:14,intelligence:12,wisdom:13,charisma:10}, ...fixture };
    for (let pass = 0; pass < 6; pass++) {
      CreationOptions.getChoices(character, getCreationContext()).forEach(choice => {
        if (!character[choice.id]) character[choice.id] = choice.count > 1 ? choice.options.slice(0, choice.count).map(o => o.value) : choice.options[0]?.value;
      });
    }
    character.proficiencyChoices = {};
    for (let pass = 0; pass < 3; pass++) {
      const profs = getResolvedProficiencies();
      const seen = new Set(profs.fixed.map(g => g.type + ':' + g.id));
      profs.slots.forEach(slot => {
        const value = slot.options.find(id => !seen.has(CharacterRules.optionType(slot.type, id) + ':' + id));
        if (value) { character.proficiencyChoices[slot.id] = value; seen.add(CharacterRules.optionType(slot.type, value) + ':' + value); }
      });
    }
    JSON.stringify(character);
  `, context);
}

test('final UI and native export agree on stats, unique proficiencies and expertise', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  fillWizard(context, {creation_worn_armor:'leather'});
  const result = JSON.parse(vm.runInContext(`JSON.stringify({invalid:findFirstInvalidPage(),native:getExportData()})`, context));
  assert.equal(result.invalid, null);
  const data = JSON.parse(result.native[0].data);
  assert.equal(data.stats.dex.score, 17);
  assert.equal(data.vitality['hp-max'].value, 10);
  assert.equal(data.vitality.ac.value, 14);
  assert.equal(Object.values(data.skills).filter(s => s.isProf).length, 8);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage()', context);
  assert.ok(dom.root.textContent.includes('Снаряжение'));
  assert.ok(dom.root.textContent.includes('Спасбросок: Ловкость'));
  assert.ok(dom.root.textContent.includes('Скачать JSON для Long Story Short'));
});

test('backtracking flags a chosen skill newly granted by background and blocks export', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  fillWizard(context, {class:'fighter',race:'dwarf',race_sub:'mountain-dwarf',background:'sage'});
  const result = JSON.parse(vm.runInContext(`
    character.proficiencyChoices['class:fighter:0:0'] = 'athletics';
    character.background = 'soldier';
    currentPageIndex = config.pages.findIndex(p => p.id === 'proficiencies');
    renderPage();
    JSON.stringify(getResolvedProficiencies());
  `, context));
  assert.ok(result.errors.some(e => e.id === 'class:fighter:0:0' && e.message.includes('уже получено')));
  assert.equal(result.skills.filter(id => id === 'athletics').length, 1);
  assert.ok(dom.root.querySelector('.field-error'));
  assert.throws(() => context.getExportData(), /не завершён/);
});

test('changing class removes obsolete slots visibly and preserves name and abilities', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  fillWizard(context);
  const result = JSON.parse(vm.runInContext(`
    character.class = 'wizard';
    currentPageIndex = config.pages.findIndex(p => p.id === 'proficiencies'); renderPage();
    JSON.stringify(character);
  `, context));
  assert.equal(result.name, 'Проверка');
  assert.equal(result.abilities.dexterity, 15);
  assert.ok(Object.keys(result.proficiencyChoices).every(id => !id.startsWith('class:rogue')));
  assert.ok(dom.root.textContent.includes('удалены выборы от прежних источников'));
});

test('restoring completed draft with changed rules returns to first invalid step', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  fillWizard(context);
  vm.runInContext(`delete character.creation_weapon; saveDraft('result'); restoreDraft(); renderPage();`, context);
  assert.equal(dom.root.querySelector('h2').textContent, 'Умения, снаряжение и магия');
  assert.throws(() => context.getExportData(), /не завершён/);
});

test('wizard spell preparation changes after final feat ASI and invalid stale preparation is rejected', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const result = JSON.parse(vm.runInContext(`
    character={class:'wizard',race:'human',human_feature:'human_alt',creation_feat:'keen-mind',
      abilityBonusChoices:{slot_0:'strength',slot_1:'constitution'},abilities:{strength:8,dexterity:14,constitution:13,intelligence:15,wisdom:12,charisma:10}};
    const before=CreationOptions.getChoices(character,getCreationContext()).find(c=>c.id==='creation_prepared').count;
    character.creation_feat='alert';
    const after=CreationOptions.getChoices(character,getCreationContext()).find(c=>c.id==='creation_prepared').count;
    JSON.stringify({before,after});
  `, context));
  assert.equal(result.before, 4);
  assert.equal(result.after, 3);
});

test('shrinking prepared spell count prunes hidden entries and permits all visible choices to be repaired', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const result = JSON.parse(vm.runInContext(`
    character={class:'cleric',race:'human',human_feature:'human_alt',creation_domain:'knowledge',
      abilityBonusChoices:{slot_0:'strength',slot_1:'charisma'},abilities:{strength:8,dexterity:14,constitution:13,intelligence:12,wisdom:15,charisma:10},
      creation_prepared:['bane','bless','create-or-destroy-water','cure-wounds']};
    currentPageIndex=config.pages.findIndex(p=>p.id==='mechanics'); renderPage();
    JSON.stringify({prepared:character.creation_prepared,errors:CreationOptions.validate(character,getCreationContext())});
  `,context));
  assert.equal(result.prepared.length,3);
  assert.ok(!result.errors.some(e=>e.id==='creation_prepared'));
  assert.ok(dom.root.textContent.includes('доступно 3 вместо 4'));
  const card=value=>dom.root.querySelector(`[data-choice-option="creation_prepared:${value}"]`);
  assert.equal(card('cure-wounds').disabled,true,'full selection locks unselected cards');
  card('create-or-destroy-water').click();
  assert.equal(vm.runInContext('character.creation_prepared.length',context),2);
  card('cure-wounds').click();
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(character.creation_prepared)',context)),['bane','bless','cure-wounds']);
  vm.runInContext(`character.abilities.wisdom=8; renderPage();`,context);
  assert.equal(vm.runInContext('typeof character.creation_prepared',context),'string');
  assert.ok(dom.document.getElementById('field-creation_prepared'));
});

test('sole wizard preparation can be removed and stale spell filters reset', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  fillWizard(context, {class:'wizard',race:'dwarf',race_sub:'mountain-dwarf',background:'sage',
    abilities:{strength:10,dexterity:14,constitution:13,intelligence:8,wisdom:12,charisma:10}});
  const setup = JSON.parse(vm.runInContext(`
    pickerState.set('creation_spellbook', {kind:'missing-kind', query:''});
    currentPageIndex = config.pages.findIndex(p => p.id === 'mechanics'); renderPage();
    JSON.stringify({count: CreationOptions.getChoices(character, getCreationContext()).find(c => c.id === 'creation_prepared').count,
      prepared: character.creation_prepared, kind: pickerState.get('creation_spellbook').kind});
  `, context));
  assert.equal(setup.count, 1);
  assert.equal(setup.kind, 'all');
  dom.root.querySelector(`[data-focus-key="prep:${setup.prepared}"]`).click();
  assert.equal(vm.runInContext('character.creation_prepared', context), '');
  dom.root.querySelector(`[data-focus-key="prep:${setup.prepared}"]`).click();
  assert.equal(vm.runInContext('character.creation_prepared', context), setup.prepared);
});

test('option and race summaries describe armor, darkvision, size and bonus plans accurately', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const result = JSON.parse(vm.runInContext(`
    const R = CharacterRules.RACES;
    const parts = id => raceTraitParts(R[id], id).join(' · ');
    const before = parts('harengon');
    character = { level: 1, race: 'harengon', creation_size: 'small' };
    JSON.stringify({
      leather: describeOption({value:'leather'}), scale: describeOption({value:'scale-mail'}),
      genasi: parts('genasi'), elf: parts('elf'), before, after: parts('harengon'),
      size: raceTraitItems(R.harengon, null, 'harengon').find(item => item[0] === 'Размер')[1],
      plans: raceBonusChips(R.harengon).map(chip => chip.text).join(' | ')
    });
  `, context));
  assert.match(result.leather, /^КД 11 \+ ЛОВ/);
  assert.ok(!result.leather.includes('Infinity'));
  assert.ok(result.scale.includes('макс. 2'));
  assert.ok(!result.genasi.includes('тёмное зрение'));
  assert.ok(result.elf.includes('тёмное зрение 60'));
  assert.ok(result.before.includes('маленький или средний'));
  assert.ok(result.after.endsWith('маленький'));
  assert.equal(result.size, 'Маленький');
  assert.ok(result.plans.includes('+2/+1 или +1/+1/+1'));
});

test('live sheet shows ability-independent AC and keeps innate spells out of preparation', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const vital = label => dom.root.querySelectorAll('.sheet-vital').find(item => item.children[1].textContent === label).children[0].textContent;
  vm.runInContext(`character = { level: 1, class: 'fighter', race: 'tortle' }; currentPageIndex = 1; renderPage();`, context);
  assert.equal(vital('КД'), '17');
  vm.runInContext(`character = { level: 1, class: 'fighter', race: 'elf', race_sub: 'wood_elf' }; renderPage();`, context);
  assert.equal(vital('КД'), '—');

  fillWizard(context, {class:'fighter',race:'human',background:'soldier',creation_worn_armor:'chain-mail'});
  vm.runInContext(`character.abilities.strength = 8; renderPage();`, context);
  assert.equal(vital('Скорость'), '20', 'heavy armor penalty applies with low Strength');
  vm.runInContext(`delete character.abilities.strength; renderPage();`, context);
  assert.equal(vital('Скорость'), '—');
  vm.runInContext(`character.abilities.strength = 15; renderPage();`, context);
  assert.equal(vital('Скорость'), '30');

  fillWizard(context, {class:'wizard',race:'triton',background:'sage',
    abilities:{strength:8,dexterity:14,constitution:13,intelligence:15,wisdom:12,charisma:10}});
  const fog = vm.runInContext(`renderPage(); getCreationExtras().spells.find(spell => spell.id === 'fog-cloud').label`, context);
  const section = title => dom.root.querySelectorAll('.sheet-section').find(node => node.children[0].textContent === title);
  assert.ok(!section('Подготовлено').textContent.includes(fog));
  assert.ok(section('Особые заклинания').textContent.includes(fog));
});

test('alphabetical race order sorts by displayed name', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const names = JSON.parse(vm.runInContext(`
    raceViewState.sort = 'alpha'; character = { level: 1, class: 'wizard' }; currentPageIndex = 1; renderPage();
    JSON.stringify(Array.from(document.querySelectorAll('.race-card__name')).map(node => node.textContent.replace(/\\u00ad/g, '')));
  `, context));
  assert.ok(names.length > 10);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'ru')));
});

test('sticky panels reserve the measured action bar height', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const props = {}, observers = [];
  dom.document.documentElement = { style: { setProperty: (name, value) => { props[name] = value; } } };
  context.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.targets = []; observers.push(this); }
    observe(target) { this.targets.push(target); }
    disconnect() { this.targets = []; }
  };
  vm.runInContext(`character = { level: 1, class: 'barbarian', race: 'gith', race_sub: 'githyanki' }; currentPageIndex = 1; renderPage();`, context);
  const bar = dom.root.querySelector('.wizard-actions');
  const observer = observers.at(-1);
  assert.deepEqual(observer.targets, [bar]);
  assert.equal(dom.root.querySelector('.wizard-next').getAttribute('aria-label'), 'Далее: Предыстория');
  bar.getBoundingClientRect = () => ({ height: 74.2 });
  observer.callback();
  assert.equal(props['--actions-height'], '75px');

  fillWizard(context);
  vm.runInContext(`currentPageIndex = config.pages.length; renderPage();`, context);
  assert.deepEqual(observer.targets, []);
  assert.equal(props['--actions-height'], '0px');
});

test('loads release flow and renders all 13 classes including fighter', async () => {
  const config = readConfig();
  const dom = createDOM();
  loadScript(dom, config);
  await flush();

  assert.equal(dom.root.querySelector('h1').textContent, 'Мастер персонажа');
  assert.equal(dom.root.querySelector('h2').textContent, 'Выберите класс');
  const grid = dom.root.querySelector('.choice-grid--class');
  assert.ok(grid, 'class grid exists');
  const labels = grid.querySelectorAll('.choice-card__label').map(node => node.textContent);
  assert.equal(labels.length, 13);
  assert.ok(labels.includes('Воин'));
  assert.equal(dom.root.querySelector('.progress-track').getAttribute('aria-valuenow'), '14');
});

test('race validation requires a subrace and all active extra fields', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const missingSubrace = vm.runInContext(`
    character = { level: 1, race: 'elf' };
    currentPageIndex = config.pages.findIndex(page => page.id === 'race');
    validateCurrentPage();
  `, context);
  assert.ok(missingSubrace.some(error => error.id === 'race_sub'));

  const missingHighElfChoices = vm.runInContext(`
    character.race_sub = 'high_elf';
    validateCurrentPage();
  `, context);
  assert.ok(missingHighElfChoices.some(error => error.id === 'high_elf_cantrip'));
  assert.ok(!missingHighElfChoices.some(error => error.id === 'high_elf_language'), 'language choice is deferred to final step');
});

test('popup renders every nested field and rejects duplicate choices', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const racePage = config.pages.find(page => page.id === 'race');
  const kenku = racePage.options.find(option => option.value === 'kenku');
  const field = kenku.additionalFields[0];
  const container = dom.document.createElement('div');
  const result = dom.document.createElement('p');
  const opener = dom.document.createElement('button');
  vm.runInContext(`character = { level: 1, race: 'kenku' };`, context);
  context.openPopup(field, result, opener);

  let dialog = dom.document.body.querySelector('.modal-dialog');
  assert.ok(dialog, 'dialog opens');
  const groups = dialog.querySelectorAll('.form-field--radio');
  assert.equal(groups.length, 2, 'both nested skill fields render');

  const firstSkills = groups[0].querySelectorAll('input');
  const secondSkills = groups[1].querySelectorAll('input');
  firstSkills[0].checked = true;
  firstSkills[0].dispatchEvent({ type: 'change' });
  secondSkills[0].checked = true;
  secondSkills[0].dispatchEvent({ type: 'change' });
  dialog.querySelector('.primary-button').click();
  assert.ok(dom.document.body.querySelector('.modal-dialog'), 'dialog stays open for duplicate skills');
  assert.equal(dialog.querySelector('.modal-error').hidden, false);

  secondSkills[1].checked = true;
  secondSkills[1].dispatchEvent({ type: 'change' });
  dialog.querySelector('.primary-button').click();
  assert.ok(dom.document.body.querySelector('.modal-dialog') === null, 'dialog closes after valid choices');
});

test('changing subrace and race clears stale conditional data', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const afterSubraceClear = vm.runInContext(`
    character = {
      level: 1,
      race: 'elf',
      race_sub: 'high_elf',
      high_elf_cantrip: 'fire-bolt',
      high_elf_language: 'high_elf_lang_dwarf'
    };
    clearSubraceAdditionalFields(getSelectedRace());
    ({ ...character });
  `, context);
  assert.equal(afterSubraceClear.high_elf_cantrip, undefined);
  assert.equal(afterSubraceClear.high_elf_language, undefined);

  const afterRaceClear = vm.runInContext(`
    character.kenku_skill_1 = 'kenku_skill_1_acrobatics';
    character.kenku_skill_2 = 'kenku_skill_2_deception';
    character.abilityBonusPlan = 'two_one';
    character.abilityBonusChoices = { slot_0: 'strength' };
    clearAllRaceSpecificData();
    ({ ...character });
  `, context);
  assert.equal(afterRaceClear.kenku_skill_1, undefined);
  assert.equal(afterRaceClear.kenku_skill_2, undefined);
  assert.equal(afterRaceClear.race_sub, undefined);
  assert.equal(afterRaceClear.abilityBonusPlan, undefined);
  assert.equal(afterRaceClear.abilityBonusChoices, undefined);
});

test('fixed race and subrace bonuses are included in totals', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const result = vm.runInContext(`
    character = {
      level: 1,
      race: 'dwarf',
      race_sub: 'mountain-dwarf',
      abilities: { strength: 15, constitution: 14 }
    };
    ({ bonuses: getRacialAbilityBonuses(), strength: getFinalAbilityValue('strength'), constitution: getFinalAbilityValue('constitution') });
  `, context);
  assert.equal(result.bonuses.strength, 2);
  assert.equal(result.bonuses.constitution, 2);
  assert.equal(result.strength, 17);
  assert.equal(result.constitution, 16);
});

test('chosen race bonuses are required, distinct and included in totals', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const result = vm.runInContext(`
    character = {
      level: 1,
      race: 'half-elf',
      abilities: { strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 }
    };
    const page = config.pages.find(item => item.id === 'abilities');
    const missing = getAbilitiesValidationMessage(page);
    character.abilityBonusChoices = { slot_0: 'strength', slot_1: 'strength' };
    const duplicate = getAbilitiesValidationMessage(page);
    character.abilityBonusChoices = { slot_0: 'charisma', slot_1: 'wisdom' };
    const fixedAgain = getAbilitiesValidationMessage(page);
    character.abilityBonusChoices = { slot_0: 'strength', slot_1: 'wisdom' };
    const valid = getAbilitiesValidationMessage(page);
    ({ missing, duplicate, fixedAgain, valid, bonuses: getRacialAbilityBonuses(), strength: getFinalAbilityValue('strength'), charisma: getFinalAbilityValue('charisma') });
  `, context);
  assert.match(result.missing, /расовых бонусов/);
  assert.match(result.duplicate, /разные допустимые/);
  assert.match(result.fixedAgain, /разные допустимые/);
  assert.equal(result.valid, '');
  assert.equal(result.bonuses.charisma, 2);
  assert.equal(result.bonuses.strength, 1);
  assert.equal(result.bonuses.wisdom, 1);
  assert.equal(result.strength, 16);
  assert.equal(result.charisma, 10);
});

test('flexible races require a bonus plan and render live totals', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const messages = vm.runInContext(`
    character = {
      level: 1,
      race: 'autognome',
      abilities: { strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 }
    };
    const page = config.pages.find(item => item.id === 'abilities');
    const withoutPlan = getAbilitiesValidationMessage(page);
    character.abilityBonusPlan = 'two_one';
    const withoutChoices = getAbilitiesValidationMessage(page);
    character.abilityBonusChoices = { slot_0: 'intelligence', slot_1: 'constitution' };
    const valid = getAbilitiesValidationMessage(page);
    currentPageIndex = config.pages.findIndex(item => item.id === 'abilities');
    renderPage();
    ({ withoutPlan, withoutChoices, valid });
  `, context);
  assert.match(messages.withoutPlan, /схему расовых бонусов/);
  assert.match(messages.withoutChoices, /расовых бонусов/);
  assert.equal(messages.valid, '');
  assert.ok(dom.root.querySelector('.racial-bonuses'));
  const totals = dom.root.querySelectorAll('.ability-total').map(node => node.textContent);
  assert.deepEqual(totals, ['15', '14', '14', '14', '10', '8']);
});

test('every configured race has an ability bonus rule', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const configured = config.pages.find(page => page.id === 'race').options.map(option => option.value).sort();
  const supported = JSON.parse(vm.runInContext(`JSON.stringify(Object.keys(CharacterRules.RACES).sort())`, context));
  assert.deepEqual(supported, configured);
});

test('a complete basic character passes every release step', async () => {
  const config = readConfig();
  const dom = createDOM();
  const context = loadScript(dom, config);
  await flush();

  const errorsByPage = vm.runInContext(`
    character = {
      level: 1,
      class: 'fighter',
      race: 'dwarf',
      race_sub: 'mountain-dwarf',
      background: 'soldier',
      abilities: {
        strength: 15,
        dexterity: 13,
        constitution: 14,
        intelligence: 8,
        wisdom: 10,
        charisma: 12
      },
      name: 'Бринн'
    };
    for (let pass = 0; pass < 5; pass++) {
      CreationOptions.getChoices(character, getCreationContext()).forEach(choice => {
        if (!character[choice.id]) character[choice.id] = choice.count > 1 ? choice.options.slice(0, choice.count).map(o => o.value) : choice.options[0].value;
      });
    }
    character.proficiencyChoices = {};
    for (let pass = 0; pass < 3; pass++) {
      const profs = getResolvedProficiencies();
      const seen = new Set(profs.fixed.map(g => g.type + ':' + g.id));
      profs.slots.forEach(slot => {
        const value = slot.options.find(id => !seen.has(CharacterRules.optionType(slot.type, id) + ':' + id));
        if (value) { character.proficiencyChoices[slot.id] = value; seen.add(CharacterRules.optionType(slot.type, value) + ':' + value); }
      });
    }
    Object.fromEntries(config.pages.map((page, index) => {
      currentPageIndex = index;
      return [page.id, validateCurrentPage()];
    }));
  `, context);
  Object.entries(errorsByPage).forEach(([pageId, errors]) => {
    assert.equal(errors.length, 0, `${pageId} should be valid`);
  });
});

test('configuration links, assets and option values are release-safe', () => {
  const config = readConfig();
  assert.equal(config.meta.edition, 'D&D 5e 2014');
  assert.deepEqual(config.flow, ['class', 'race', 'background', 'abilities', 'mechanics', 'general', 'proficiencies']);

  const classPage = config.pages.find(page => page.id === 'class');
  const classes = classPage.elements.find(element => element.id === 'class').options;
  assert.equal(classes.length, 13);
  assert.ok(classes.some(option => option.value === 'fighter'));

  const backgroundPage = config.pages.find(page => page.id === 'background');
  assert.equal(backgroundPage.options.length, 14);

  const seenImages = new Set();
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.image) {
      const imagePath = path.join(projectRoot, node.image);
      assert.ok(fs.existsSync(imagePath), `missing image ${node.image}`);
      seenImages.add(node.image);
    }
    if (node.link) assert.match(node.link, /^https:\/\/(?:[a-z0-9-]+\.)?dnd\.su\//i);
    for (const key of ['options', 'elements', 'additionalFields', 'suboptions']) {
      const children = node[key] || [];
      if (key === 'options') {
        const values = children.map(option => String(option.value));
        assert.equal(new Set(values).size, values.length, `duplicate option values near ${node.id || node.label}`);
      }
      children.forEach(walk);
    }
  };
  config.pages.forEach(walk);
  assert.ok(seenImages.size >= 63);

  const elf = config.pages.find(page => page.id === 'race').options.find(option => option.value === 'elf');
  const highElf = elf.suboptions.find(option => option.value === 'high_elf');
  const cantrips = highElf.additionalFields[0].additionalFields[0].options;
  assert.ok(cantrips.some(option => option.value === 'blade-ward'));
});


test('advancement UI restores a legacy draft, resumes/cancels and commits each level once with export agreement', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();
  fillWizard(context,{class:'fighter',race:'dwarf',race_sub:'hill-dwarf',background:'soldier',name:'CODEX QA legacy',creation_style:'defense',creation_worn_armor:'chain-mail',creation_shield_equipped:'yes'});
  vm.runInContext("currentPageIndex=config.pages.length;saveDraft('result');restoreDraft();renderPage();",context);
  const original=JSON.parse(vm.runInContext('JSON.stringify(character)',context));
  const click=text=>{const button=dom.root.querySelectorAll('button').find(b=>b.textContent===text);assert.ok(button,text);assert.equal(button.disabled,false,text);button.click();};
  click('Повысить до 2-го уровня');click('Далее →');
  vm.runInContext('restoreDraft();renderPage();',context);
  assert.ok(dom.root.textContent.includes('шаг 2 из 5'));
  click('Отменить повышение');assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(character)',context)),original);
  click('Повысить до 2-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  vm.runInContext('restoreDraft();renderPage();',context);assert.equal(vm.runInContext('character.level',context),2);
  click('Повысить до 3-го уровня');click('Далее →');click('Далее →');
  const subclass=dom.root.querySelectorAll('button').find(button=>button.getAttribute('data-focus-key')==='subclass:champion');assert.ok(subclass);subclass.click();
  click('Далее →');click('Далее →');click('Применить повышение');
  const result=JSON.parse(vm.runInContext('JSON.stringify({character,stats:getDerivedCharacter(),native:getExportData()})',context));
  assert.equal(result.character.level,3);assert.equal(result.stats.hp,34);assert.equal(result.stats.ac,19);assert.equal(result.character.advancement.entries.length,2);
  for(const key of Object.keys(original))if(key!=='level')assert.deepEqual(result.character[key],original[key]);
  const native=JSON.parse(result.native[0].data);assert.equal(native.info.level.value,3);assert.equal(native.vitality['hp-max'].value,result.stats.hp);assert.equal(native.vitality['hp-dice-current'].value,3);
  const pick=key=>{const card=dom.root.querySelectorAll('button').find(button=>button.getAttribute('data-focus-key')===key);assert.ok(card,key);card.click();};
  click('Повысить до 4-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus2');pick('asi_ability:strength');click('Далее →');click('Далее →');click('Применить повышение');
  click('Повысить до 5-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const fifth=JSON.parse(vm.runInContext('JSON.stringify({character,stats:getDerivedCharacter(),native:getExportData()})',context));
  assert.equal(fifth.character.level,5);assert.equal(fifth.character.advancement.entries.length,4);assert.equal(fifth.stats.abilities.strength,result.stats.abilities.strength+2);
  const sheet=JSON.parse(fifth.native[0].data);assert.equal(sheet.info.level.value,5);assert.equal(sheet.vitality['hp-max'].value,fifth.stats.hp);assert.equal(sheet.vitality['hp-dice-current'].value,5);
  // A fighter's second Ability Score Improvement comes at class level 6.
  click('Повысить до 6-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus2');pick('asi_ability:strength');click('Далее →');click('Далее →');click('Применить повышение');
  const sixth=JSON.parse(vm.runInContext('JSON.stringify({character,stats:getDerivedCharacter(),native:getExportData()})',context));
  assert.equal(sixth.character.level,6);assert.equal(sixth.character.advancement.entries.length,5);assert.equal(sixth.stats.abilities.strength,Math.min(20,fifth.stats.abilities.strength+2));
  assert.equal(JSON.parse(sixth.native[0].data).info.level.value,6);
  click('Повысить до 7-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const seventh=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(seventh.character.level,7);assert.equal(seventh.character.advancement.entries.length,6);assert.equal(JSON.parse(seventh.native[0].data).info.level.value,7);
  // A fighter's third Ability Score Improvement comes at class level 8.
  click('Повысить до 8-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus1x2');pick('asi_ability:constitution');pick('asi_ability:wisdom');click('Далее →');click('Далее →');click('Применить повышение');
  const eighth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(eighth.character.level,8);assert.equal(eighth.character.advancement.entries.length,7);assert.equal(JSON.parse(eighth.native[0].data).info.level.value,8);
  click('Повысить до 9-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const ninth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(ninth.character.level,9);assert.equal(ninth.character.advancement.entries.length,8);assert.equal(JSON.parse(ninth.native[0].data).info.level.value,9);assert.equal(JSON.parse(ninth.native[0].data).proficiency,4);
  click('Повысить до 10-го уровня');click('Далее →');click('Далее →');pick('style_10:dueling');click('Далее →');click('Далее →');click('Применить повышение');
  const tenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(tenth.character.level,10);assert.equal(tenth.character.advancement.entries.length,9);assert.equal(JSON.parse(tenth.native[0].data).info.level.value,10);
  click('Повысить до 11-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const eleventh=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(eleventh.character.level,11);assert.equal(eleventh.character.advancement.entries.length,10);assert.equal(JSON.parse(eleventh.native[0].data).info.level.value,11);
  // A fighter's fourth Ability Score Improvement comes at class level 12, below the limit of the engine.
  click('Повысить до 12-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus1x2');pick('asi_ability:constitution');pick('asi_ability:wisdom');click('Далее →');click('Далее →');click('Применить повышение');
  const twelfth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(twelfth.character.level,12);assert.equal(twelfth.character.advancement.entries.length,11);assert.equal(JSON.parse(twelfth.native[0].data).info.level.value,12);
  click('Повысить до 13-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const thirteenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(thirteenth.character.level,13);assert.equal(thirteenth.character.advancement.entries.length,12);assert.equal(JSON.parse(thirteenth.native[0].data).info.level.value,13);
  // A fighter's fifth Ability Score Improvement comes at class level 14.
  click('Повысить до 14-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus1x2');pick('asi_ability:constitution');pick('asi_ability:wisdom');click('Далее →');click('Далее →');click('Применить повышение');
  const fourteenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(fourteenth.character.level,14);assert.equal(fourteenth.character.advancement.entries.length,13);assert.equal(JSON.parse(fourteenth.native[0].data).info.level.value,14);
  click('Повысить до 15-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const fifteenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(fifteenth.character.level,15);assert.equal(fifteenth.character.advancement.entries.length,14);assert.equal(JSON.parse(fifteenth.native[0].data).info.level.value,15);
  // A fighter's sixth Ability Score Improvement comes at class level 16.
  click('Повысить до 16-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus1x2');pick('asi_ability:intelligence');pick('asi_ability:charisma');click('Далее →');click('Далее →');click('Применить повышение');
  const sixteenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(sixteenth.character.level,16);assert.equal(sixteenth.character.advancement.entries.length,15);assert.equal(JSON.parse(sixteenth.native[0].data).info.level.value,16);
  // Level 17 brings a fighter nothing to choose.
  click('Повысить до 17-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const seventeenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(seventeenth.character.level,17);assert.equal(seventeenth.character.advancement.entries.length,16);assert.equal(JSON.parse(seventeenth.native[0].data).info.level.value,17);
  // Level 18 brings a champion a feature and nothing to choose.
  click('Повысить до 18-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const eighteenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(eighteenth.character.level,18);assert.equal(eighteenth.character.advancement.entries.length,17);assert.equal(JSON.parse(eighteenth.native[0].data).info.level.value,18);
  // Level 19 is the champion's last ability score improvement here.
  click('Повысить до 19-го уровня');click('Далее →');click('Далее →');pick('asi_mode:plus1x2');pick('asi_ability:intelligence');pick('asi_ability:wisdom');click('Далее →');click('Далее →');click('Применить повышение');
  const nineteenth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(nineteenth.character.level,19);assert.equal(nineteenth.character.advancement.entries.length,18);assert.equal(JSON.parse(nineteenth.native[0].data).info.level.value,19);
  // Level 20 is the last one: the champion chooses nothing there.
  click('Повысить до 20-го уровня');click('Далее →');click('Далее →');click('Далее →');click('Далее →');click('Применить повышение');
  const twentieth=JSON.parse(vm.runInContext('JSON.stringify({character,native:getExportData()})',context));
  assert.equal(twentieth.character.level,20);assert.equal(twentieth.character.advancement.entries.length,19);assert.equal(JSON.parse(twentieth.native[0].data).info.level.value,20);
  assert.ok(!dom.root.textContent.includes('Повысить до 21-го уровня'));assert.ok(dom.root.textContent.includes('это предел персонажа'));
  click('← Вернуться к редактированию');assert.ok(dom.document.getElementById('progression-reset-dialog'));click('Оставить героя');assert.equal(vm.runInContext('character.level',context),20);
  click('← Вернуться к редактированию');click('Сбросить прокачку и продолжить');assert.equal(vm.runInContext('character.level',context),1);assert.equal(vm.runInContext('character.name',context),original.name);
});

test('malformed pending drafts can be cancelled and corrupt ledgers block export with no added HP', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'fighter'});
  const baseline=vm.runInContext('getDerivedCharacter().hp',context);
  vm.runInContext('currentPageIndex=config.pages.length;character.pendingAdvancement={version:1,choices:null};renderPage();',context);
  assert.ok(dom.root.textContent.includes('Повреждён черновик повышения'));
  dom.root.querySelectorAll('button').find(b=>b.textContent==='Отменить повышение').click();
  assert.equal(vm.runInContext('character.level',context),1);
  vm.runInContext("const p=LevelUpRules.begin(character,getAdvancementContext());character=LevelUpRules.commit(character,p,getAdvancementContext());character.advancement.entries.push(p);character.level=3;renderPage();",context);
  assert.equal(vm.runInContext('getDerivedCharacter().hp',context),baseline);assert.throws(()=>vm.runInContext('getExportData()',context));
  assert.ok(dom.root.querySelectorAll('button').find(b=>b.textContent==='Копировать JSON').disabled);
});
test('a falsey advancement ledger still asks to reset before editing and the reset unblocks export', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'fighter'});
  vm.runInContext('currentPageIndex=config.pages.length;character.advancement=null;renderPage();',context);
  const click=text=>{const button=dom.root.querySelectorAll('button').find(b=>b.textContent===text);assert.ok(button,text);button.click();};
  click('← Вернуться к редактированию');
  assert.ok(dom.document.getElementById('progression-reset-dialog'));
  click('Сбросить прокачку и продолжить');
  assert.equal(vm.runInContext("Object.hasOwn(character,'advancement')",context),false);
  assert.equal(vm.runInContext('character.level',context),1);
  vm.runInContext('currentPageIndex=config.pages.length;renderPage();',context);
  assert.doesNotThrow(()=>vm.runInContext('getExportData()',context));
  assert.equal(dom.root.querySelectorAll('button').find(b=>b.textContent==='Копировать JSON').disabled,false);
});
test('both final sheets show exact resource maxima and recovery; Chain spell survives sheet and export', async () => {
  for (const [cls,branch,lastLevel] of [['fighter',null,2],['bard',null,2],['warlock',null,3],['fighter','cavalier',3],['barbarian','wild-magic',3],['cleric','light',1],['cleric','tempest',1],['cleric','grave',1],['warlock','archfey',1],['wizard',null,3],['sorcerer','wild',1],['artificer','battle-smith',3],['artificer','armorer',3],['bard','creation',3],['fighter','psi-warrior',3],['rogue','soulknife',3],['warlock','talisman',3],['druid','shepherd',2],['druid','shepherd',3],['druid','dreams',3],['fighter','rune-knight',3],['artificer','artillerist',3],['bard','swords',3],['wizard','illusion',2],['rogue','thief',2],['rogue','thief',3],['druid','spores',2],['druid','spores',3],['fighter','arcane-archer',3],['ranger','drakewarden',3],['ranger','beast-master',3],['druid','wildfire',2],['druid','wildfire',3],['druid','moon',2],['druid','moon',3],['monk','open-hand',3],['paladin',null,2],['paladin','devotion',3],['fighter','echo-knight',3],['sorcerer','wild',2],['sorcerer','wild',3],['bard','spirits',3],['artificer','alchemist',3],['rogue','swashbuckler',3]]) {
    const dom=createDOM(),context=loadScript(dom,readConfig());await flush();
    const overrides={class:cls};if(cls==='cleric')overrides.creation_domain=branch;if(cls==='warlock'&&branch)overrides.creation_patron=branch;if(cls==='sorcerer'&&branch)overrides.creation_origin=branch;
    if(cls==='artificer')overrides.abilities={strength:8,dexterity:10,constitution:14,intelligence:15,wisdom:13,charisma:12};fillWizard(context,overrides);
    vm.runInContext(`
      for(let pass=0;pass<5;pass++)for(const g of CreationOptions.getChoices(character,getCreationContext())){const chosen=[].concat(character[g.id]||[]);if(chosen.length!==g.count||chosen.some(id=>!g.options.some(o=>o.value===id)))character[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(x=>x.value);}
      for(let level=2;level<=${lastLevel};level++){
        const p=LevelUpRules.begin(character,getAdvancementContext());
        if(level===3&&'${cls}'==='warlock')p.choices.pact=${JSON.stringify(branch==='talisman'?'talisman':'chain')};
        if('${cls}'!=='warlock'&&LevelUpRules.subclasses(character.class).some(s=>s.id===${JSON.stringify(branch)}&&s.level===level))p.choices.subclass=${JSON.stringify(branch)};
        for(let pass=0;pass<10;pass++)for(const g of LevelUpRules.getChoices(character,p,getAdvancementContext()))if(!p.choices[g.id])p.choices[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(x=>x.value);
        character=LevelUpRules.commit(character,p,getAdvancementContext());
      }
      const left=document.createElement('div'),right=document.createElement('aside');
      renderMechanicalSummary(left);renderCharacterSheet(right,getStepStates());
      sheetProbe={left:left.textContent,right:right.textContent,extras:getCreationExtras(),export:getExportData()};
    `,context);
    const result=JSON.parse(vm.runInContext('JSON.stringify(sheetProbe)',context));
    if(cls==='wizard'){const recovery=result.extras.features.find(f=>f.name==='Магическое восстановление').description;assert.ok(recovery.includes('суммарного круга до '+Math.ceil(lastLevel/2)));assert.ok(result.left.includes(recovery));}
    if(cls==='artificer'&&branch==='battle-smith'){const magic=result.extras.attacks.find(a=>a.id==='light-crossbow-battle-ready');assert.ok(magic);assert.ok(result.left.includes(magic.label));assert.equal(result.extras.attacks.length,new Set(result.extras.attacks.map(a=>a.id)).size);}
    if(cls==='artificer'&&branch==='armorer'){for(const attack of result.extras.attacks.filter(a=>a.armorerWeapon)){assert.ok(result.left.includes(attack.label));assert.ok(JSON.parse(result.export[0].data).weaponsList.some(w=>w.name.value===attack.label&&w.dmg.value===attack.damage));}}
    for(const name of ['Тотемный дух','Бальзам Летнего двора','Резчик рун','Непоколебимая метка','Мистическая пушка','Росчерк клинка','Улучшенная малая иллюзия','Скрытая атака','Дикий всплеск','Стальной защитник','Симбиотическая сущность','Драконий спутник','Спутник следопыта','Призыв духа дикого огня','Техника открытой ладони','Наложение рук','Проявление эха','Гибкое колдовство','Истории из-за пределов','Экспериментальный эликсир','Частица потенциала','Удалой нахал','Дикий облик']){const f=result.extras.features.find(f=>f.name===name);if(f){assert.ok(result.left.includes(f.description),name+': sheet');f.description.split('\n').forEach(line=>assert.ok(JSON.stringify(JSON.parse(result.export[0].data).text.traits).includes(line),name+': export'));}}
    if(cls==='fighter'&&branch==='arcane-archer'){const spell=result.extras.spells.find(s=>s.limitExempt);assert.equal(spell.ability,'intelligence');const label=spell.label+' · Интеллект';assert.ok(result.left.slice(result.left.indexOf('Заклинания и заговоры')).includes(label));assert.ok(result.right.slice(result.right.indexOf('Заговоры')).includes(label));assert.equal(JSON.parse(result.export[0].data).spellsInfo.abilities[context.LssExport.SPELL_IDS[spell.id]],'int');}
    if(cls==='warlock'&&!branch){
      const spell=result.extras.spells.find(x=>x.id==='find-familiar');assert.ok(spell&&spell.ability==='charisma');assert.ok(result.left.includes(spell.label));assert.ok(result.right.includes(spell.label));assert.ok(result.export[0].spells.slotless.includes(context.LssExport.SPELL_IDS['find-familiar']));
    } else {
      for(const r of result.extras.resources){const text=`${r.name}: максимум ${r.max}; ${r.recovery||`восстановление после ${r.rest==='short-rest'?'короткого или долгого':'долгого'} отдыха`}.`;assert.ok(result.left.includes(text),cls+':left:'+r.id);assert.ok(result.right.includes(text),cls+':right:'+r.id);}
    }
  }
});

test('advancement spell cards keep filtered selections removable and do not mutate the committed hero', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'wizard'});
  vm.runInContext("currentPageIndex=config.pages.length;character.pendingAdvancement=LevelUpRules.begin(character,getAdvancementContext());character.pendingAdvancement.step=3;renderPage();",context);
  const snapshot=vm.runInContext('JSON.stringify({...character,pendingAdvancement:undefined})',context);
  const choice=dom.root.querySelectorAll('button').find(button=>button.getAttribute('data-focus-key')?.startsWith('book_add:'));
  assert.ok(choice);const focus=choice.getAttribute('data-focus-key'),value=focus.slice('book_add:'.length);choice.click();
  assert.equal(vm.runInContext('JSON.stringify({...character,pendingAdvancement:undefined})',context),snapshot);
  assert.equal(dom.document.activeElement.getAttribute('data-focus-key'),focus);
  const search=dom.document.getElementById('field-book_add').querySelector('input');assert.ok(search);search.value='нет такого заклинания';search.dispatchEvent({type:'input'});
  const clear=dom.root.querySelectorAll('button').find(button=>button.getAttribute('data-focus-key')===`clear:book_add:${value}`);assert.ok(clear);assert.equal(clear.hidden,false);clear.click();
  assert.equal(dom.document.activeElement.type,'search');
  assert.equal(vm.runInContext('character.pendingAdvancement.choices.book_add.length',context),0);
  assert.equal(vm.runInContext('JSON.stringify({...character,pendingAdvancement:undefined})',context),snapshot);
});

test('version-one pending advancement resumes on its original decision step and remains cancellable', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'fighter'});
  vm.runInContext("currentPageIndex=config.pages.length;character.pendingAdvancement={...LevelUpRules.begin(character,getAdvancementContext()),version:1,step:1};delete character.pendingAdvancement.classId;renderPage();",context);
  assert.ok(dom.root.textContent.includes('шаг 3 из 5'));assert.ok(dom.root.textContent.includes('Умения и владения'));
  vm.runInContext("saveDraft('result');restoreDraft();renderPage();",context);assert.ok(dom.root.textContent.includes('шаг 3 из 5'));
  dom.root.querySelectorAll('button').find(button=>button.textContent==='Отменить повышение').click();assert.equal(vm.runInContext('character.level',context),1);assert.equal(vm.runInContext('character.pendingAdvancement',context),undefined);
});

test('choosing own HP roll leaves the result empty, focuses the input and blocks commit until a real roll is typed', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'fighter'});
  vm.runInContext("currentPageIndex=config.pages.length;startAdvancement();character.pendingAdvancement.step=1;renderPage();",context);
  const before=vm.runInContext('getDerivedCharacter().hp',context);
  dom.root.querySelectorAll('button').find(button=>button.getAttribute('data-focus-key')==='advancement-hp:roll').click();
  assert.equal(vm.runInContext('character.pendingAdvancement.hp.mode',context),'roll');
  assert.equal(vm.runInContext('character.pendingAdvancement.hp.value',context),null);
  const input=dom.root.querySelector('#advancement-hp-roll');assert.ok(input);assert.equal(input.value,'');assert.equal(dom.document.activeElement,input);
  const field=dom.root.querySelector('.advancement-hp');assert.ok(field.textContent.includes('Введите целый бросок от 1 до 10.'));assert.ok(!/NaN|null|undefined/.test(field.textContent));
  assert.ok(!/NaN|null|undefined/.test(dom.root.querySelector('.advancement-sheet').textContent));
  assert.ok(JSON.parse(vm.runInContext('JSON.stringify(LevelUpRules.transition(character,character.pendingAdvancement,getAdvancementContext()).errors)',context)).some(e=>e.field==='hp'));
  assert.equal(vm.runInContext('LevelUpRules.hpGain(character,character.pendingAdvancement,getAdvancementContext()).gain>=1',context),true);
  vm.runInContext("character.pendingAdvancement.step=4;renderPage();",context);
  assert.equal(dom.root.querySelectorAll('button').find(button=>button.textContent==='Применить повышение').disabled,true);
  assert.equal(vm.runInContext('getDerivedCharacter().hp',context),before);
  vm.runInContext("character.pendingAdvancement.step=1;renderPage();",context);
  const typed=dom.root.querySelector('#advancement-hp-roll');typed.value='7';typed.dispatchEvent({type:'input'});
  assert.equal(vm.runInContext('character.pendingAdvancement.hp.value',context),7);
  assert.ok(!JSON.parse(vm.runInContext('JSON.stringify(LevelUpRules.transition(character,character.pendingAdvancement,getAdvancementContext()).errors)',context)).some(e=>e.field==='hp'));
});

test('multiclass advancement selects class, explains +7 HP and renders independent magic in preview and result', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'wizard',abilities:{strength:13,dexterity:13,constitution:14,intelligence:14,wisdom:13,charisma:14}});
  vm.runInContext("currentPageIndex=config.pages.length;startAdvancement();",context);
  const classButton=dom.root.querySelectorAll('button').find(button=>button.getAttribute('data-focus-key')==='advancement-class:warlock');assert.ok(classButton);assert.equal(classButton.disabled,false);classButton.click();
  assert.equal(vm.runInContext('character.pendingAdvancement.classId',context),'warlock');
  dom.root.querySelectorAll('button').find(button=>button.textContent==='Далее →').click();
  assert.ok(dom.root.textContent.includes('Среднее: +7 хитов'));assert.ok(dom.root.textContent.includes('5 кость + (+2) ТЕЛ = +7 хитов'));
  const before=vm.runInContext('getDerivedCharacter().hp',context);
  vm.runInContext(`
    const p=character.pendingAdvancement;
    for(let pass=0;pass<10;pass++)for(const g of LevelUpRules.getChoices(character,p,getAdvancementContext()))if(!p.choices[g.id])p.choices[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(x=>x.value);
    p.step=4;renderPage();
  `,context);
  assert.ok(dom.root.textContent.includes('Волшебник 1 / Колдун 1'));
  const sheet=dom.root.querySelector('.advancement-sheet');assert.ok(sheet);assert.ok(sheet.textContent.includes('Предпросмотр повышения'));assert.ok(sheet.textContent.includes('Магия · Волшебник 1'));assert.ok(sheet.textContent.includes('Магия · Колдун 1'));assert.ok(sheet.textContent.includes('договор, короткий отдых'));assert.ok(sheet.textContent.includes('1к6 + 1к8'));
  assert.equal(vm.runInContext('character.level',context),1);assert.equal(vm.runInContext('getDerivedCharacter().hp',context),before);
  const commit=dom.root.querySelectorAll('button').find(button=>button.textContent==='Применить повышение');assert.equal(commit.disabled,false);commit.click();
  assert.equal(vm.runInContext('getDerivedCharacter().hp',context),before+7);assert.ok(dom.root.textContent.includes('Волшебник 1 / Колдун 1'));
});

test('advancement confirmation preserves daily and conditional resource recovery',async()=>{
 for(const overrides of [{class:'wizard'},{class:'sorcerer',creation_origin:'wild'},{class:'sorcerer',creation_origin:'shadow'}]){
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,overrides);
  vm.runInContext(`for(let pass=0;pass<5;pass++)for(const g of CreationOptions.getChoices(character,getCreationContext())){const chosen=[].concat(character[g.id]||[]);if(chosen.length!==g.count||chosen.some(id=>!g.options.some(o=>o.value===id)))character[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(x=>x.value);}currentPageIndex=config.pages.length;startAdvancement();const p=character.pendingAdvancement;for(let pass=0;pass<10;pass++)for(const g of LevelUpRules.getChoices(character,p,getAdvancementContext())){const held=[].concat(p.choices[g.id]||[]),rest=g.options.map(x=>x.value).filter(id=>!held.includes(id));if(held.length<g.count)p.choices[g.id]=g.count===1?g.options[0].value:[...held,...rest.slice(0,g.count-held.length)];}p.step=4;renderPage();resourceProbe=getCreationExtras().resources.filter(r=>r.recovery);`,context);
  const resources=JSON.parse(vm.runInContext('JSON.stringify(resourceProbe)',context));assert.equal(resources.length,1);for(const r of resources)assert.ok(dom.root.textContent.includes(`${r.name}: ${r.max}, ${r.recovery}`));assert.equal(vm.runInContext('character.level',context),1);
 }
});


test('Knowledge creation picker permits trained skills but blocks duplicate expertise choices', async()=>{
 const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'cleric',creation_domain:'knowledge',background:'sage'});
 vm.runInContext("delete character.proficiencyChoices['creation:knowledge-skill:0'];delete character.proficiencyChoices['creation:knowledge-skill:1'];currentPageIndex=config.pages.findIndex(p=>p.id==='proficiencies');renderPage();",context);
 const chip=(slot,id)=>dom.document.getElementById('field-creation:knowledge-skill:'+slot).parentNode.querySelector(`[data-value="${id}"]`);
 assert.ok(chip(0,'arcana'));for(const id of ['arcana','history'])assert.equal(chip(0,id).disabled,false);
 chip(0,'arcana').click();
 assert.equal(chip(1,'arcana').disabled,true);assert.equal(chip(1,'history').disabled,false);chip(1,'history').click();
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(getResolvedProficiencies().errors)',context)),[]);assert.ok(vm.runInContext("getResolvedProficiencies().expertise.includes('arcana')&&getResolvedProficiencies().expertise.includes('history')",context));
});

test('PR26 round eleven: advancement effect filters show verified damage and honest unknown categories', async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,groupId,damageIds,unknown] of [['wizard','book_add',['scorching-ray','shatter'],'mirror-image'],['druid','prepared',['moonbeam'],'barkskin']]){
  const c=H.advance(H.create(cls)),dom=createDOM(),context=loadScript(dom,readConfig());await flush();
  vm.runInContext(`character=${JSON.stringify(c)};character.pendingAdvancement=LevelUpRules.begin(character,getAdvancementContext());character.pendingAdvancement.step=3;currentPageIndex=config.pages.length;renderPage();`,context);
  const field=dom.document.getElementById('field-'+groupId);assert.ok(field);const chips=field.querySelectorAll('button').filter(b=>b.getAttribute('data-kind')),chip=id=>chips.find(b=>b.getAttribute('data-kind')===id),card=id=>field.querySelector(`[data-choice-option="${groupId}:${id}"]`).parentNode;
  assert.ok(chip('damage'));assert.ok(chip('unknown'));assert.ok(chip('unknown').textContent.includes('Без категории'));chip('damage').click();for(const id of damageIds)assert.equal(card(id).hidden,false,id);assert.equal(card(unknown).hidden,true);
  const visibleDamage=field.querySelectorAll('.spell-card').filter(c=>!c.hidden);assert.equal(Number(chip('damage').querySelector('em').textContent),visibleDamage.length);chip('unknown').click();assert.equal(card(unknown).hidden,false);for(const id of damageIds)assert.equal(card(id).hidden,true);
  chip('all').click();for(const id of [...damageIds,unknown])assert.equal(card(id).hidden,false);const search=field.querySelector('input');search.value=context.LevelUpRules.label(unknown);search.dispatchEvent({type:'input'});assert.equal(card(unknown).hidden,false);for(const id of damageIds)assert.equal(card(id).hidden,true);
 }
});

test('PR26 round thirteen: optional TCE cards reveal choices and commit their rules to sheet and export',async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,id,name] of [['barbarian','variant_primal-knowledge','Первобытное знание'],['rogue','variant_steady-aim','Точное прицеливание']]){
  const c=H.advance(H.create(cls,null,{abilities:{strength:15,dexterity:14,constitution:13,intelligence:12,wisdom:10,charisma:8}})),dom=createDOM(),context=loadScript(dom,readConfig());await flush();
  vm.runInContext(`character=${JSON.stringify(c)};character.pendingAdvancement=LevelUpRules.begin(character,getAdvancementContext());const p=character.pendingAdvancement;p.choices.subclass='${cls==='rogue'?'thief':'berserker'}';for(let pass=0;pass<10;pass++)for(const g of LevelUpRules.getChoices(character,p,getAdvancementContext()))if(g.id!=='${id}'&&!p.choices[g.id])p.choices[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(x=>x.value);p.step=2;currentPageIndex=config.pages.length;renderPage();`,context);
  const choose=value=>{const button=dom.root.querySelector(`[data-focus-key="${id}:${value}"]`);assert.ok(button);button.click();};assert.ok(dom.document.getElementById('field-primal_skill') === null);choose('yes');
  if(cls==='barbarian'){assert.ok(dom.document.getElementById('field-primal_skill'));const group=JSON.parse(vm.runInContext("JSON.stringify(LevelUpRules.getChoices(character,character.pendingAdvancement,getAdvancementContext()).find(g=>g.id==='primal_skill'))",context));const select=()=>dom.root.querySelector(`[data-focus-key="primal_skill:${group.options[0].value}"]`).click();select();choose('no');assert.ok(dom.document.getElementById('field-primal_skill') === null);assert.equal(vm.runInContext('character.pendingAdvancement.choices.primal_skill',context),undefined);choose('yes');select();}
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(LevelUpRules.transition(character,character.pendingAdvancement,getAdvancementContext()).errors)',context)),[],cls+': pending errors');
  vm.runInContext('character.pendingAdvancement.step=4;renderPage();',context);assert.equal(vm.runInContext('character.level',context),2);assert.ok(dom.root.textContent.includes(name));const commit=dom.root.querySelectorAll('button').find(b=>b.textContent==='Применить повышение');assert.equal(commit.disabled,false);commit.click();assert.equal(vm.runInContext('character.level',context),3);assert.ok(dom.root.textContent.includes(name));assert.ok(vm.runInContext(`JSON.parse(getExportData()[0].data).text.traits.value.data.content.some(p=>p.content?.some(t=>t.text?.includes('${name}')))`,context));
 }
});

test('PR26 round fifteen: invalid restored creation blocks pending advancement until repaired', async()=>{
 for(const field of ['creation_weapon','background']){
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'fighter',abilityBonusChoices:{}});
  vm.runInContext("currentPageIndex=config.pages.length;renderPage();startAdvancement();character.pendingAdvancement.step=1;",context);
  const pending=vm.runInContext('JSON.stringify(character.pendingAdvancement)',context),saved=vm.runInContext(`JSON.stringify(character.${field})`,context);
  vm.runInContext(`delete character.${field};saveDraft('result');`,context);
  for(let reload=0;reload<2;reload++){
   vm.runInContext('restoreDraft();renderPage();',context);
   assert.ok(vm.runInContext('currentPageIndex<config.pages.length',context));assert.ok(dom.root.querySelector('.wizard-next'));
   assert.ok(!dom.root.textContent.includes('Применить повышение'));assert.equal(vm.runInContext('JSON.stringify(character.pendingAdvancement)',context),pending);
   assert.equal(vm.runInContext('character.level',context),1);assert.throws(()=>context.getExportData(),/не завершён|выборы изменились/);
   vm.runInContext('saveDraft();',context);
  }
  vm.runInContext(`character.${field}=${saved};renderPage();`,context);
  for(let step=0;step<10&&vm.runInContext('currentPageIndex<config.pages.length',context);step++)dom.root.querySelector('.wizard-next').click();
  assert.ok(dom.root.textContent.includes('шаг 2 из 5'));assert.equal(vm.runInContext('JSON.stringify(character.pendingAdvancement)',context),pending);
  vm.runInContext("character.pendingAdvancement.step=4;renderPage();",context);
  const commit=dom.root.querySelectorAll('button').find(b=>b.textContent==='Применить повышение');assert.ok(commit);assert.equal(commit.disabled,false);commit.click();
  assert.equal(vm.runInContext('character.level',context),2);assert.equal(vm.runInContext('character.advancement.entries.length',context),1);
  vm.runInContext('restoreDraft();renderPage();',context);assert.equal(vm.runInContext('character.level',context),2);assert.equal(vm.runInContext('character.pendingAdvancement',context),undefined);
  assert.equal(JSON.parse(context.getExportData()[0].data).info.level.value,2);
 }
});


function legacyRoundSixteen(c,version){
 const hero=JSON.parse(JSON.stringify(c)),foundation=JSON.stringify(Object.fromEntries(Object.keys(hero).filter(k=>['class','race','race_sub','background','abilities','abilityBonusChoices','proficiencyChoices','human_feature'].includes(k)||k.startsWith('creation_')||k.startsWith('race_')).sort().map(k=>[k,hero[k]])));
 if(hero.advancement){hero.advancement.version=version;for(const p of hero.advancement.entries){p.version=version;p.foundation=foundation;if(version===1)delete p.classId;}}
 if(hero.pendingAdvancement){hero.pendingAdvancement.version=version;hero.pendingAdvancement.foundation=foundation;if(version===1)delete hero.pendingAdvancement.classId;}
 return hero;
}
function storeRoundSixteen(dom,hero){dom.window.localStorage.setItem('dnd-character-draft-v2',JSON.stringify({version:3,edition:readConfig().meta.edition,pageId:'result',character:hero}));}

test('PR26 round sixteen: real final sheet retains ordinary and conditional pact attacks with native CHA export',async()=>{
 const H=require('./fixtures/characters'),c=H.advance(H.advance(H.create('warlock','hexblade',{creation_weapon:'greatclub',abilityMethod:'manual'})),null,{pact:'blade'}),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();
 assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);const e=H.extras(c),pact=e.attacks.find(a=>a.id==='greatclub-pact-hex'),ordinary=e.attacks.find(a=>a.id==='greatclub');assert.ok(dom.root.textContent.includes(pact.label));assert.ok(dom.root.textContent.includes(pact.notes[0]));assert.ok(dom.root.textContent.includes(ordinary.label));const data=JSON.parse(context.getExportData()[0].data);assert.ok(data.weaponsList.some(w=>w.name.value===pact.label&&w.ability==='cha'));assert.ok(data.weaponsList.some(w=>w.name.value===ordinary.label&&w.ability==='str'));
});

test('PR26 round sixteen: legacy v1/v2 drafts migrate once before editing and resume or export with original HP',async()=>{
 const H=require('./fixtures/characters'),second=H.advance(H.create('fighter',null,{race:'elf',race_sub:'high_elf',high_elf_cantrip:'fire-bolt',abilityMethod:'manual'}));
 for(const version of [1,2])for(const pending of [true,false]){
  const c=pending?{...second,pendingAdvancement:{...H.fill(second,require('../levelup-rules').begin(second,H.context(second)),{subclass:'champion'}),step:3}}:H.advance(second,'champion'),old=legacyRoundSixteen(c,version),dom=createDOM();storeRoundSixteen(dom,old);let writes=0;const write=dom.window.localStorage.setItem;dom.window.localStorage.setItem=(...args)=>{writes++;return write(...args);};const context=loadScript(dom,readConfig());await flush();
  assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);const stored=JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character;assert.ok(stored.advancement.entries.every(p=>p.foundation.startsWith('foundation:v2:')));assert.equal(writes,pending?1:2);assert.equal(vm.runInContext('getDerivedCharacter().hp',context),H.stats(c).hp);assert.equal(vm.runInContext('character.level',context),c.level);assert.equal(JSON.parse(context.getExportData()[0].data).info.level.value,c.level);
  if(pending){assert.deepEqual({...stored.pendingAdvancement,foundation:old.pendingAdvancement.foundation},old.pendingAdvancement);assert.ok(dom.root.textContent.includes('шаг '+(version===1?5:4)+' из 5'));vm.runInContext('character.pendingAdvancement.step=4;renderPage();',context);const commit=dom.root.querySelectorAll('button').find(b=>b.textContent==='Применить повышение');assert.ok(commit);assert.equal(commit.disabled,false);commit.click();assert.equal(vm.runInContext('character.level',context),3);}
  const committed=vm.runInContext('JSON.stringify(character.advancement)',context);vm.runInContext('restoreDraft();renderPage();',context);assert.equal(vm.runInContext('JSON.stringify(character.advancement)',context),committed);
  vm.runInContext("character.high_elf_cantrip='light';saveDraft('result');restoreDraft();renderPage();",context);assert.ok(vm.runInContext("LevelUpRules.inspect(character,getAdvancementContext()).errors.some(e=>e.field==='foundation')",context));assert.equal(vm.runInContext('getCreationExtras().effectiveLevel',context),1);assert.throws(()=>context.getExportData(),/выборы изменились/);
 }
});

test('PR26 round sixteen: migration persists before invalid creation routing and never blesses later edits',async()=>{
 const H=require('./fixtures/characters'),second=H.advance(H.create('fighter',null,{race:'elf',race_sub:'high_elf',high_elf_cantrip:'fire-bolt',abilityMethod:'manual'})),c={...second,pendingAdvancement:{...H.fill(second,require('../levelup-rules').begin(second,H.context(second)),{subclass:'champion'}),step:2}};delete c.name;const old=legacyRoundSixteen(c,2),dom=createDOM();storeRoundSixteen(dom,old);const context=loadScript(dom,readConfig());await flush();
 assert.ok(vm.runInContext('currentPageIndex<config.pages.length',context));const saved=JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character;assert.ok(saved.advancement.entries[0].foundation.startsWith('foundation:v2:'));assert.equal(saved.pendingAdvancement.step,2);assert.equal(vm.runInContext('getDerivedCharacter().hp',context),H.stats(second).hp);
 vm.runInContext("character.high_elf_cantrip='light';saveDraft();restoreDraft();renderPage();",context);assert.equal(vm.runInContext('character.advancement.entries[0].foundation',context),saved.advancement.entries[0].foundation);assert.throws(()=>context.getExportData(),/выборы изменились/);
});

test('PR26 round sixteen: unavailable storage keeps migrated hero and partial or corrupt pending remains repairable',async()=>{
 const H=require('./fixtures/characters'),L=require('../levelup-rules'),second=H.advance(H.create('fighter',null,{abilityMethod:'manual'}));
 for(const mode of ['quota','roll','corrupt']){
  const c={...second,pendingAdvancement:{...H.fill(second,L.begin(second,H.context(second)),{subclass:'champion'}),step:1}},old=legacyRoundSixteen(c,2);if(mode==='roll')old.pendingAdvancement.hp={mode:'roll',value:null};if(mode==='corrupt')old.pendingAdvancement={version:2,foundation:'broken',choices:null};
  const dom=createDOM();storeRoundSixteen(dom,old);if(mode==='quota')dom.window.localStorage.setItem=()=>{throw new Error('QuotaExceededError');};const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('character.name',context),second.name);assert.equal(vm.runInContext('character.level',context),2);assert.equal(vm.runInContext('getDerivedCharacter().hp',context),H.stats(second).hp);assert.ok(vm.runInContext("character.advancement.entries[0].foundation.startsWith('foundation:v2:')",context));assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(LevelUpRules.inspect(character,getAdvancementContext()).errors)',context)),[]);
  if(mode==='roll'){assert.equal(vm.runInContext('character.pendingAdvancement.hp.value',context),null);vm.runInContext('character.pendingAdvancement.hp.value=5;character.pendingAdvancement.step=4;renderPage();',context);const commit=dom.root.querySelectorAll('button').find(b=>b.textContent==='Применить повышение');assert.equal(commit.disabled,false);commit.click();assert.equal(vm.runInContext('character.level',context),3);}
  else{vm.runInContext('cancelAdvancement();',context);assert.equal(vm.runInContext('character.pendingAdvancement',context),undefined);assert.equal(JSON.parse(context.getExportData()[0].data).info.level.value,2);}
 }
});

test('PR26 round sixteen: mismatching historical foundation and corrupt ledger stay blocked after reload',async()=>{
 const H=require('./fixtures/characters'),second=H.advance(H.create('fighter',null,{abilityMethod:'manual'}));
 for(const corrupt of [false,true]){const old=legacyRoundSixteen(second,2);if(corrupt)old.advancement={version:2,entries:null};else old.creation_style='defense';const dom=createDOM();storeRoundSixteen(dom,old);const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('character.level',context),2);assert.equal(vm.runInContext('getCreationExtras().effectiveLevel',context),1);assert.throws(()=>context.getExportData(),corrupt?/Повреждён/:/выборы изменились/);const before=vm.runInContext('JSON.stringify(character.advancement)',context);vm.runInContext("saveDraft('result');restoreDraft();renderPage();",context);assert.equal(vm.runInContext('JSON.stringify(character.advancement)',context),before);assert.throws(()=>context.getExportData(),corrupt?/Повреждён/:/выборы изменились/);}
});


test('PR26 round sixteen: first-level legacy pending signatures bind once and protect all new mechanical fields',async()=>{
 const H=require('./fixtures/characters'),L=require('../levelup-rules');
 for(const version of [1,2])for(const [field,overrides,value] of [['high_elf_cantrip',{race:'elf',race_sub:'high_elf',high_elf_cantrip:'fire-bolt'},'light'],['astral_elf_astral_fire',{race:'astral-elf',astral_elf_astral_fire:'light',abilityBonusPlan:'two_one',abilityBonusChoices:{slot_0:'strength',slot_1:'dexterity'}},'sacred-flame'],['abilityBonusPlan',{race:'astral-elf',astral_elf_astral_fire:'light',abilityBonusPlan:'two_one',abilityBonusChoices:{slot_0:'strength',slot_1:'dexterity'}},'three_ones']]){
  const first=H.create('fighter',null,{abilityMethod:'manual',...overrides}),c={...first,pendingAdvancement:{...H.fill(first,L.begin(first,H.context(first))),step:1}},old=legacyRoundSixteen(c,version),dom=createDOM();storeRoundSixteen(dom,old);const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('character.level',context),1);assert.equal(vm.runInContext('character.advancement',context),undefined);const stored=JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character;assert.ok(stored.pendingAdvancement.foundation.startsWith('foundation:v2:'));assert.equal(stored.pendingAdvancement.step,1);assert.equal(JSON.parse(context.getExportData()[0].data).info.level.value,1);
  vm.runInContext(`character[${JSON.stringify(field)}]=${JSON.stringify(value)};saveDraft('result');restoreDraft();renderPage();`,context);assert.equal(vm.runInContext('character.pendingAdvancement.foundation',context),stored.pendingAdvancement.foundation);assert.ok(vm.runInContext("LevelUpRules.transition(character,character.pendingAdvancement,getAdvancementContext()).errors.some(e=>e.field==='foundation')",context));assert.throws(()=>context.getExportData(),/выборы изменились/);assert.equal(vm.runInContext('getCreationExtras().effectiveLevel',context),1);
  vm.runInContext(`character[${JSON.stringify(field)}]=${JSON.stringify(first[field])};cancelAdvancement();`,context);assert.equal(JSON.parse(context.getExportData()[0].data).info.level.value,1);
 }
});


test('PR26 round sixteen review fixes: improved summoned melee and ranged numbers reach the actual sheet and native export',async()=>{
 const H=require('./fixtures/characters');
 for(const weapon of ['greatclub','shortbow']){
  const second=H.advance(H.create('warlock','hexblade',{creation_weapon:weapon,abilityMethod:'manual',abilities:{strength:14,dexterity:14,constitution:14,intelligence:10,wisdom:10,charisma:16}})),c=H.advance(second,null,{pact:'blade',invocation_remove:'armor-of-shadows',invocation_add:'improved-pact-weapon'}),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();
  const e=H.extras(c),pact=e.attacks.find(a=>a.id===weapon+'-pact-hex'),ordinary=e.attacks.find(a=>a.id===weapon);assert.ok(dom.root.textContent.includes(pact.label+': +6 к попаданию, '+pact.damage+' урона'));assert.ok(dom.root.textContent.includes(ordinary.label+': +4 к попаданию, '+ordinary.damage+' урона'));assert.equal(pact.damage,(weapon==='greatclub'?'1d8':'1d6')+'+4');const data=JSON.parse(context.getExportData()[0].data),native=data.weaponsList.find(w=>w.name.value===pact.label);assert.equal(native.dmg.value,pact.damage);assert.equal(native.ability,'cha');assert.ok(data.bonuses.some(b=>b.target==='weapon.'+native.id+'.attack'&&b.expr==='1'));
 }
});

test('PR26 round sixteen review fixes: failed initial migration shows unsaved across rerenders and recovers after save',async()=>{
 const H=require('./fixtures/characters'),L=require('../levelup-rules'),second=H.advance(H.create('fighter',null,{abilityMethod:'manual'})),c={...second,pendingAdvancement:{...H.fill(second,L.begin(second,H.context(second)),{subclass:'champion'}),step:1}},dom=createDOM();storeRoundSixteen(dom,legacyRoundSixteen(c,2));const write=dom.window.localStorage.setItem;dom.window.localStorage.setItem=()=>{throw new Error('QuotaExceededError');};const context=loadScript(dom,readConfig());await flush();
 const indicator=()=>dom.root.querySelector('.save-indicator');for(let render=0;render<3;render++){assert.ok(dom.root.querySelector('.advancement-sheet'));assert.equal(indicator().textContent,'Автосохранение недоступно');assert.equal(indicator().classList.contains('is-off'),true);assert.equal(vm.runInContext('character.level',context),2);assert.equal(vm.runInContext('getDerivedCharacter().hp',context),H.stats(second).hp);assert.equal(vm.runInContext('character.name',context),second.name);vm.runInContext('renderPage();',context);}
 dom.window.localStorage.setItem=write;vm.runInContext("saveDraft('result');",context);assert.equal(indicator().textContent,'Черновик сохранён');assert.equal(indicator().classList.contains('is-off'),false);vm.runInContext('renderPage();',context);assert.equal(indicator().textContent,'Черновик сохранён');assert.equal(indicator().classList.contains('is-off'),false);const saved=JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character;assert.equal(saved.level,2);assert.ok(saved.advancement.entries[0].foundation.startsWith('foundation:v2:'));assert.deepEqual(saved.pendingAdvancement.choices,c.pendingAdvancement.choices);
});

test('PR26 round seventeen: seven conditional descriptions reach the actual final sheet at legal levels',async()=>{
 const H=require('./fixtures/characters'),cases=[['wizard','graviturgy','Изменение плотности'],['wizard','enchantment','Гипнотический взгляд'],['wizard','transmutation','Малая алхимия'],['paladin','vengeance','Изгнание врага'],['barbarian','storm-herald','Аура бури'],['barbarian','berserker','Чувство опасности'],['bard','lore','Песнь отдыха (к6)']];
 for(const [cls,branch,name] of cases){
  const first=H.create(cls,null,{abilityMethod:'manual'}),second=H.advance(first,cls==='wizard'?branch:null),third=H.advance(second,cls==='wizard'?null:branch),positive=cls==='paladin'||name==='Аура бури'?[third]:[second,third];
  if(cls==='wizard'||cls==='bard')positive.push(H.enter(second,'fighter'));
  if(name==='Аура бури')for(const storm_environment of ['sea','tundra'])positive.push(H.advance(second,'storm-herald',{storm_environment}));
  const negative=[first];if(cls==='paladin'||name==='Аура бури')negative.push(second);
  if(!['Чувство опасности','Песнь отдыха (к6)'].includes(name))negative.push(H.advance(H.advance(H.create(cls,null,{abilityMethod:'manual'}),cls==='wizard'?'evocation':null),cls==='paladin'?'devotion':cls==='barbarian'?'zealot':null));
  for(const c of [...positive,...negative]){
   const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);
   const profiles=H.extras(c).features.filter(f=>f.name===name),data=JSON.parse(context.getExportData()[0].data);assert.equal(profiles.length,positive.includes(c)?1:0,name);
   if(profiles.length){assert.ok(dom.root.textContent.includes(profiles[0].description),name+': actual sheet');assert.ok(JSON.stringify(data.text.traits).includes(profiles[0].description),name+': native LSS');}
   else{assert.ok(!dom.root.textContent.includes(name));assert.ok(!JSON.stringify(data.text.traits).includes(name));}
   assert.equal(JSON.stringify(c),before);
  }
 }
});

test('PR26 round seventeen: Homunculus final sheet and native LSS preserve class scaling and hero ownership',async()=>{
 const H=require('./fixtures/characters'),infusions=['homunculus-servant','enhanced-weapon','repeating-shot','returning-weapon'],none=['enhanced-defense',...infusions.slice(1)],cases=[];
 for(const intelligence of [10,16,20]){
  const first=H.create('artificer',null,{abilityMethod:'manual',race:'gnome',race_sub:'rock-gnome',abilities:{strength:16,dexterity:16,constitution:16,intelligence:intelligence-2,wisdom:16,charisma:16}}),second=H.advance(first,null,{infusions}),plain=H.advance(first,null,{infusions:none});
  cases.push([second,plain,2,intelligence]);
  for(const subclass of ['alchemist','armorer','artillerist','battle-smith'])cases.push([H.advance(second,subclass),H.advance(plain,subclass),3,intelligence]);
  if(intelligence===16){
   cases.push([first,first,0,intelligence],[plain,plain,0,intelligence]);
   cases.push([H.advance(second,'alchemist',{infusion_remove:'homunculus-servant',infusion_add:'enhanced-defense'}),H.advance(plain,'alchemist'),0,intelligence]);
   cases.push([H.advance(plain,'alchemist',{infusion_remove:'enhanced-defense',infusion_add:'homunculus-servant'}),H.advance(plain,'alchemist'),3,intelligence]);
   cases.push([H.enter(second,'fighter'),H.enter(plain,'fighter'),2,intelligence],[H.enter(first,'fighter'),H.enter(first,'fighter'),0,intelligence]);
  }
 }
 const fighter=H.create('fighter',null,{abilityMethod:'manual'}),one=H.enter(fighter,'artificer');cases.push([one,one,0,16],[H.enter(one,'artificer',{infusions}),H.enter(one,'artificer',{infusions:none}),2,16]);
 for(const [c,plain,classLevel,intelligence] of cases){
  const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);
  const profile=H.extras(c).features.find(f=>f.name==='Слуга-гомункул'),data=JSON.parse(context.getExportData()[0].data),nativePlain=JSON.parse(require('../lss-export').buildLssExport(plain,{},H.stats(plain),H.extras(plain))[0].data);
  if(classLevel){
   assert.ok(profile);assert.equal(dom.root.textContent.split(profile.description).length-1,1);assert.ok(profile.description.includes('Хиты '+(1+Math.floor((intelligence-10)/2)+classLevel)+' ('));assert.ok(profile.description.includes('кости хитов '+classLevel+'к4'));assert.ok(profile.description.includes('бонус атаки +'+(2+Math.floor((intelligence-10)/2))));
   for(const line of profile.description.split('\n'))assert.ok(JSON.stringify(data.text.traits).includes(line));
  }else{assert.equal(profile,undefined);assert.ok(!dom.root.textContent.includes('Слуга-гомункул'));assert.ok(!JSON.stringify(data.text.traits).includes('Слуга-гомункул'));}
  assert.deepEqual(data.weaponsList,nativePlain.weaponsList);assert.deepEqual(data.saves,nativePlain.saves);assert.deepEqual(data.vitality,nativePlain.vitality);assert.ok(!JSON.stringify(data.text.attacks).includes('Силовой удар'));
  assert.equal(vm.runInContext('getDerivedCharacter().hp',context),H.stats(plain).hp);assert.equal(vm.runInContext('getDerivedCharacter().ac',context),H.stats(plain).ac);assert.equal(vm.runInContext('getDerivedCharacter().speed',context),H.stats(plain).speed);assert.equal(JSON.stringify(c),before);
 }
});

test('PR26 round eighteen: actual sheet and native LSS retain one-handed pact and ordinary attacks',async()=>{
 const H=require('./fixtures/characters');
 for(const patron of ['hexblade','fiend'])for(const creation_weapon of ['dagger','handaxe','quarterstaff','greatclub','shortbow','light-crossbow']){
  const second=H.advance(H.create('warlock',patron,{creation_weapon,abilityMethod:'manual',abilities:{strength:14,dexterity:14,constitution:14,intelligence:14,wisdom:14,charisma:16}})),plain=H.advance(second,null,{pact:'blade'}),c=H.advance(second,null,{pact:'blade',invocation_remove:'armor-of-shadows',invocation_add:'improved-pact-weapon'}),before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();
  assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);const e=H.extras(c),data=JSON.parse(context.getExportData()[0].data),pact=e.attacks.find(a=>a.id===creation_weapon+(patron==='hexblade'?'-pact-hex':'-pact')),ordinary=e.attacks.find(a=>a.id===creation_weapon);assert.ok(pact,patron+': '+creation_weapon);
  assert.deepEqual(ordinary,H.extras(plain).attacks.find(a=>a.id===creation_weapon));assert.ok(dom.root.textContent.includes(pact.label+': +'+pact.attackBonus+' к попаданию, '+pact.damage+' урона'));assert.ok(dom.root.textContent.includes(pact.notes[0]));assert.ok(dom.root.textContent.includes(ordinary.label+': +'+ordinary.attackBonus+' к попаданию, '+ordinary.damage+' урона'));
  const native=data.weaponsList.filter(w=>w.name.value===pact.label);assert.equal(native.length,1);assert.equal(native[0].ability,patron==='hexblade'?'cha':pact.ability==='strength'?'str':'dex');assert.equal(native[0].dmg.value,pact.damage);assert.equal(native[0].isProf,true);assert.ok(data.bonuses.some(b=>b.target==='weapon.'+native[0].id+'.attack'&&b.expr==='1'));
  if(creation_weapon==='dagger'&&patron==='hexblade'){assert.equal(pact.attackBonus,6);assert.equal(pact.damage,'1d4+4');const hex=e.attacks.find(a=>a.id==='dagger-hex');assert.ok(dom.root.textContent.includes(hex.label));assert.deepEqual(hex,H.extras(plain).attacks.find(a=>a.id===hex.id));}
  assert.equal(JSON.stringify(c),before);assert.equal(vm.runInContext('JSON.stringify(character.advancement)',context),JSON.stringify(c.advancement));
 }
});

test('PR26 round eighteen: actual sheet and native LSS preserve class-sensitive warlock summaries once',async()=>{
 const H=require('./fixtures/characters');
 for(const [patron,name] of [['hexblade','Проклятие ведьмовского клинка'],['genie','Гнев гения'],['undead','Облик ужаса']])for(const genie of patron==='genie'?['dao','djinni','efreeti','marid']:['dao']){
  const first=H.create('warlock',patron,{abilityMethod:'manual',...(patron==='genie'?{creation_genie:genie}:{})}),second=H.advance(first),entry=H.enter(H.create('fighter',null,{abilityMethod:'manual'}),'warlock',{'warlock:creation_patron':patron,...(patron==='genie'?{'warlock:creation_genie':genie}:{})});
  for(const [c,level] of [[first,1],[second,2],[H.advance(second,null,{pact:'blade'}),3],[H.enter(first,'fighter'),1],[H.enter(second,'fighter'),2],[entry,1],[H.enter(entry,'warlock'),2]]){
   const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);
   const profiles=H.extras(c).features.filter(f=>f.name===name),data=JSON.parse(context.getExportData()[0].data);assert.equal(profiles.length,1);const text=profiles[0].description;assert.ok(dom.root.textContent.includes(text));assert.equal(JSON.stringify(data.text.traits).split(text).length-1,1);
   if(patron==='hexblade')assert.ok(text.includes('восстановите '+(level+H.stats(c).modifiers.charisma)+' хит'));
   if(patron==='genie')assert.ok(text.includes({dao:'дробящий',djinni:'звуком',efreeti:'огнём',marid:'холодом'}[genie]));
   if(patron==='undead'){assert.ok(text.includes('1к10 + '+level+' '+(level===1?'временный хит':level<=4?'временных хита':'временных хитов')));assert.ok(text.includes('Мудрости Сл '+(10+H.stats(c).modifiers.charisma)));}
   assert.equal(JSON.stringify(c),before);assert.equal(vm.runInContext('JSON.stringify(character.advancement)',context),JSON.stringify(c.advancement));
  }
 }
 const c=H.create('warlock','fiend',{abilityMethod:'manual'}),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();const text=dom.root.textContent+JSON.stringify(JSON.parse(context.getExportData()[0].data).text.traits);for(const name of ['Проклятие ведьмовского клинка','Гнев гения','Облик ужаса'])assert.ok(!text.includes(name));
});


test('PR26 round eighteen: legal thrown-style Hex Warrior remains on actual sheet and native LSS',async()=>{
 const H=require('./fixtures/characters'),first=H.create('fighter',null,{creation_style:'thrown-weapon-fighting',creation_secondary:'two-handaxes',abilityMethod:'manual'}),c=H.enter(first,'warlock',{'warlock:creation_patron':'hexblade'}),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);
 const hex=H.extras(c).attacks.find(a=>a.id==='handaxe-thrown-hex');assert.ok(hex);assert.equal(hex.damage,'1d6+5');assert.ok(dom.root.textContent.includes(hex.label+': +5 к попаданию, 1d6+5 урона'));const native=JSON.parse(context.getExportData()[0].data).weaponsList.find(w=>w.name.value===hex.label);assert.equal(native.ability,'cha');assert.equal(native.dmg.value,'1d6+5');
});


test('PR26 round nineteen: uncarried pact forms and barbarian proficiencies reach actual sheet and LSS',async()=>{
 const H=require('./fixtures/characters');
 for(const patron of ['fiend','hexblade'])for(const improved of [false,true]){
  const second=H.advance(H.create('warlock',patron,{abilityMethod:'manual'})),c=H.advance(second,null,{pact:'blade',...(improved?{invocation_remove:'armor-of-shadows',invocation_add:'improved-pact-weapon'}:{})}),before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();
  assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const e=H.extras(c),data=JSON.parse(ctx.getExportData()[0].data);assert.ok(!H.context(c).baseExtras.attacks.some(a=>a.id==='greatsword'||a.id==='longbow'));
  for(const id of ['greatsword','rapier','quarterstaff','longsword','shortbow','longbow','light-crossbow','heavy-crossbow']){
   const pact=e.attacks.find(a=>a.id===id+(patron==='hexblade'?'-pact-hex':'-pact')),present=['greatsword','rapier','quarterstaff','longsword'].includes(id)||improved;assert.equal(!!pact,present);
   if(present){assert.ok(dom.root.textContent.includes(pact.label+': +'+pact.attackBonus+' к попаданию, '+pact.damage+' урона'));assert.ok(dom.root.textContent.includes(pact.notes[0]));const native=data.weaponsList.find(w=>w.name.value===pact.label);assert.equal(native.dmg.value,pact.damage);assert.equal(native.isProf,true);if(['quarterstaff','longsword'].includes(id)){const note='Двумя руками: '+(id==='quarterstaff'?'1d8':'1d10')+'.';assert.ok(dom.root.textContent.includes(pact.label+': +'+pact.attackBonus+' к попаданию, '+pact.damage+' урона. '+pact.notes.join(' ')));assert.ok(native.notes.value.includes(note));}}
  }
  assert.equal(JSON.stringify(c),before);
 }
 for(const cls of ['wizard','barbarian']){
  const first=H.create(cls,null,{abilityMethod:'manual'}),c=H.enter(first,cls==='wizard'?'barbarian':'wizard'),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);
  const prof=JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.prof);assert.match(prof,/Щиты/);assert.ok(dom.root.textContent.includes('Щиты'));
  for(const name of ['Лёгкие доспехи','Средние доспехи']){assert.equal(prof.includes(name),cls==='barbarian');assert.equal(dom.root.textContent.includes(name),cls==='barbarian');}
 }
 const c=H.advance(H.advance(H.create('barbarian',null,{abilityMethod:'manual'})),'wild-magic'),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();
 const rule='Вам — 1к12 временных хитов.';assert.ok(dom.root.textContent.includes(rule));assert.ok(JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits).includes(rule));
});


test('PR26 round twenty: source-verified feature conditions reach actual sheet and export',async()=>{
 const H=require('./fixtures/characters'),cases=[['barbarian','berserker','Ярость','не атаковали враждебное существо и не получали урон'],['warlock','undying','Среди мёртвых','24 часа'],['druid','spores','Симбиотическая сущность','Преимущества действуют 10 минут'],['wizard','divination','Предзнаменование','до броска'],['rogue','soulknife','Психический шёпот','1 мили']];
 for(const [cls,branch,name,condition] of cases){const first=H.create(cls,cls==='warlock'?branch:null,{abilityMethod:'manual'}),second=H.advance(first,['druid','wizard'].includes(cls)?branch:null),third=H.advance(second,['barbarian','rogue'].includes(cls)?branch:null),heroes=[third];if(cls!=='rogue')heroes.push(second,H.enter(second,'fighter'));
  for(const c of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const f=H.extras(c).features.find(f=>f.name===name);assert.ok(f);assert.ok(f.description.includes(condition));assert.ok(dom.root.textContent.includes(f.description));assert.equal(JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits).split(f.description).length-1,1);assert.equal(JSON.stringify(c),before);}
 }
 const c=H.advance(H.create('paladin',null,{abilityMethod:'manual',creation_weapon:'longbow',creation_shield_weapon:'greatsword'}),null,{style:'great-weapon-fighting'}),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();const data=JSON.parse(ctx.getExportData()[0].data),attacks=H.extras(c).attacks;
 for(const id of ['longbow','greatsword']){const attack=attacks.find(a=>a.id===id),native=data.weaponsList.find(w=>w.name.value===attack.label);assert.ok(dom.root.textContent.includes(attack.label+': +'+attack.attackBonus+' к попаданию, '+attack.damage+' урона'+(attack.notes.length?'. '+attack.notes.join(' '):'')));assert.equal(/переброс/.test(native.notes.value),id==='greatsword');}
});


test('PR26 round twenty-one: complete subclass timing and targets appear on actual saved sheet',async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,branch,name,condition] of [['barbarian','ancestral-guardian','Защитники предков','До начала вашего следующего хода'],['bard','glamour','Мантия вдохновения','модификатора Харизмы'],['bard','whispers','Психические клинки','один раз за раунд'],['warlock','fathomless','Щупальце глубин','до 30 футов'],['cleric','order','Голос власти','расходуя ячейку'],['paladin','redemption','Обличение жестокости','атака заклинанием']]){
  const first=H.create(cls,['warlock','cleric'].includes(cls)?branch:null,{abilityMethod:'manual'}),second=H.advance(first),third=H.advance(second,branch),heroes=[third];if(['warlock','cleric'].includes(cls))heroes.push(first,H.enter(second,'fighter'));
  for(const c of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const f=H.extras(c).features.find(f=>f.name===name);assert.ok(f.description.includes(condition));const section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания');assert.ok(section);assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);assert.equal(JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits).split(f.description).length-1,1);assert.equal(JSON.stringify(c),before);}
 }
});


test('PR26 round twenty-two: corrected limits and conditional recovery reach actual sheet and export',async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,branch,name,condition] of [['bard','glamour','Завораживающее представление','смотревших и слушавших всё выступление'],['bard','whispers','Слова ужаса','наедине с гуманоидом'],['cleric','life','Божественный канал: Сохранение жизни','Нежить и конструкты'],['cleric','trickery','Божественный канал: Двуличие','вы и двойник оба'],['sorcerer','shadow','Сила могилы','Только успешный спасбросок'],['sorcerer','aberrant-mind','Телепатическая речь','языке, который знает другой'],['paladin','watchers','Изгнание экстрапланарных','1 минуту или до получения урона']]){
  const first=H.create(cls,['cleric','sorcerer'].includes(cls)?branch:null,{abilityMethod:'manual'}),second=H.advance(first),third=H.advance(second,['bard','paladin'].includes(cls)?branch:null),heroes=[third];if(cls==='cleric')heroes.push(second,H.enter(second,'fighter'));if(cls==='sorcerer')heroes.push(first,H.enter(first,'fighter'));
  for(const c of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const e=H.extras(c),f=e.features.find(f=>f.name===name);assert.ok(f.description.includes(condition));const section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания');assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);const native=JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits);assert.equal(native.split(f.description).length-1,1);
   if(branch==='shadow'){const pool=e.resources.find(r=>r.id.endsWith('strength-of-the-grave'));assert.ok(dom.root.textContent.includes(pool.recovery));assert.ok(native.includes(pool.recovery));
    vm.runInContext("const left=document.createElement('div'),right=document.createElement('aside');renderMechanicalSummary(left);renderCharacterSheet(right,getStepStates());round22Sheets={left:left.textContent,right:right.textContent};",ctx);const sheets=JSON.parse(vm.runInContext('JSON.stringify(round22Sheets)',ctx));for(const text of Object.values(sheets))assert.ok(text.includes(pool.recovery));
   }
   assert.equal(JSON.stringify(c),before);
  }
 }
});


test('PR26 round twenty-three: complete Arcana, Scribes and all primal profiles reach persisted sheet and LSS once',async()=>{
 const H=require('./fixtures/characters'),heroes=[];
 for(const [cls,branch,name] of [['cleric','arcana','Божественный канал: Магическое ограждение'],['wizard','scribes','Пробуждённая книга заклинаний']]){const second=H.advance(H.create(cls,cls==='cleric'?branch:null,{abilityMethod:'manual'}),cls==='wizard'?branch:null);for(const c of [second,H.advance(second),H.enter(second,'fighter')])heroes.push([c,name]);}
 for(const companion of ['beast-of-land','beast-of-sea','beast-of-sky'])heroes.push([H.advance(H.advance(H.create('ranger',null,{abilityMethod:'manual'})),'beast-master',{companion_rules:'primal-companion',companion}),'Первобытный спутник']);
 for(const [c,name] of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const f=H.extras(c).features.find(f=>f.name===name),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания');assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);assert.equal(JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits).split(f.description).length-1,1);assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);}
});

test('PR26 round twenty-three: maneuver picker backtracking and secondary fighter cancellation preserve saved foundation',async()=>{
 const H=require('./fixtures/characters'),L=require('../levelup-rules'),c=H.create('wizard',null,{abilityMethod:'manual',abilityBonusChoices:{slot_0:'strength',slot_1:'constitution'},human_feature:'human_alt',creation_feat:'martial-adept',creation_maneuvers:['precision','rally']}),before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();
 vm.runInContext("currentPageIndex=config.pages.length;startAdvancement();character.pendingAdvancement=LevelUpRules.selectClass(character,character.pendingAdvancement,'fighter',getAdvancementContext());character.pendingAdvancement.choices['fighter:creation_style']='superior-technique';character.pendingAdvancement.step=2;renderPage();",ctx);
 const options=()=>JSON.parse(vm.runInContext("JSON.stringify(LevelUpRules.getChoices(character,character.pendingAdvancement,getAdvancementContext()).find(g=>g.id==='fighter:creation_superior_maneuver')?.options.map(o=>o.value)||null)",ctx));
 assert.ok(!options().some(id=>['precision-attack','rally'].includes(id)));const field=dom.document.getElementById('field-fighter:creation_superior_maneuver');assert.ok(field);assert.ok(!field.querySelectorAll('button').some(b=>b.getAttribute('data-focus-key')==='fighter:creation_superior_maneuver:precision-attack'));
 vm.runInContext("character.pendingAdvancement.choices['fighter:creation_style']='defense';renderPage();",ctx);assert.equal(options(),null);
 vm.runInContext("character.pendingAdvancement.choices['fighter:creation_style']='superior-technique';renderPage();",ctx);assert.ok(!options().includes('precision-attack'));
 vm.runInContext("character.pendingAdvancement.choices['fighter:creation_superior_maneuver']='precision-attack';renderPage();",ctx);
 const staleClear=dom.root.querySelectorAll('button').find(b=>b.getAttribute('data-focus-key')==='clear:fighter:creation_superior_maneuver:precision-attack');assert.ok(staleClear);staleClear.click();assert.equal(vm.runInContext("character.pendingAdvancement.choices['fighter:creation_superior_maneuver']",ctx),'');
 dom.root.querySelectorAll('button').find(b=>b.getAttribute('data-focus-key')==='fighter:creation_superior_maneuver:parry').click();assert.equal(vm.runInContext("character.pendingAdvancement.choices['fighter:creation_superior_maneuver']",ctx),'parry');
 dom.root.querySelectorAll('button').find(b=>b.textContent==='Отменить повышение').click();assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);
 const draft=H.fill(c,L.selectClass(c,L.begin(c,H.context(c)),'fighter',H.context(c)),{'fighter:creation_style':'superior-technique','fighter:creation_superior_maneuver':'parry'});
 vm.runInContext(`character.pendingAdvancement=${JSON.stringify({...draft,step:4})};renderPage();`,ctx);dom.root.querySelectorAll('button').find(b=>b.textContent==='Применить повышение').click();
 vm.runInContext("saveDraft('result');restoreDraft();renderPage();",ctx);assert.equal(vm.runInContext('character.level',ctx),2);assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(character.creation_maneuvers)',ctx)),['precision','rally']);assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(LevelUpRules.inspect(character,getAdvancementContext()).errors)',ctx)),[]);assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);assert.doesNotThrow(()=>ctx.getExportData());
});


test('PR26 round twenty-three: combined creation picker recomputes distinct choices after style backtracking',async()=>{
 const H=require('./fixtures/characters'),c=H.create('fighter',null,{abilityMethod:'manual',abilityBonusChoices:{slot_0:'strength',slot_1:'constitution'},human_feature:'human_alt',creation_feat:'martial-adept',creation_maneuvers:['precision','rally'],creation_style:'superior-technique',creation_superior_maneuver:'parry'}),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();
 assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);
 vm.runInContext("currentPageIndex=config.pages.findIndex(p=>p.id==='mechanics');renderPage();",ctx);
 const card=(id,value)=>dom.root.querySelectorAll('button').find(b=>b.getAttribute('data-choice-option')===id+':'+value);
 assert.equal(card('creation_superior_maneuver','precision-attack'),undefined);assert.equal(card('creation_maneuvers','parry'),undefined);
 assert.ok(card('creation_superior_maneuver','ambush'));card('creation_superior_maneuver','ambush').click();assert.ok(card('creation_maneuvers','parry'));
 card('creation_style','defense').click();assert.equal(card('creation_superior_maneuver','ambush'),undefined);assert.ok(card('creation_maneuvers','parry'));
 card('creation_style','superior-technique').click();assert.equal(card('creation_superior_maneuver','precision-attack'),undefined);card('creation_superior_maneuver','parry').click();assert.equal(card('creation_maneuvers','parry'),undefined);
 vm.runInContext("currentPageIndex=config.pages.length;saveDraft('result');restoreDraft();renderPage();",ctx);assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(character.creation_maneuvers)',ctx)),['precision','rally']);assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);assert.doesNotThrow(()=>ctx.getExportData());
});

test('PR26 round twenty-four: source-verified targeting and timing reach real saved sheets and LSS once',async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,branch,names] of [['cleric','light',['Изгнание нежити','Божественный канал: Сияние рассвета']],['cleric','order',['Изгнание нежити','Божественный канал: Требование порядка']],['wizard','chronurgy',['Хрональный сдвиг']],['wizard','conjuration',['Малый вызов']],['bard','valor',['Боевое вдохновение']],['paladin','vengeance',['Обет вражды']],['paladin','crown',['Вызов чемпиона','Переломить ход битвы']]]){
  const first=H.create(cls,cls==='cleric'?branch:null,{abilityMethod:'manual'}),second=H.advance(first,cls==='wizard'?branch:null),third=H.advance(second,['bard','paladin'].includes(cls)?branch:null),heroes=[third];if(['cleric','wizard'].includes(cls))heroes.push(second,H.enter(second,'fighter'));
  for(const c of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const e=H.extras(c),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания'),native=JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits);
   for(const name of names){const f=e.features.find(f=>f.name===name);assert.ok(f);assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);assert.equal(native.split(f.description).length-1,1);}
   assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);
  }
 }
});


test('PR26 round twenty-five: complete combat descriptions survive real saved-sheet loading and export once',async()=>{
 const H=require('./fixtures/characters'),heroes=[];
 for(const [cls,branch,name,choices] of [['monk','sun-soul','Луч солнечного света',{}],['monk','ascendant-dragon','Дыхание дракона',{}],['ranger','swarmkeeper','Собранный рой',{}],['fighter','battle-master','Боевые приёмы',{maneuvers:['sweeping-attack','rally','parry']}],['fighter','arcane-archer','Мистические выстрелы',{arcane_shots:['bursting-arrow','banishing-arrow']}]])heroes.push([H.advance(H.advance(H.create(cls,null,{abilityMethod:'manual'})),branch,choices),name]);
 const legacy={abilityMethod:'manual',abilityBonusChoices:{slot_0:'strength',slot_1:'constitution'},human_feature:'human_alt',creation_feat:'martial-adept',creation_maneuvers:['sweeping','rally']};heroes.push([H.create('wizard',null,legacy),'Черта: Воинский адепт'],[H.advance(H.advance(H.create('fighter',null,{...legacy,creation_style:'superior-technique',creation_superior_maneuver:'precision-attack'})),'battle-master',{maneuvers:['parry','trip-attack','disarming-attack']}),'Черта: Воинский адепт'],[H.create('fighter',null,{abilityMethod:'manual',creation_style:'superior-technique',creation_superior_maneuver:'sweeping-attack'}),'Превосходная техника'],[H.enter(H.create('wizard',null,{abilityMethod:'manual'}),'fighter',{'fighter:creation_style':'superior-technique','fighter:creation_superior_maneuver':'sweeping-attack'}),'Превосходная техника']);
 for(const [c,name] of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const e=H.extras(c),f=e.features.find(f=>f.name===name),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания'),data=JSON.parse(ctx.getExportData()[0].data);assert.ok(f);assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);assert.equal(JSON.stringify(data.text.traits).split(f.description).length-1,1);
  if(name==='Луч солнечного света'){const bolt=e.attacks.find(a=>a.id==='radiant-sun-bolt');assert.ok(dom.root.textContent.includes(bolt.notes[0]));const native=data.weaponsList.filter(w=>w.name.value===bolt.label);assert.equal(native.length,1);assert.equal(native[0].notes.value,bolt.notes[0]);assert.equal(native[0].dmg.value,bolt.damage);assert.equal(native[0].ability,'dex');}
  assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);assert.equal(JSON.stringify(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character),before);
 }
});


test('PR26 round twenty-five: saved bard and multiclass native skill totals agree with visible skill rows',async()=>{
 const H=require('./fixtures/characters'),R=require('../rules'),bard=H.create('bard',null,{abilityMethod:'manual'}),bard2=H.advance(bard),fighter=H.create('fighter',null,{abilityMethod:'manual'}),fighter1bard1=H.enter(fighter,'bard');
 for(const c of [bard,bard2,H.advance(bard2,'valor'),H.enter(bard2,'fighter'),H.enter(fighter1bard1,'bard'),H.enter(H.advance(fighter),'bard'),fighter]){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const stats=H.stats(c),e=H.extras(c),data=JSON.parse(ctx.getExportData()[0].data),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Навыки и спасброски');assert.ok(section);
  for(const [name,skill] of Object.entries(data.skills)){const id=name.replaceAll(' ','_'),bonuses=data.bonuses.filter(b=>b.target==='skill.'+name),total=Math.floor((data.stats[skill.baseStat].score-10)/2)+skill.isProf*data.proficiency+bonuses.reduce((sum,b)=>sum+Number(b.expr),0);assert.equal(total,stats.skills[id],name);assert.equal(bonuses.length,e.jackOfAllTrades&&skill.isProf===0?1:0,name);const label=section.querySelectorAll('dt').find(node=>node.textContent===R.SKILLS[id]);assert.ok(label,name);const value=label.parentNode.children[label.parentNode.children.indexOf(label)+1].textContent;assert.equal(value,(total>=0?'+':'')+total+(skill.isProf===2?' · компетентность':skill.isProf===1?' · владение':''));}
  for(const [name,total] of [['perception',stats.passivePerception],['investigation',stats.passiveInvestigation]]){const skill=data.skills[name],native=10+Math.floor((data.stats[skill.baseStat].score-10)/2)+skill.isProf*data.proficiency+data.bonuses.filter(b=>b.target==='skill.'+name).reduce((sum,b)=>sum+Number(b.expr),0);assert.equal(skill.customPassive??native,total);}
  assert.equal(data.vitality.initiative?.value??stats.modifiers.dexterity,stats.initiative);assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);assert.equal(JSON.stringify(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character),before);
 }
});

test('PR26 round twenty-six: source-verified aura, form and target descriptions render/export once without changing saved heroes',async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,branch,name] of [['cleric','nature','Божественный канал: Очарование животных и растений'],['cleric','twilight','Божественный канал: Сумеречное святилище'],['druid','stars','Звёздный облик'],['warlock','genie','Уединение в сосуде'],['rogue','inquisitive','Проницательный бой'],['ranger',null,'Избранный противник'],['wizard','abjuration','Магическая защита']]){
  const first=H.create(cls,['cleric','warlock'].includes(cls)?branch:null,{abilityMethod:'manual',...(cls==='ranger'?{creation_favored_feature:'favored-foe'}:{})}),second=H.advance(first,['druid','wizard'].includes(cls)?branch:null),third=H.advance(second,cls==='rogue'?branch:null),heroes=[third];if(cls!=='rogue')heroes.push(second,H.enter(second,'fighter'));
  for(const c of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const f=H.extras(c).features.find(f=>f.name===name),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания');assert.ok(f);assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);assert.equal(JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits).split(f.description).length-1,1);assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);assert.equal(JSON.stringify(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character),before);}
 }
});

test('PR26 round twenty-seven: verified ranger and arrow conditions reach saved sheets and LSS once',async()=>{
 const H=require('./fixtures/characters');
 for(const [cls,branch,names,choices] of [['ranger','horizon-walker',['Планарный воин'],{}],['ranger','monster-slayer',['Чутьё охотника','Добыча убийцы'],{}],['fighter','arcane-archer',['Мистические выстрелы'],{arcane_shots:['banishing-arrow','grasping-arrow']}],['barbarian','wild-magic',['Дикий всплеск'],{}]]){
  const c=H.advance(H.advance(H.create(cls,null,{abilityMethod:'manual'})),branch,choices),before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const e=H.extras(c),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания'),text=JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits);
  for(const name of names){const f=e.features.find(f=>f.name===name);assert.ok(f);assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);for(const line of f.description.split('\n'))assert.equal(text.split(line).length-1,1);}
  assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);assert.equal(JSON.stringify(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character),before);
 }
});

test('PR26 round twenty-eight: complete reaction and invocation rules reach real saved sheets and LSS once',async()=>{
 const H=require('./fixtures/characters'),heroes=[];
 for(const [cls,branch,name] of [['bard','lore','Острое словцо'],['fighter','eldritch-knight','Связь с оружием'],['monk','open-hand','Отражение снарядов'],['artificer','armorer','Подходящий инструмент']])heroes.push([H.advance(H.advance(H.create(cls,null,{abilityMethod:'manual'})),branch),name]);
 for(const invocations of [['gaze-of-two-minds','armor-of-shadows'],['fiendish-vigor','misty-visions']]){const first=H.create('warlock',null,{abilityMethod:'manual'}),second=H.advance(first,null,{invocations});heroes.push([second,'Воззвания'],[H.advance(second,null,{pact:'blade'}),'Воззвания'],[H.enter(second,'fighter'),'Воззвания'],[H.advance(second,null,{pact:'blade',invocation_remove:invocations[0],invocation_add:'mask-of-many-faces'}),'Воззвания']);}
 for(const [c,name] of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const f=H.extras(c).features.find(f=>f.name===name),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания'),text=JSON.stringify(JSON.parse(ctx.getExportData()[0].data).text.traits);assert.ok(f);assert.equal(section.querySelectorAll('li').filter(node=>node.textContent===name+': '+f.description).length,1);assert.equal(text.split(f.description).length-1,1);if(c.advancement.entries.at(-1).choices.invocation_add==='mask-of-many-faces'){assert.ok(f.description.includes('Маска многих лиц'));assert.ok(section.textContent.includes('Маска многих лиц'));assert.ok(text.includes('Маска многих лиц'));assert.ok(!f.description.includes(c.advancement.entries.at(-1).choices.invocation_remove==='gaze-of-two-minds'?'особых чувств':'Псевдожизнь'));}assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);assert.equal(JSON.stringify(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character),before);}
});


test('PR26 round twenty-nine: native Fey skills and complete magic rules survive actual saved-sheet export',async()=>{
 const H=require('./fixtures/characters'),R=require('../rules'),heroes=[];
 for(const [cls,branch,choices] of [['ranger','fey-wanderer',{fey_skill:'deception'}],['barbarian','wild-magic',{}],['fighter','arcane-archer',{arcane_shots:['beguiling-arrow','seeking-arrow']}]])heroes.push(H.advance(H.advance(H.create(cls,null,{abilityMethod:'manual',...(cls==='ranger'?{background:'guild-artisan',creation_explorer_feature:'deft-explorer',creation_canny_skill:'persuasion'}:{})})),branch,choices));
 for(const c of heroes){const before=JSON.stringify(c),dom=createDOM();storeRoundSixteen(dom,c);const ctx=loadScript(dom,readConfig());await flush();assert.equal(vm.runInContext('findFirstInvalidPage()',ctx),null);const e=H.extras(c),stats=H.stats(c),data=JSON.parse(ctx.getExportData()[0].data),section=dom.root.querySelectorAll('.result-section').find(node=>node.children[0]?.textContent==='Особенности и примечания');
  for(const name of c.class==='ranger'?['Потустороннее очарование']:c.class==='barbarian'?['Чувство магии']:['Мистический выстрел','Мистические выстрелы']){const f=e.features.find(f=>f.name===name);assert.ok(f);assert.equal(section.querySelectorAll('li').filter(n=>n.textContent===name+': '+f.description).length,1);assert.equal(JSON.stringify(data.text.traits).split(f.description).length-1,1);}
  if(c.class==='ranger'){const skillSection=dom.root.querySelectorAll('.result-section').find(n=>n.children[0]?.textContent==='Навыки и спасброски');for(const [name,skill] of Object.entries(data.skills)){const id=name.replaceAll(' ','_'),total=Math.floor((data.stats[skill.baseStat].score-10)/2)+skill.isProf*data.proficiency+data.bonuses.filter(b=>b.target==='skill.'+name).reduce((sum,b)=>sum+Number(b.expr),0);assert.equal(total,stats.skills[id]);const label=skillSection.querySelectorAll('dt').find(n=>n.textContent===R.SKILLS[id]),value=label.parentNode.children[label.parentNode.children.indexOf(label)+1].textContent;assert.ok(value.startsWith((total>=0?'+':'')+total));}}
  assert.equal(vm.runInContext('JSON.stringify(character)',ctx),before);assert.equal(JSON.stringify(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character),before);
 }
});

test('restoreDraft treats DM permission as given for restricted-subclass heroes whose ledger already confirmed it',async()=>{
 const H=require('./fixtures/characters');
 for(const levelled of [true,false]){
  let hero=H.create('cleric','death',{abilityMethod:'manual'});if(levelled)hero=H.advance(hero);
  assert.equal(!!hero.advancement,levelled);
  if(levelled)hero.advancement.entries[0].choices.campaign_permission='yes';
  delete hero.creation_campaign_permission;
  const dom=createDOM();storeRoundSixteen(dom,hero);const context=loadScript(dom,readConfig());await flush();
  const stored=JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character;
  assert.equal(stored.creation_campaign_permission,levelled?'yes':undefined);
  if(levelled){assert.equal(vm.runInContext('findFirstInvalidPage()',context),null);assert.equal(JSON.parse(context.getExportData()[0].data).info.level.value,2);assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(LevelUpRules.inspect(character,getAdvancementContext()).errors)',context)),[]);}
  else assert.ok(vm.runInContext('currentPageIndex<config.pages.length',context));
 }
});

test('restoreDraft keeps a hero with a malformed advancement ledger and skips the DM permission migration',async()=>{
 const H=require('./fixtures/characters');
 const levelled=H.advance(H.create('cleric','death',{abilityMethod:'manual'}));
 const valid=JSON.parse(JSON.stringify(levelled.advancement.entries[0]));
 valid.choices.campaign_permission='yes';
 for(const [label,entries] of [['null entry',[null,valid]],['object instead of array',{0:valid}]]){
  const hero=JSON.parse(JSON.stringify(levelled));
  hero.advancement.entries=entries;
  delete hero.creation_campaign_permission;
  const dom=createDOM();storeRoundSixteen(dom,hero);const context=loadScript(dom,readConfig());await flush();
  const stored=JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character;
  assert.equal(vm.runInContext('character.class',context),'cleric',label);
  assert.equal(vm.runInContext('character.name',context),hero.name,label);
  assert.equal(stored.class,'cleric',label);
  assert.equal(stored.name,hero.name,label);
  if(Array.isArray(entries))assert.equal(stored.creation_campaign_permission,'yes',label);
  else{assert.equal(stored.creation_campaign_permission,undefined,label);assert.deepEqual(stored,hero,label);}
 }
});
test('tolerated legacy choices show a non-blocking note and keep export available', async () => {
  const dom=createDOM(),context=loadScript(dom,readConfig());await flush();fillWizard(context,{class:'fighter'});
  vm.runInContext("const p=LevelUpRules.begin(character,getAdvancementContext());for(const g of LevelUpRules.getChoices(character,p,getAdvancementContext()))p.choices[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(o=>o.value);p.choices.vanished_group='yes';character.advancement={version:2,entries:[p]};character.level=2;currentPageIndex=config.pages.length;renderPage();",context);
  assert.ok(dom.root.textContent.includes('герой сохранён без изменений'));assert.ok(dom.root.textContent.includes('vanished_group'));
  assert.ok(!dom.root.querySelectorAll('button').find(b=>b.textContent==='Копировать JSON').disabled);
  assert.doesNotThrow(()=>vm.runInContext('getExportData()',context));
});

test('getCreationExtras is memoised by character snapshot: equal across calls, fresh after a change, private to each caller', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig()); await flush(); fillWizard(context, { class: 'fighter' });
  const json = expression => vm.runInContext(`JSON.stringify(${expression})`, context);
  const first = json('getCreationExtras()');
  assert.equal(json('getCreationExtras()'), first);
  vm.runInContext(`globalThis.deriveCalls = 0; { const derive = CreationOptions.derive; CreationOptions.derive = (...args) => { deriveCalls++; return derive(...args); }; }`, context);
  assert.equal(json('getCreationExtras()'), first);
  assert.equal(vm.runInContext('deriveCalls', context), 0, 'a repeated call must come from the cache');
  // A character change is picked up immediately, and changing it back returns the original answer.
  const strength = vm.runInContext('getDerivedCharacter().abilities.strength', context);
  vm.runInContext('character.abilities.strength += 4', context);
  assert.equal(vm.runInContext('getDerivedCharacter().abilities.strength', context), strength + 4);
  assert.ok(vm.runInContext('deriveCalls', context) > 0);
  vm.runInContext('character.abilities.strength -= 4', context);
  assert.equal(vm.runInContext('getDerivedCharacter().abilities.strength', context), strength);
  assert.equal(json('getCreationExtras()'), first);
  // The unfinished draft is not an input of the saved hero: editing it keeps the cache, committed changes do not.
  vm.runInContext('startAdvancement(); deriveCalls = 0; character.pendingAdvancement.hp = { mode: "roll", value: 9 };', context);
  assert.equal(json('getCreationExtras()'), first);
  assert.equal(vm.runInContext('deriveCalls', context), 0);
  vm.runInContext('character.class = "barbarian"', context);
  const changed = json('getCreationExtras()');
  assert.notEqual(changed, first);
  assert.equal(changed, json('computeCreationExtras()'), 'the cached answer must equal an uncached derivation');
});

test('mutating a returned extras or advancement context object does not poison the cache', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig()); await flush(); fillWizard(context, { class: 'wizard' });
  const json = expression => vm.runInContext(`JSON.stringify(${expression})`, context);
  const poisonReturned = () => vm.runInContext(`{
    const poison = value => { if (Array.isArray(value)) { value.forEach(poison); value.push('poison'); } else if (value && typeof value === 'object') { Object.values(value).forEach(poison); value.poison = true; } };
    for (const copy of [getCreationExtras(), getAdvancementContext()]) {
      poison(copy);
      if (copy.abilityBonuses) copy.abilityBonuses.strength = 99;
    }
  }`, context);
  const extras = json('getCreationExtras()'), advancement = json('getAdvancementContext()');
  // Cache hits: poisoning what a hit returns must not reach the stored entry.
  poisonReturned();
  assert.equal(json('getCreationExtras()'), extras);
  assert.equal(json('getAdvancementContext()'), advancement);
  assert.ok(!/poison/.test(json('getDerivedCharacter()')));
  // Cache misses: a changed character recomputes, and poisoning the object a miss returns must not reach the stored entry.
  // The uncached answers are taken before poisoning, so the comparison never depends on what a caller did to the character.
  vm.runInContext("character.name += 'x'", context);
  const freshExtras = json('computeCreationExtras()'), freshAdvancement = json('computeAdvancementContext()');
  poisonReturned();
  assert.equal(json('getCreationExtras()'), freshExtras);
  assert.equal(json('getAdvancementContext()'), freshAdvancement);
  // A cached answer must not alias live character state either: an in-place edit made after a miss must not reach it.
  vm.runInContext("character.name += 'y'", context);
  const aliasFresh = json('computeAdvancementContext()');
  json('getAdvancementContext()');
  vm.runInContext("{ const kept = character.creation_spellbook.slice(); character.creation_spellbook.push('poison'); character.creation_spellbook = kept; }", context);
  assert.equal(json('getAdvancementContext()'), aliasFresh);
});

test('advancement HP preview follows every typed roll without a re-render', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig()); await flush(); fillWizard(context, { class: 'fighter' });
  vm.runInContext('currentPageIndex = config.pages.length; startAdvancement(); character.pendingAdvancement.step = 1; renderPage();', context);
  const before = vm.runInContext('getDerivedCharacter().hp', context);
  dom.root.querySelectorAll('button').find(button => button.getAttribute('data-focus-key') === 'advancement-hp:roll').click();
  const input = dom.root.querySelector('#advancement-hp-roll');
  const sheetHp = () => Number(/(\d+)Хиты/.exec(dom.root.querySelector('.advancement-sheet').textContent)?.[1]);
  const type = value => { input.value = value; input.dispatchEvent({ type: 'input' }); };
  const constitution = vm.runInContext('getDerivedCharacter().modifiers.constitution', context);
  for (const roll of [7, 3, 10]) {
    type(String(roll));
    const gain = Math.max(1, roll + constitution);
    assert.ok(dom.root.querySelector('.advancement-hp-strip').textContent.includes(`Максимум хитов: ${before} → ${before + gain}`));
    assert.equal(sheetHp(), before + gain);
    assert.ok(dom.root.querySelector('.advancement-sheet').textContent.includes('Предпросмотр повышения'));
  }
  type('');
  assert.equal(sheetHp(), before);
  assert.ok(dom.root.querySelector('.advancement-sheet').textContent.includes('Сохранённый герой'));
  assert.ok(dom.root.querySelector('.advancement-hp-strip').textContent.includes('Введите целый бросок от 1 до 10.'));
  type('11');
  assert.equal(sheetHp(), before);
  type('4');
  assert.equal(sheetHp(), before + Math.max(1, 4 + constitution));
});

test('PR26 round twenty-nine: level-up review names form choices only for classes that have them',async()=>{
 const H=require('./fixtures/characters'),L=require('../levelup-rules');
 for(const [c,shown,pinned={}] of [[H.create('fighter',null,{abilityMethod:'manual'}),false],[H.create('druid',null,{abilityMethod:'manual'}),true],[H.advance(H.create('warlock','fiend',{abilityMethod:'manual'})),true,{pact:'blade'}],[H.advance(H.create('barbarian',null,{abilityMethod:'manual'})),true,{subclass:'beast'}]]){
  const draft=H.fill(c,L.begin(c,H.context(c)),pinned),dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();
  vm.runInContext(`character.pendingAdvancement=${JSON.stringify({...draft,step:4})};renderPage();`,context);
  assert.ok(dom.root.textContent.includes('Применить повышение'),c.class);
  assert.equal(dom.root.textContent.includes('Формы Дикого облика'),shown,c.class);
 }
});

test('damaging cantrips render as spell attacks: to-hit for attack rolls, DC and save for saving throws',async()=>{
 const H=require('./fixtures/characters');
 const cleric=H.create('cleric','life',{abilityMethod:'manual',abilities:{strength:10,dexterity:12,constitution:14,intelligence:10,wisdom:16,charisma:14},creation_cantrips:['sacred-flame','guidance','light']});
 const c=H.enter(H.enter(cleric,'warlock',{'warlock:creation_patron':'fiend','warlock:creation_cantrips':['eldritch-blast','chill-touch']}),'warlock',{invocations:['agonizing-blast','repelling-blast']});
 const dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();
 const text=dom.root.textContent;
 assert.ok(text.includes('Мистический заряд: +4 к попаданию, 1к10+2 силовым полем'),'attack-roll cantrip shows to-hit, dice and damage type');
 assert.ok(text.includes('Священное пламя: Сл 13, спасбросок ЛОВ, 1к8 излучением'),'saving-throw cantrip shows DC and save instead of to-hit');
 assert.ok(!text.includes('Священное пламя: +'),'saving-throw cantrip never shows a to-hit bonus');
 assert.ok(!text.includes('undefined')&&!text.includes('NaN'));
 const native=JSON.parse(context.getExportData()[0].data);
 assert.ok(native.weaponsList.some(w=>w.name.value==='Мистический заряд'&&w.dmg.value==='1d10+2'&&w.ability==='cha'));
 assert.ok(!native.weaponsList.some(w=>w.name.value==='Священное пламя'));
});

test('Green-Flame Blade shows as a weapon attack whose modifier damage goes to the second creature',async()=>{
 const H=require('./fixtures/characters'),L=require('../levelup-rules');
 const c=H.create('wizard',null,{abilityMethod:'manual',creation_cantrips:['green-flame-blade','mage-hand','light']});
 const dom=createDOM();storeRoundSixteen(dom,c);const context=loadScript(dom,readConfig());await flush();
 const text=dom.root.textContent,line=L.label('green-flame-blade')+': атака оружием, 3 огнём второй цели';
 assert.ok(text.includes(line),'weapon attack, modifier damage dealt to the second target');
 assert.ok(!text.includes(L.label('green-flame-blade')+': +'),'no spell to-hit for a weapon attack');
 const native=JSON.parse(context.getExportData()[0].data);
 assert.ok(!native.weaponsList.some(w=>w.name.value===L.label('green-flame-blade')));
 assert.ok(JSON.stringify(native.text.attacks).includes('атака оружием, 3 огнём второй цели'));
});

/* ---------- Long Story Short import screen (3.5.0) ---------- */
const LssImportNode = require('../lss-import.js');
const LssExportNode = require('../lss-export.js');
const LevelUpNode = require('../levelup-rules.js');
const RulesNode = require('../rules.js');
const CreationNode = require('../creation-options.js');
const FixtureNode = require('./fixtures/characters.js');
const lssStandard = {strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8};
const lssFixture = name => fs.readFileSync(path.join(projectRoot, 'test/fixtures', name), 'utf8');
// Our own sheet for a Node-built character: the same labels script.js passes to buildLssExport.
function ownSheetText(c, edit = () => {}) {
  const config = readConfig();
  const deps = {config, rules: RulesNode, creation: CreationNode, levelup: LevelUpNode, spellIds: LssExportNode.SPELL_IDS};
  const ctx = LssImportNode.advancementContext(c, deps);
  const extras = LevelUpNode.derive(c, ctx, ctx.baseExtras);
  const stats = RulesNode.derivedStats(c, extras);
  const page = id => config.pages.find(p => p.id === id);
  const race = page('race').options.find(o => o.value === c.race);
  const sub = race?.suboptions?.find(o => o.value === c.race_sub);
  const subField = CreationNode.getChoices(c, ctx).find(g => ['creation_domain', 'creation_origin', 'creation_patron'].includes(g.id));
  const labels = {
    class: page('class').elements[0].options.find(o => o.value === c.class)?.label,
    race: race?.label, subrace: sub?.label,
    background: page('background').options.find(o => o.value === c.background)?.label,
    alignment: page('general').elements.find(e => e.id === 'alignment').options.find(o => o.value === c.alignment)?.label,
    subclass: extras.subclass?.label || subField?.options.find(o => o.value === c[subField.id])?.label
  };
  const wrapper = JSON.parse(JSON.stringify(LssExportNode.buildLssExport(c, labels, stats, extras)[0]));
  wrapper.disabledBlocks._id = '6acff6dd4ee5a75e133287c9';
  const sheet = JSON.parse(wrapper.data);
  edit(sheet);
  wrapper.data = JSON.stringify(sheet);
  return JSON.stringify([wrapper]);
}

// Creation completion for a draft (the same rules as the wizard): only missing or invalid choices are filled.
function completeDraftInNode(context) {
  const c = JSON.parse(vm.runInContext('JSON.stringify(character)', context));
  for (let pass = 0; pass < 10; pass++) {
    for (const g of CreationNode.getChoices(c, FixtureNode.context(c))) {
      const selected = Array.isArray(c[g.id]) ? c[g.id] : c[g.id] ? [c[g.id]] : [];
      if (selected.length === g.count && selected.every(id => g.options.some(o => o.value === id))) continue;
      c[g.id] = g.count === 1 ? g.options[0]?.value : g.options.slice(0, g.count).map(o => o.value);
    }
    const prof = RulesNode.resolveProficiencies(c, CreationNode.derive(c, FixtureNode.context(c)));
    for (const slot of prof.slots) {
      const chosen = c.proficiencyChoices[slot.id];
      if (chosen && slot.options.includes(chosen) && !prof.errors.some(e => e.id === slot.id)) continue;
      const used = [...prof.skills, ...prof.tools, ...prof.languages];
      c.proficiencyChoices[slot.id] = slot.options.find(id => slot.expertise ? !prof.expertise.includes(id) : !used.includes(id));
    }
  }
  vm.runInContext(`character = ${JSON.stringify(c)}`, context);
}

// Fills the pending level-up like a user would: restored picks stay, missing ones take the first valid options.
const FILL_PENDING_ADVANCEMENT = `(() => {
  const p = character.pendingAdvancement, ctx = getAdvancementContext();
  for (let pass = 0; pass < 10; pass++) {
    const groups = LevelUpRules.getChoices(character, p, ctx);
    const active = new Set(groups.map(g => g.id));
    for (const key of Object.keys(p.choices)) if (!active.has(key)) delete p.choices[key];
    for (const g of groups) {
      const values = g.options.map(o => o.value);
      const current = Array.isArray(p.choices[g.id]) ? p.choices[g.id] : p.choices[g.id] ? [p.choices[g.id]] : [];
      const kept = current.filter(id => values.includes(id)).slice(0, g.count);
      if (kept.length === g.count) { p.choices[g.id] = g.count === 1 ? kept[0] : kept; continue; }
      const next = [...kept, ...values.filter(id => !kept.includes(id))].slice(0, g.count);
      p.choices[g.id] = g.count === 1 ? next[0] : next;
    }
  }
})()`;

test('LSS import: header opens a level-1 sheet, review confirms it and the wizard starts on the first unfinished step', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  assert.ok(buttonNamed(dom.root, 'Загрузить из LSS'));
  await chooseLssFile(dom, lssFile('barbarian.json', lssFixture('lss-native-barbarian-1.json')));
  assert.ok(dom.root.textContent.includes('Загрузка листа персонажа'));
  assert.ok(dom.root.textContent.includes(`с 1-го по ${require('../levelup-rules.js').maxLevel}-й уровень`), 'the stated limit is the one of the engine');
  assert.ok(dom.root.querySelector('.lss-import-report'));
  assert.ok(dom.root.querySelector('.is-check'), 'a checked item is marked by a chip');
  assert.ok(dom.root.querySelector('.is-recognized') === null, 'recognised items have no chips in the review');
  assert.ok(dom.root.querySelector('.summary-grid'), 'recognised items are listed in the summary');
  assert.ok(dom.root.textContent.includes('Распознано'));
  assert.ok(dom.root.textContent.includes('Проверьте и выберите'));
  assert.ok(dom.root.textContent.includes('2024'), 'edition warning is shown');
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  const state = JSON.parse(vm.runInContext(`JSON.stringify({
    cls: character.class, source: character.lssImport && character.lssImport.sourceLevel,
    pending: character.pendingAdvancement ?? null, index: currentPageIndex, invalid: findFirstInvalidPage()?.index ?? null
  })`, context));
  assert.equal(state.cls, 'barbarian');
  assert.equal(state.source, 1);
  assert.equal(state.pending, null);
  assert.notEqual(state.invalid, null);
  assert.equal(state.index, state.invalid);
  assert.ok(dom.root.querySelector('.lss-import-note'), 'import banner is shown on the wizard page');
  assert.ok(dom.root.querySelector('.lss-import-card') === null);
});

test('LSS import: a file with several characters lists them and disables the sheet above the limit with its reason', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const base = JSON.parse(lssFixture('lss-native-barbarian-1.json'));
  const withLevel = level => {
    const wrapper = JSON.parse(JSON.stringify(base));
    const sheet = JSON.parse(wrapper.data);
    sheet.info.level.value = level;
    wrapper.data = JSON.stringify(sheet);
    return wrapper;
  };
  await chooseLssFile(dom, lssFile('several.json', JSON.stringify([withLevel(1), withLevel(2), withLevel(21)])));
  const options = dom.root.querySelectorAll('.lss-import-option');
  assert.equal(options.length, 3);
  assert.equal(options[0].getAttribute('aria-disabled'), null);
  assert.equal(options[1].getAttribute('aria-disabled'), null);
  assert.equal(options[2].getAttribute('aria-disabled'), 'true');
  assert.equal(vm.runInContext('lssImportSession.result.entries[2].support.code', context), 'level_unsupported');
  assert.ok(options[2].textContent.length > 0, 'the reason is shown on the card');
  options[2].click();
  assert.equal(vm.runInContext('lssImportSession !== null', context), true, 'an unsupported card does nothing');
  assert.equal(vm.runInContext('character.lssImport', context), undefined, 'listing does not touch the draft');
});

test('LSS import: a corrupt file shows an error and leaves the draft untouched', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  vm.runInContext(`character = {level: 1, class: 'fighter', race: 'human'}; renderPage();`, context);
  const before = vm.runInContext('JSON.stringify(character)', context);
  await chooseLssFile(dom, lssFile('broken.json', '{"data": '));
  const alert = dom.root.querySelector('.is-error');
  assert.ok(alert);
  assert.equal(alert.getAttribute('role'), 'alert');
  assert.ok(alert.textContent.length > 0);
  assert.ok(buttonNamed(dom.root, 'Выбрать другой файл'));
  assert.ok(buttonNamed(dom.root, 'Вернуться'));
  assert.equal(vm.runInContext('JSON.stringify(character)', context), before);
  buttonNamed(dom.root, 'Вернуться').click();
  await flush();
  assert.ok(dom.root.querySelector('.stepper'), 'returning leaves the import screen');
});

test('LSS import: a level-2 sheet restores level 2 through the advancement, blocks the download until then and exports merged data', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const level2 = FixtureNode.advance(FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  const text = ownSheetText(level2, sheet => { sheet.coins = {gp: {value: 17}, sp: {value: 4}}; });
  await chooseLssFile(dom, lssFile('fighter-2.json', text));
  assert.ok(dom.root.querySelector('.lss-import-review'), 'a single supported character goes straight to review');
  assert.ok(dom.root.textContent.includes('После проверки 1-го уровня мастер предложит восстановить 2-й уровень из листа.'));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  assert.equal(vm.runInContext('character.lssImport.sourceLevel', context), 2);
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);

  const restore = buttonNamed(dom.root, 'Восстановить 2-й уровень из листа');
  assert.ok(restore, 'the level-2 restore replaces the normal advance button');
  assert.equal(buttonNamed(dom.root, 'Повысить до 2-го уровня').className, 'secondary-button', 'the normal advance stays as the fallback');
  assert.equal(buttonNamed(dom.root, 'Скачать JSON для Long Story Short').disabled, true);
  assert.equal(buttonNamed(dom.root, 'Копировать JSON').disabled, true);
  assert.ok(dom.root.textContent.includes('Сначала восстановите 2-й уровень из листа'));

  restore.click();
  await flush();
  const plan = JSON.parse(vm.runInContext('JSON.stringify(character.pendingAdvancement)', context));
  assert.equal(plan.from, 1);
  assert.equal(plan.to, 2);
  assert.equal(plan.step, 0);
  assert.equal(plan.classId, 'fighter');
  assert.equal(typeof plan.lssHpInferred, 'boolean');
  assert.ok(dom.root.textContent.includes('Восстановление уровня из листа LSS: проверьте выборы.'));

  vm.runInContext(`${FILL_PENDING_ADVANCEMENT}; character.pendingAdvancement.step = 4; renderPage();`, context);
  const commit = buttonNamed(dom.root, 'Применить повышение');
  assert.ok(commit);
  assert.equal(commit.disabled, false);
  commit.click();
  await flush();

  assert.equal(vm.runInContext('LevelUpRules.inspect(character, getAdvancementContext()).state.level', context), 2);
  assert.equal(buttonNamed(dom.root, 'Скачать JSON для Long Story Short').disabled, false);
  const exported = JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context));
  const data = JSON.parse(exported[0].data);
  assert.equal(data.info.level.value, 2);
  assert.deepEqual(data.coins, {gp: {value: 17}, sp: {value: 4}});
  assert.ok(!JSON.stringify(exported).includes('"_id"'));
  assert.equal(vm.runInContext('JSON.stringify(character.advancement).includes("lssHpInferred")', context), false, 'the HP flag never reaches the ledger');
  vm.runInContext("character = LevelUpRules.reset(character); saveDraft('result'); currentPageIndex = config.pages.length; renderPage();", context);
  assert.equal(!!buttonNamed(dom.root, 'Восстановить 2-й уровень из листа'), true, 'a reset hero must restore level 2 again');
  assert.equal(buttonNamed(dom.root, 'Скачать JSON для Long Story Short').disabled, true);
});

test('LSS import: a level-1 monk keeps its sheet speed, and after level 2 exports the generated 40 ft', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const monk = FixtureNode.create('monk', null, {abilities: lssStandard, abilityMethod: 'standard'});
  await chooseLssFile(dom, lssFile('monk-1.json', ownSheetText(monk)));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
  assert.equal(vm.runInContext('character.lssImport.baseline.speed', context), 30);
  const weapons = vm.runInContext('character.lssImport.baseline.weapons', context);
  assert.ok(Array.isArray(weapons) && weapons.includes('Безоружный удар'), 'the baseline records the starting-kit weapon names: ' + JSON.stringify(weapons));

  const levelled = FixtureNode.advance(JSON.parse(vm.runInContext('JSON.stringify(character)', context)));
  vm.runInContext(`character = ${JSON.stringify(levelled)}; currentPageIndex = config.pages.length; renderPage();`, context);
  const exported = JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context));
  const data = JSON.parse(exported[0].data);
  assert.equal(data.info.level.value, 2);
  assert.equal(data.vitality.speed.value, 40);
  assert.equal(vm.runInContext('character.lssImport.baseline.speed', context), 30, 'the baseline stays frozen above the imported level');
  assert.deepEqual(vm.runInContext('character.lssImport.baseline.weapons', context), weapons, 'the weapons baseline stays frozen above the imported level');
});

// Weapon names of a sheet text (our export), in row order.
const weaponNamesOf = text => JSON.parse(JSON.parse(text)[0].data).weaponsList.map(row => row.name.value);

test('LSS import: the weapon baseline is recorded once per import; equipment changes leave it unchanged; a level-up adds the Pact of the Blade rows on an own sheet', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const warlock = FixtureNode.create('warlock', null, {creation_patron: 'fiend', abilities: lssStandard, abilityMethod: 'standard'});
  await chooseLssFile(dom, lssFile('warlock-1.json', ownSheetText(warlock)));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
  const recorded = vm.runInContext('character.lssImport.baseline.weapons', context);
  assert.ok(Array.isArray(recorded) && recorded.length > 0, JSON.stringify(recorded));

  // Equipment chosen at the source level after the first sync: the export would now list a new row, the recorded list must not change.
  const current = JSON.parse(vm.runInContext('JSON.stringify(character)', context));
  const weaponChoice = CreationNode.getChoices(current, FixtureNode.context(current)).find(g => g.id === 'creation_weapon');
  let changed = null, added = [];
  for (const option of weaponChoice.options) {
    if (option.value === current.creation_weapon) continue;
    const candidate = {...current, creation_weapon: option.value};
    added = weaponNamesOf(ownSheetText(candidate)).filter(name => !recorded.includes(name));
    if (added.length) { changed = candidate; break; }
  }
  assert.ok(changed, 'an equipment choice that adds a weapon row exists');
  vm.runInContext(`character = ${JSON.stringify(changed)}; saveDraft('result'); currentPageIndex = config.pages.length; renderPage();`, context);
  assert.equal(vm.runInContext('JSON.stringify(character.lssImport.baseline.weapons)', context), JSON.stringify(recorded), 'the weapons baseline is frozen after the first sync');

  // Level up to 3 with Pact of the Blade: on our own sheet the new physical rows are appended, the recorded rows stay.
  const levelled = FixtureNode.advance(FixtureNode.advance(JSON.parse(vm.runInContext('JSON.stringify(character)', context)), 'fiend'), 'fiend', {pact: 'blade'});
  vm.runInContext(`character = ${JSON.stringify(levelled)}; currentPageIndex = config.pages.length; renderPage();`, context);
  const exported = JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context));
  const data = JSON.parse(exported[0].data);
  assert.equal(data.info.level.value, 3);
  const names = data.weaponsList.map(row => row.name.value);
  assert.ok(names.some(name => name.includes('Договор клинка')), 'the Pact of the Blade rows are appended');
  for (const name of [...recorded, ...added]) assert.equal(names.filter(n => n === name).length, 1, name);
  assert.equal(vm.runInContext('JSON.stringify(character.lssImport.baseline.weapons)', context), JSON.stringify(recorded), 'the baseline stays frozen above the imported level');
});

test('LSS import: when the weapon export cannot be built, the AC and speed baseline is still refreshed and recorded weapons are kept', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const monk = FixtureNode.create('monk', null, {abilities: lssStandard, abilityMethod: 'standard'});
  await chooseLssFile(dom, lssFile('monk-1.json', ownSheetText(monk)));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext("LssExport.buildLssExport = () => { throw new Error('export failed'); };", context);
  // A stale AC/speed baseline without recorded weapons: the export cannot be built, but the AC/speed is still refreshed.
  vm.runInContext("character = {...character, lssImport: {...character.lssImport, baseline: {ac: 999, speed: 1}}}; currentPageIndex = config.pages.length; renderPage();", context);
  const derivedAc = vm.runInContext('(getDerivedCharacter().ac ?? getDerivedCharacter().armorClass)', context);
  assert.equal(vm.runInContext('character.lssImport.baseline.ac', context), derivedAc);
  assert.equal(vm.runInContext('character.lssImport.baseline.speed', context), vm.runInContext('getDerivedCharacter().speed', context));
  assert.equal(vm.runInContext('"weapons" in character.lssImport.baseline', context), false);
  // With recorded weapons the same failure keeps them.
  vm.runInContext("character = {...character, lssImport: {...character.lssImport, baseline: {ac: 999, speed: 1, weapons: ['Безоружный удар']}}}; currentPageIndex = config.pages.length; renderPage();", context);
  assert.equal(vm.runInContext('JSON.stringify(character.lssImport.baseline.weapons)', context), JSON.stringify(['Безоружный удар']));
  assert.equal(vm.runInContext('character.lssImport.baseline.ac', context), derivedAc);
});

/* ---------- LSS import: restore gating, storage, race and merge notices (3.5.0 review) ---------- */
const LSS_STORAGE_KEY = 'dnd-character-draft-v2';
const LSS_ORIGINAL_KEY_NAME = 'dnd-character-draft-v2:lss-original';
const LSS_TEXT = {
  quota: 'Исходный лист слишком большой для сохранения в браузере: после перезагрузки страницы заметки и снаряжение из него не перенесутся.',
  oversized: 'Лист слишком большой — JSON выгрузится без заметок, снаряжения и монет из LSS; не удаляйте старый лист.',
  reloadQuota: 'Прикрепите лист снова прямо перед выгрузкой — браузеру не хватает места, чтобы хранить его копию.',
  unavailable: 'Браузер не сохраняет черновик: объединение с исходным листом работает до перезагрузки страницы.',
  reload: 'Исходный лист из LSS не найден в браузере: JSON выгрузится без заметок и снаряжения из LSS. Прикрепите лист снова — персонаж не изменится.',
  mergeFailed: 'Не удалось объединить с исходным листом — выгружен лист без пользовательских данных LSS.',
  restoreFallback: 'Не удалось подобрать выборы из листа — выберите их вручную.'
};

// Imports a sheet built from a Node character, completes the draft and opens the result page.
async function importOwnSheet(dom, context, hero, edit = () => {}) {
  await chooseLssFile(dom, lssFile('own.json', ownSheetText(hero, edit)));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
}

// Storage whose writes of the sheet copy fail; the draft key keeps working.
function failingOriginalStorage(name, fields) {
  return win => {
    const write = win.localStorage.setItem;
    win.localStorage.setItem = (key, value) => {
      if (key === LSS_ORIGINAL_KEY_NAME) throw Object.assign(new Error('storage refused'), fields);
      return write(key, value);
    };
  };
}

test('LSS restore: a changed class offers only the normal advance and keeps export blocked', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const level2 = FixtureNode.advance(FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  await importOwnSheet(dom, context, level2);
  assert.equal(!!buttonNamed(dom.root, 'Восстановить 2-й уровень из листа'), true);
  vm.runInContext(`character.class = 'wizard'; renderPage();`, context);
  assert.equal(!!buttonNamed(dom.root, 'Восстановить 2-й уровень из листа'), false, 'no sheet plan for another class');
  assert.equal(dom.root.textContent.includes('Сначала повысьте до 2-го уровня — иначе в LSS попадёт персонаж ниже исходного уровня.'), true);
  assert.equal(dom.root.textContent.includes('Сначала восстановите'), false);
  assert.throws(() => context.getExportData(), /Сначала восстановите 2-й уровень из листа/, 'export stays blocked');
  const advance = buttonNamed(dom.root, 'Повысить до 2-го уровня');
  assert.equal(!!advance, true, 'the normal advance is the fallback');
  assert.equal(advance.className, 'primary-button');
  assert.equal(buttonNamed(dom.root, 'Скачать JSON для Long Story Short').disabled, true);
  advance.click();
  await flush();
  assert.equal(vm.runInContext('!!character.pendingAdvancement && character.pendingAdvancement.from === 1 && character.pendingAdvancement.to === 2', context), true);
});

test('LSS restore: an unrecognised sheet class offers the manual advance and the start class stays empty', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const level2 = FixtureNode.advance(FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  await chooseLssFile(dom, lssFile('unknown-class.json', ownSheetText(level2, sheet => { sheet.info.charClass.value = 'Боец 2'; })));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  assert.equal(vm.runInContext('character.lssImport.startClass', context), null);
  vm.runInContext(`character.class = 'fighter'; character.proficiencyChoices = character.proficiencyChoices || {};`, context);
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
  assert.equal(!!buttonNamed(dom.root, 'Восстановить 2-й уровень из листа'), false);
  const advance = buttonNamed(dom.root, 'Повысить до 2-го уровня');
  assert.equal(!!advance, true);
  advance.click();
  await flush();
  assert.equal(vm.runInContext('!!character.pendingAdvancement && character.pendingAdvancement.to === 2', context), true);
});

test('LSS restore: a plan that fails to build falls back to the normal advance with a notice', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const level2 = FixtureNode.advance(FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  await importOwnSheet(dom, context, level2);
  vm.runInContext(`character.lssImport.restore.classId = 'no-such-class'; renderPage();`, context);
  const restore = buttonNamed(dom.root, 'Восстановить 2-й уровень из листа');
  assert.equal(!!restore, true);
  restore.click();
  await flush();
  assert.equal(vm.runInContext('!!character.pendingAdvancement && character.pendingAdvancement.to === 2', context), true);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.restoreFallback), true, 'the advancement names the fallback');
  assert.equal(vm.runInContext('character.lssImport.sourceLevel', context), 2, 'the imported level is kept');
});

test('LSS storage: a quota refusal keeps the sheet copy for this session and says so', async () => {
  const dom = createDOM();
  failingOriginalStorage('QuotaExceededError', {name: 'QuotaExceededError'})(dom.window);
  const context = loadScript(dom, readConfig());
  await flush();
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}), sheet => { sheet.coins = {gp: {value: 17}}; });
  assert.equal(vm.runInContext('lssStorage', context), 'quota');
  assert.equal(vm.runInContext('lssOriginalMatches()', context), true);
  assert.equal(dom.window.localStorage.getItem(LSS_ORIGINAL_KEY_NAME), null);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.quota), true);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.oversized), false, 'quota is not described as oversized');
  assert.equal(vm.runInContext('character.lssImport.originalStoreFailed', context), 'quota');
  const data = JSON.parse(JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context))[0].data);
  assert.deepEqual(data.coins, {gp: {value: 17}});
  vm.runInContext("lssOriginal = null; character = {level: 1}; restoreDraft(); currentPageIndex = config.pages.length; renderPage();", context);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.reloadQuota), true, 'after a reload the quota variant asks for a fresh upload');
  assert.equal(dom.root.textContent.includes(LSS_TEXT.reload), false);
  assert.equal(!!buttonNamed(dom.root, 'Прикрепить исходный лист'), true);
});

test('LSS storage: unavailable storage keeps the sheet copy until reload and says so', async () => {
  const dom = createDOM();
  failingOriginalStorage('SecurityError', {name: 'SecurityError'})(dom.window);
  const context = loadScript(dom, readConfig());
  await flush();
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}), sheet => { sheet.coins = {gp: {value: 9}}; });
  assert.equal(vm.runInContext('lssStorage', context), 'unavailable');
  assert.equal(dom.root.textContent.includes(LSS_TEXT.unavailable), true);
  const data = JSON.parse(JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context))[0].data);
  assert.deepEqual(data.coins, {gp: {value: 9}});
});

test('LSS import: a read started before a restart never shows its screen afterwards', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const text = lssFixture('lss-native-barbarian-1.json');
  const slow = {name: 'slow.json', size: text.length, text: () => new Promise(resolve => setTimeout(() => resolve(text), 80))};
  const input = dom.root.querySelector('input[type="file"]');
  input.files = [slow];
  input.dispatchEvent({type: 'change'});
  vm.runInContext('restartWizard()', context);
  await new Promise(resolve => setTimeout(resolve, 160));
  await flush();
  assert.equal(!!dom.root.querySelector('.lss-import-card'), false);
  assert.equal(vm.runInContext('lssImportSession', context), null);
});

test('LSS draft: the sheet copy has its own key, survives a reload, is migrated out of older drafts and is reported when missing', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}), sheet => { sheet.coins = {gp: {value: 17}}; });
  const storage = dom.window.localStorage;
  const draft = JSON.parse(storage.getItem(LSS_STORAGE_KEY));
  assert.equal(draft.character.lssImport.original, undefined, 'the draft carries no sheet copy');
  const stored = JSON.parse(storage.getItem(LSS_ORIGINAL_KEY_NAME));
  assert.equal(stored.importedAt, draft.character.lssImport.importedAt);

  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); renderPage();', context);
  assert.equal(vm.runInContext('lssOriginalMatches()', context), true, 'reload loads the copy of this import');
  const reloaded = JSON.parse(JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context))[0].data);
  assert.deepEqual(reloaded.coins, {gp: {value: 17}});

  const older = {...draft, character: {...draft.character, lssImport: {...draft.character.lssImport, original: stored.original}}};
  storage.removeItem(LSS_ORIGINAL_KEY_NAME);
  storage.setItem(LSS_STORAGE_KEY, JSON.stringify(older));
  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); renderPage();', context);
  assert.equal(vm.runInContext('lssOriginalMatches()', context), true, 'the older draft still merges');
  assert.notEqual(storage.getItem(LSS_ORIGINAL_KEY_NAME), null, 'the copy moves to its own key');
  assert.equal(JSON.parse(storage.getItem(LSS_STORAGE_KEY)).character.lssImport.original, undefined, 'and leaves the draft');

  storage.removeItem(LSS_ORIGINAL_KEY_NAME);
  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); currentPageIndex = config.pages.length; renderPage();', context);
  assert.equal(vm.runInContext('lssOriginalMatches()', context), false);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.reload), true);
  assert.equal(!!buttonNamed(dom.root, 'Прикрепить исходный лист'), true);
  const plain = JSON.parse(JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context))[0].data);
  assert.notEqual(plain.coins.gp.value, 17, 'without the copy the export is a plain sheet');
});

test('LSS storage: a sheet over the stored size never gets a copy and says so without offering a reload', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}), sheet => { sheet.junk = 'x'.repeat(1100000); });
  assert.equal(vm.runInContext('character.lssImport.originalTooLarge', context), true);
  assert.equal(vm.runInContext('lssOriginalMatches()', context), false);
  assert.equal(dom.window.localStorage.getItem(LSS_ORIGINAL_KEY_NAME), null);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.oversized), true);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.quota), false, 'not the quota wording');
  assert.equal(dom.root.textContent.includes(LSS_TEXT.reload), false, 'not the reload wording');
  assert.equal(!!buttonNamed(dom.root, 'Прикрепить исходный лист'), false);
  const exported = JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context));
  const data = JSON.parse(exported[0].data);
  assert.equal(data.junk, undefined, 'the plain sheet carries no sheet data');
});

test('LSS export: a failing merge falls back to the plain sheet and the result page says so', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}), sheet => { sheet.coins = {gp: {value: 5}}; });
  vm.runInContext(`LssExport.mergeLssExport = () => { throw new Error('merge refused'); }; renderPage();`, context);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.mergeFailed), true);
  const plain = JSON.parse(JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context))[0].data);
  assert.notEqual(plain.coins.gp.value, 5, 'the plain sheet has no sheet data');
  assert.equal(vm.runInContext('lastExportNotice', context), LSS_TEXT.mergeFailed);
});

test('LSS draft: a sheet copy without a draft that refers to it is removed on load', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const storage = dom.window.localStorage;
  const copy = JSON.stringify({importedAt: 'orphan', original: {}});
  // no lssImport in the draft
  storage.setItem(LSS_ORIGINAL_KEY_NAME, copy);
  storage.setItem(LSS_STORAGE_KEY, JSON.stringify({version: 3, edition: readConfig().meta.edition, pageId: 'result', character: {level: 1, class: 'fighter'}}));
  vm.runInContext('restoreDraft()', context);
  assert.equal(storage.getItem(LSS_ORIGINAL_KEY_NAME), null, 'no lssImport: the copy is removed');
  // another edition: the draft is ignored and so is its copy
  storage.setItem(LSS_ORIGINAL_KEY_NAME, copy);
  storage.setItem(LSS_STORAGE_KEY, JSON.stringify({version: 3, edition: '2024', pageId: 'result', character: {level: 1, lssImport: {importedAt: 'orphan', sourceLevel: 1}}}));
  vm.runInContext('restoreDraft()', context);
  assert.equal(storage.getItem(LSS_ORIGINAL_KEY_NAME), null, 'other edition: the copy is removed');
  // unreadable draft
  storage.setItem(LSS_ORIGINAL_KEY_NAME, copy);
  storage.setItem(LSS_STORAGE_KEY, '{broken');
  vm.runInContext('restoreDraft()', context);
  assert.equal(storage.getItem(LSS_ORIGINAL_KEY_NAME), null, 'unreadable draft: the copy is removed');
  // no draft at all
  storage.setItem(LSS_ORIGINAL_KEY_NAME, copy);
  storage.removeItem(LSS_STORAGE_KEY);
  vm.runInContext('restoreDraft()', context);
  assert.equal(storage.getItem(LSS_ORIGINAL_KEY_NAME), null, 'no draft: the copy is removed');
});

test('LSS attach: a lost sheet copy is re-attached to the level-3 hero without touching it', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const storage = dom.window.localStorage;
  const fighter = FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'});
  const sheetText = ownSheetText(fighter, sheet => { sheet.coins = {gp: {value: 17}}; });
  await chooseLssFile(dom, lssFile('own.json', sheetText));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
  // Level the hero to 3 with the fixture rules (the same rules as the advancement commit).
  const three = FixtureNode.advance(FixtureNode.advance(JSON.parse(vm.runInContext('JSON.stringify(character)', context)), null), 'champion');
  vm.runInContext(`character = ${JSON.stringify(three)}; currentPageIndex = config.pages.length; renderPage();`, context);
  assert.equal(vm.runInContext('LevelUpRules.inspect(character, getAdvancementContext()).state.level', context), 3);
  const before = vm.runInContext('JSON.stringify({advancement: character.advancement, cls: character.class, abilities: character.abilities, source: character.lssImport.sourceLevel})', context);

  // The copy is lost: the key is removed and the page is reloaded.
  storage.removeItem(LSS_ORIGINAL_KEY_NAME);
  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); currentPageIndex = config.pages.length; renderPage();', context);
  assert.equal(vm.runInContext('lssOriginalMatches()', context), false);
  assert.equal(dom.root.textContent.includes(LSS_TEXT.reload), true);

  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();
  assert.equal(vm.runInContext('lssPickMode', context), 'attach');
  await chooseLssFile(dom, lssFile('own.json', sheetText));
  assert.equal(vm.runInContext('lssImportSession.mode', context), 'attach');
  assert.equal(dom.root.textContent.includes('Лист совпадает с сохранённым персонажем.'), true);
  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();

  assert.equal(vm.runInContext('lssOriginalMatches()', context), true);
  assert.equal(vm.runInContext('LevelUpRules.inspect(character, getAdvancementContext()).state.level', context), 3);
  assert.equal(vm.runInContext('JSON.stringify({advancement: character.advancement, cls: character.class, abilities: character.abilities, source: character.lssImport.sourceLevel})', context), before);
  assert.ok(dom.root.querySelector('.lss-import-card') === null, 'back on the result page');
  assert.equal(dom.root.textContent.includes('Исходный лист прикреплён — выгрузка снова объединяет данные.'), true);
  const exported = JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context));
  const data = JSON.parse(exported[0].data);
  assert.equal(data.info.level.value, 3);
  assert.deepEqual(data.coins, {gp: {value: 17}});
});

test('LSS attach: a different sheet shows the warning, cancel changes nothing and only the explicit attach stores it', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const storage = dom.window.localStorage;
  const fighter = FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'});
  await chooseLssFile(dom, lssFile('own.json', ownSheetText(fighter, sheet => { sheet.coins = {gp: {value: 17}}; })));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
  storage.removeItem(LSS_ORIGINAL_KEY_NAME);
  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); currentPageIndex = config.pages.length; renderPage();', context);

  const otherText = ownSheetText(fighter, sheet => { sheet.name = 'Чужой герой'; sheet.coins = {gp: {value: 3}}; });
  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();
  await chooseLssFile(dom, lssFile('other.json', otherText));
  assert.equal(dom.root.textContent.includes('Похоже на другой лист'), true, 'the warning names the mismatch');
  assert.equal(!!buttonNamed(dom.root, 'Всё равно прикрепить'), true);

  buttonNamed(dom.root, 'Отмена').click();
  await flush();
  assert.equal(vm.runInContext('lssOriginalMatches()', context), false, 'cancel stores nothing');
  assert.equal(storage.getItem(LSS_ORIGINAL_KEY_NAME), null);
  assert.ok(dom.root.querySelector('.lss-import-card') === null);

  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();
  await chooseLssFile(dom, lssFile('other.json', otherText));
  buttonNamed(dom.root, 'Всё равно прикрепить').click();
  await flush();
  assert.equal(vm.runInContext('lssOriginalMatches()', context), true);
  const data = JSON.parse(JSON.parse(vm.runInContext('JSON.stringify(getExportData())', context))[0].data);
  assert.deepEqual(data.coins, {gp: {value: 3}});
});

test('LSS banner: only items whose field still has a problem are listed, the rest is counted', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const labels = () => dom.root.querySelectorAll('.lss-import-report__label').map(node => node.textContent);
  await chooseLssFile(dom, lssFile('barbarian.json', lssFixture('lss-native-barbarian-1.json')));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  assert.equal(labels().includes('Снаряжение'), true, 'equipment is open before the choice is made');
  completeDraftInNode(context);
  vm.runInContext('renderPage();', context);
  assert.equal(labels().includes('Снаряжение'), false, 'a closed item leaves the banner');
  assert.equal(labels().includes('Имя персонажа'), true, 'the open name is still listed');
  vm.runInContext(`character.name = 'Варвар'; renderPage();`, context);
  assert.equal(labels().includes('Имя персонажа'), false);
});

test('LSS banner: more than six open items show a count for the rest', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  vm.runInContext(`character.name = ''; character.lssImport.report = Array.from({length: 8}, (_, i) => ({field: 'name', label: 'Пункт ' + i, status: 'missing', value: '', source: ''})); currentPageIndex = 0; renderPage();`, context);
  const shown = dom.root.querySelectorAll('.lss-import-report__label');
  assert.equal(shown.length, 6);
  assert.equal(dom.root.querySelector('.lss-import-note__more').textContent, 'и ещё 2');
});

test('LSS attach: an oversized sheet is refused on the attach screen, the import state is untouched and a proper sheet still attaches', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const storage = dom.window.localStorage;
  const fighter = FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'});
  const goodText = ownSheetText(fighter, sheet => { sheet.coins = {gp: {value: 17}}; });
  await chooseLssFile(dom, lssFile('own.json', goodText));
  buttonNamed(dom.root, 'Начать проверку').click();
  await flush();
  completeDraftInNode(context);
  vm.runInContext('currentPageIndex = config.pages.length; renderPage();', context);
  storage.removeItem(LSS_ORIGINAL_KEY_NAME);
  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); currentPageIndex = config.pages.length; renderPage();', context);
  const before = vm.runInContext('JSON.stringify(character.lssImport)', context);

  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();
  await chooseLssFile(dom, lssFile('huge.json', ownSheetText(fighter, sheet => { sheet.junk = 'x'.repeat(1100000); })));
  assert.equal(dom.root.textContent.includes('Лист слишком большой'), true, 'the too-large message is on the attach screen');
  assert.equal(!!buttonNamed(dom.root, 'Прикрепить исходный лист'), false, 'no attach button for an oversized sheet');
  assert.equal(!!buttonNamed(dom.root, 'Всё равно прикрепить'), false);
  assert.equal(vm.runInContext('JSON.stringify(character.lssImport)', context), before, 'the import state is unchanged');
  assert.equal(vm.runInContext('lssImportSession.mode', context), 'attach');

  await chooseLssFile(dom, lssFile('own.json', goodText));
  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();
  assert.equal(vm.runInContext('lssOriginalMatches()', context), true, 'the right file attaches afterwards');
});

test('LSS attach: a sheet of another level is refused without an override', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const storage = dom.window.localStorage;
  const fighter = FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'});
  await importOwnSheet(dom, context, fighter, sheet => { sheet.coins = {gp: {value: 17}}; });
  storage.removeItem(LSS_ORIGINAL_KEY_NAME);
  vm.runInContext('lssOriginal = null; character = {level: 1}; restoreDraft(); currentPageIndex = config.pages.length; renderPage();', context);

  const secondLevel = FixtureNode.advance(FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  buttonNamed(dom.root, 'Прикрепить исходный лист').click();
  await flush();
  await chooseLssFile(dom, lssFile('level-2.json', ownSheetText(secondLevel, sheet => { sheet.coins = {gp: {value: 9}}; })));
  assert.equal(dom.root.textContent.includes('Это лист другого уровня (2-й)'), true, 'the level mismatch is named');
  assert.equal(dom.root.textContent.includes('нужен исходный лист 1-го уровня, из которого загружен персонаж.'), true);
  assert.equal(!!buttonNamed(dom.root, 'Всё равно прикрепить'), false, 'a level mismatch has no override');
  assert.equal(!!buttonNamed(dom.root, 'Прикрепить исходный лист'), false, 'and no attach button');
  assert.equal(vm.runInContext('lssAttachCheck(lssImportSession.entry).canAttach', context), false);
  assert.equal(vm.runInContext('lssOriginalMatches()', context), false);
});

test('LSS banner: malformed report fields are ignored and recognised items never appear in the list', async () => {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const labels = () => dom.root.querySelectorAll('.lss-import-report__label').map(node => node.textContent);
  await importOwnSheet(dom, context, FixtureNode.create('fighter', null, {abilities: lssStandard, abilityMethod: 'standard'}));
  vm.runInContext(`character.name = ''; character.lssImport.report = [null, 'x', 7, {field: 'name', label: 'Имя персонажа', status: 'missing', value: '', source: ''}, {field: 'name', label: 'Имя признано', status: 'recognized', value: '', source: ''}]; currentPageIndex = 0; renderPage();`, context);
  assert.deepEqual(labels(), ['Имя персонажа'], 'only the open item is listed');
  vm.runInContext(`character.lssImport.report = 'oops'; renderPage();`, context);
  assert.deepEqual(labels(), [], 'a non-array report is ignored');
  assert.equal(!!dom.root.querySelector('.lss-import-note'), true, 'the banner itself still renders');
  vm.runInContext(`character.lssImport.report = {field: 'name'}; character.lssImport.sourceName = {bad: 1}; renderPage();`, context);
  assert.deepEqual(labels(), [], 'an object report is ignored');
  assert.equal(dom.root.textContent.includes('Безымянный герой'), true, 'a non-string source name falls back to the default');
});

/* ---------- Editions ---------- */

test('edition switch: each edition keeps its own hero and the choice survives a reload', async () => {
  const dom = createDOM(), context = loadScript(dom, editionConfigs);
  await flush();
  vm.runInContext("character.class = 'artificer'; character.name = 'Старый'; renderPage()", context);
  await pickEdition(dom, '2024');
  assert.equal(vm.runInContext('config.meta.edition', context), 'D&D 5e 2024');
  assert.equal(vm.runInContext('character.name', context), undefined);
  assert.ok(!dom.root.textContent.includes('Изобретатель'));
  assert.ok(dom.root.textContent.includes('Загрузить из LSS'));
  vm.runInContext("character.class = 'bard'; character.name = 'Новый'; renderPage()", context);
  await pickEdition(dom, '2014');
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([character.name, character.class])', context)), ['Старый', 'artificer']);
  assert.ok(dom.root.textContent.includes('Загрузить из LSS'));
  await pickEdition(dom, '2024');
  const reloaded = loadScript(dom, editionConfigs);
  await flush();
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([activeEdition().id, character.name, character.class])', reloaded)), ['2024', 'Новый', 'bard']);
  vm.runInContext('restartWizard()', reloaded);
  assert.equal(JSON.parse(dom.window.localStorage.getItem('dnd-character-draft-v2')).character.name, 'Старый');
});

test('edition switch: a level-2 hero keeps the levels when switched from the result page', async () => {
  const dom = createDOM(), context = loadScript(dom, editionConfigs);
  await flush();
  const H = require('./fixtures/characters');
  context.hero = H.advance(H.create('fighter', null, { abilityMethod: 'manual' }));
  vm.runInContext('character = JSON.parse(JSON.stringify(hero)); currentPageIndex = config.pages.length; renderPage()', context);
  const before = vm.runInContext('getDerivedCharacter().level', context);
  assert.equal(before, 2);
  await pickEdition(dom, '2024');
  assert.equal(vm.runInContext('activeEdition().id + currentPageIndex', context), '20240');
  await pickEdition(dom, '2014');
  assert.equal(vm.runInContext('getDerivedCharacter().level', context), 2);
  assert.ok(dom.root.querySelector('.result-card'));
});

test('edition switch: a failed load or blocked storage never loses the hero', async () => {
  const dom = createDOM(), context = loadScript(dom, url => url === 'config-2024.json' && dom.offline ? null : editionConfigs(url));
  await flush();
  dom.offline = true;
  vm.runInContext("character.name = 'Старый'", context);
  await pickEdition(dom, '2024');
  assert.equal(vm.runInContext('activeEdition().id + character.name', context), '2014Старый');
  assert.match(dom.root.textContent, /Не удалось открыть «Редакция 2024»/);
  dom.offline = false;
  dom.window.localStorage.setItem = () => { throw new Error('quota'); };
  await pickEdition(dom, '2024');
  vm.runInContext("character.name = 'Новый'", context);
  await pickEdition(dom, '2014');
  assert.equal(vm.runInContext('character.name', context), 'Старый');
  await pickEdition(dom, '2024');
  assert.equal(vm.runInContext('character.name', context), 'Новый');
});

test('2024 wizard: every step renders in its own terms, the result offers level 2 and exports a 2024 sheet', async () => {
  const dom = createDOM(), context = loadScript(dom, editionConfigs);
  await flush();
  await pickEdition(dom, '2024');
  context.hero = require('./fixtures/characters-2024.js').create({ class: 'cleric', race: 'human', background: 'acolyte', name: 'Мира' });
  vm.runInContext('character = JSON.parse(JSON.stringify(hero))', context);
  const count = vm.runInContext('config.pages.length', context);
  for (let index = 0; index <= count; index++) {
    vm.runInContext(`currentPageIndex = ${index}; renderPage()`, context);
    assert.doesNotMatch(dom.root.textContent, /[Рр]ас[ыуа](?![А-Яа-яё])|[Пп]одрас|undefined|NaN/, `step ${index}`);
    assert.equal(!!dom.root.querySelector('.edition-switch'), index === 0 || index === count);
  }
  assert.equal(vm.runInContext('findFirstInvalidPage()', context), null);
  assert.match(dom.root.textContent, /Повысить до 2-го/);
  assert.doesNotMatch(dom.root.textContent, /пока не поддерживается/);
  assert.equal(vm.runInContext('getExportData()[0].edition', context), '2024');
});

test('2024 wizard: a new background clears the ability bonuses, a new species keeps them', async () => {
  const dom = createDOM(), context = loadScript(dom, editionConfigs);
  await flush();
  await pickEdition(dom, '2024');
  vm.runInContext("character = { level: 1, class: 'bard', race: 'orc', background: 'entertainer', abilityBonusPlan: 'two_one', abilityBonusChoices: { slot_0: 'charisma', slot_1: 'dexterity' } }; currentPageIndex = 2; renderPage()", context);
  dom.root.querySelector('[data-value="dwarf"]').click();
  assert.equal(vm.runInContext('character.race + character.abilityBonusPlan', context), 'dwarftwo_one');
  vm.runInContext('currentPageIndex = 1; renderPage()', context);
  dom.root.querySelector('[data-value="sage"]').click();
  assert.equal(vm.runInContext('character.abilityBonusPlan', context), undefined);
});

test('a prepared spell that the new subclass makes permanent leaves the prefilled list of the draft', async () => {
  const H = require('./fixtures/characters'), dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  const c = H.advance(H.create('paladin'), undefined, {prepared: ['protection-from-evil-and-good', 'bless', 'command', 'heroism']});
  vm.runInContext(`character=${JSON.stringify(c)};currentPageIndex=config.pages.length;startAdvancement();`, context);
  const read = code => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context));
  assert.ok(read('character.pendingAdvancement.choices.prepared').includes('protection-from-evil-and-good'), 'the previous list is prefilled');
  vm.runInContext(`{const p=character.pendingAdvancement;p.choices.subclass='devotion';refreshAdvancement(p,getAdvancementContext());}`, context);
  const picked = read('character.pendingAdvancement.choices.prepared');
  const offered = read("activeLevelUp().getChoices(character,character.pendingAdvancement,getAdvancementContext()).find(g=>g.id==='prepared').options.map(o=>o.value)");
  assert.ok(!picked.includes('protection-from-evil-and-good'));
  assert.deepEqual(picked.filter(id => !offered.includes(id)), []);
  assert.ok(picked.includes('bless'), 'the rest stays');
});
