/* Long Story Short (LSS) import, part A1: reads a downloaded sheet file and prepares it for the wizard.
   Accepts an array of wrappers, one wrapper or a bare sheet; marks which characters can be imported
   (level 1-2, data readable) and which warnings apply (edition label: the file's `edition` is an LSS account setting,
   so it is only ever a warning and never chooses the rules; the rules come from the caller's edition); cleans wrappers and extracts plain
   text from TipTap documents, HTML strings and plain strings. Loads nothing at load time.
   Output is plain text only: the UI must render these strings with textContent, never innerHTML.
   Every regex here is linear or bounded: the file is untrusted and may be up to MAX_FILE_CHARS. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LssImport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_FILE_CHARS = 2000000;
  const MAX_STORED_CHARS = 1000000;
  const DEFAULT_NAME = 'Безымянный герой';
  const SUPPORTED_EDITION = '2014';
  const MAX_DEPTH = 200;
  const MAX_LABEL = 200;
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  // Service keys: dropped from disabledBlocks and from the top level of the sheet data.
  const SERVICE_KEYS = /^(?:_id|__v|createdAt|updatedAt|lastWriterSessionId|owner(?:Id|Name|_id)?)$/;
  // Service keys dropped at any depth inside tags and spells.
  const ID_KEYS = /^(?:_id|__v)$/;
  // Wrapper-only keys that must not survive at the top level of the sheet data.
  const SHEET_TOP_EXTRA = /^(?:wizard|rooms|linkAccess)$/;
  const ENTITIES = new Map([['nbsp', ' '], ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"],
    ['mdash', '—'], ['ndash', '–'], ['laquo', '«'], ['raquo', '»'], ['hellip', '…']]);
  const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Presentation}‍️⃣]/gu;
  // TipTap node types that form blocks; every other node type is inline and is flattened into its line.
  const BLOCK_TYPES = new Set(['doc', 'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'codeBlock', 'taskList', 'taskItem']);
  const CONTAINER_TYPES = new Set(['doc', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'taskList', 'taskItem']);
  // Trailing "N" of a class part: "Воин 2", "Воин 2 уровень", "Воин 2 (Чемпион)". The lookbehind keeps "12" whole.
  const LEVEL_TAIL = /(?<!\d)(\d+)\s*(?:(?:уровень|уровня|уровней|ур)\.?\s*)?(?:\([^()]*\)\s*)?$/i;
  const FILE_ERRORS = {
    too_large: 'Файл слишком большой для листа персонажа. Скачайте лист из LSS заново.',
    not_json: 'Файл не похож на JSON. Выберите файл, скачанный из LSS («.json → Скачать .json»).',
    empty: 'Файл пуст: в нём нет ни одного листа персонажа.',
    not_character: 'В файле нет листов персонажей. Проверьте, что это файл из Long Story Short.'
  };

  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  // LSS wraps most scalar fields as {name, value}; bare values are accepted too.
  const fieldValue = f => isObject(f) && 'value' in f ? f.value : f;
  const scalar = (v, fallback) => (typeof v === 'string' && v !== '') || typeof v === 'number' ? String(v) : fallback;
  const cap = s => String(s ?? '').slice(0, MAX_LABEL);
  const parseObject = text => { try { const v = JSON.parse(text); return isObject(v) ? v : null; } catch { return null; } };

  /* Tolerant number: 12, "12", "30 футов", "+5", "-1" -> number; "1к10" -> 1 (leading number only:
     dice notation is not a number and must be parsed by its own helper); anything else -> NaN. */
  function num(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    if (typeof v !== 'string') return NaN;
    const m = v.trim().replace(/[−–]/g, '-').match(/^[+-]?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  }

  /* Level field: an integer, or a whole-string integer such as "2" or "1.0". "1.5", "1e3", "2abc" are unusable (NaN). */
  function levelValue(field) {
    const raw = fieldValue(field);
    if (typeof raw === 'number') return Number.isInteger(raw) ? raw : NaN;
    if (typeof raw !== 'string') return NaN;
    const s = raw.trim();
    return /^\d{1,6}(?:\.0+)?$/.test(s) ? Number(s) : NaN;
  }

  /* Normalized label for matching: lowercase, ё -> е, hyphens/apostrophes removed (полу-эльф -> полуэльф),
     emoji and other punctuation -> space, whitespace collapsed. */
  function normalizeLabel(s) {
    return String(s ?? '').normalize('NFC').toLowerCase().replace(/ё/g, 'е').replace(/[-'’ʼ`]/g, '')
      .replace(EMOJI, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  // Numeric references to NUL and surrogates, and code points above U+10FFFF, are dropped.
  function decodeEntities(s) {
    return s.replace(/&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[a-zA-Z]{1,12});/g, (m, e) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return code === 0 || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff ? '' : String.fromCodePoint(code);
      }
      const key = e.toLowerCase();
      return ENTITIES.has(key) ? ENTITIES.get(key) : m;
    });
  }

  const cleanText = s => s.replace(/\r\n?/g, '\n').split('\n').map(line => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  /* HTML string (regex only, no DOM). Runs of whitespace collapse first, then <br> and block ends become
     line breaks, tags are removed, entities decoded last, so &lt;b&gt; stays visible text, not markup. */
  function htmlToText(html) {
    // Plain text (no tag-like "<letter", "</" or "<!") keeps its own line breaks; only markup collapses whitespace.
    if (!/<[a-zA-Z\/!]/.test(String(html))) return cleanText(decodeEntities(String(html)).split('\n').map(line => line.trim()).join('\n'));
    const noTags = String(html)
      .replace(/[ \t\r\n]+/g, ' ')
      .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
      .replace(/<(script|style)\b[^<>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote)\s*>/gi, '\n')
      .replace(/<\/?[a-zA-Z][^<>]*>/g, '');
    return cleanText(decodeEntities(noTags).split('\n').map(line => line.trim()).join('\n'));
  }

  // Inline content (text, hardBreak, inline nodes such as roller) is flattened recursively into one string.
  function inlineText(node, depth) {
    if (typeof node === 'string') return node;
    if (!isObject(node) || depth > MAX_DEPTH) return '';
    if (node.type === 'hardBreak') return '\n';
    if (typeof node.text === 'string') return node.text;
    return Array.isArray(node.content) ? node.content.map(c => inlineText(c, depth + 1)).join('') : '';
  }
  // A container yields one line per block child; loose inline children between blocks form their own line.
  function containerLines(node, depth) {
    const lines = [];
    let run = '';
    const kids = Array.isArray(node.content) ? node.content : [];
    for (const child of kids) {
      if (isObject(child) && BLOCK_TYPES.has(child.type)) {
        if (run) lines.push(run);
        run = '';
        for (const line of blockLines(child, depth + 1)) lines.push(line);
      } else run += inlineText(child, depth + 1);
    }
    if (run) lines.push(run);
    return lines;
  }
  function blockLines(node, depth) {
    if (!isObject(node) || depth > MAX_DEPTH) return [];
    return CONTAINER_TYPES.has(node.type) ? containerLines(node, depth) : [inlineText(node, depth)];
  }

  /* Text of a block: {value:{data:TipTapDoc}} (optionally with an extra `id`), {value:'html or text'},
     {value:{data:'html string'}}, a bare doc, or a plain string. Never returns undefined. */
  function plainText(block) {
    const value = isObject(block) && 'value' in block ? block.value : block;
    if (typeof value === 'string') return htmlToText(value);
    if (!isObject(value)) return '';
    const doc = 'data' in value ? value.data : value;
    if (typeof doc === 'string') {
      const trimmed = doc.trim();
      const parsed = trimmed.startsWith('{') ? parseObject(trimmed) : null;
      // Only a JSON object with a content array is a TipTap doc; any other string is HTML/text.
      return parsed && Array.isArray(parsed.content) ? cleanText(containerLines(parsed, 0).join('\n')) : htmlToText(doc);
    }
    return isObject(doc) ? cleanText(containerLines(doc, 0).join('\n')) : '';
  }

  /* Class string "Плут 2 / Воин 1" -> [{label:'Плут', level:2}, {label:'Воин', level:1}]; "Воин" -> level null.
     Parts are separated by / , ; + ; input is capped to MAX_LABEL characters. */
  function classLevels(text) {
    return cap(text).split(/[\/,;+]/).map(part => part.trim()).filter(Boolean).flatMap(part => {
      const m = part.match(LEVEL_TAIL);
      if (!m) return [{label: part, level: null}];
      const label = part.slice(0, m.index).trim();
      return label ? [{label, level: Number(m[1])}] : [];
    });
  }

  // Deep copy that drops prototype-polluting keys (and `drop` keys) at any depth; undefined values are skipped.
  function copyDeep(v, depth = 0, drop = null) {
    if (v === null || typeof v !== 'object') return v;
    if (depth > MAX_DEPTH) return null;
    if (Array.isArray(v)) return v.map(x => (x === undefined ? null : copyDeep(x, depth + 1, drop)));
    const out = {};
    for (const key of Object.keys(v)) if (!DANGEROUS_KEYS.has(key) && !(drop && drop.test(key)) && v[key] !== undefined) out[key] = copyDeep(v[key], depth + 1, drop);
    return out;
  }
  // Top level of the sheet data: service keys and wrapper-only keys go; everything else (hiddenName, weapons, abilities...) stays.
  function copySheet(data) {
    const out = {};
    if (!isObject(data)) return out;
    for (const key of Object.keys(data)) if (!DANGEROUS_KEYS.has(key) && !SERVICE_KEYS.test(key) && !SHEET_TOP_EXTRA.test(key) && data[key] !== undefined) out[key] = copyDeep(data[key]);
    return out;
  }

  /* Wrapper reduced to an allowlist. `sheet` (already parsed) wins over wrapper.data; data is copied and
     stripped of its service keys. `id` keys inside nested data (weaponsList, bonuses) are kept. */
  // A sheet without an edition mark is taken to be of the edition it is imported into.
  function sanitizeWrapper(wrapper, sheet, edition = SUPPORTED_EDITION) {
    const w = isObject(wrapper) ? wrapper : {};
    let data = sheet !== undefined ? sheet : w.data;
    if (typeof data === 'string') data = parseObject(data);
    return {
      jsonType: scalar(w.jsonType, 'character'),
      version: scalar(w.version, '2'),
      edition: scalar(w.edition, edition),
      sheetEdition: scalar(w.sheetEdition, edition),
      tags: Array.isArray(w.tags) ? copyDeep(w.tags, 0, ID_KEYS) : [],
      disabledBlocks: isObject(w.disabledBlocks) ? copyDeep(w.disabledBlocks, 0, SERVICE_KEYS) : {},
      spells: isObject(w.spells) ? copyDeep(w.spells, 0, ID_KEYS) : {},
      data: copySheet(data)
    };
  }

  // A wrapper carries `data`; a bare sheet is the object itself (it has info or stats and no data).
  function readSheet(item) {
    if ('data' in item) return isObject(item.data) ? item.data : typeof item.data === 'string' ? parseObject(item.data) : null;
    return isObject(item.info) || isObject(item.stats) ? item : null;
  }
  const isCharacterLike = o => o.jsonType === 'character' || (o.jsonType === undefined && ('data' in o || 'info' in o || 'stats' in o));

  /* ---------- Levels and the creator's mark ---------- */
  // The level limit is the level-up engine's own: readLssFile takes no dependencies, so it is looked up where the engine lives.
  function maxLevel(edition) {
    const global = edition === '2024' ? globalThis.LevelUpRules2024 : globalThis.LevelUpRules;
    const engine = global || (typeof module === 'object' && module.exports ? require(edition === '2024' ? './advancement-2024.js' : './levelup-rules.js') : null);
    return engine?.maxLevel || 5;
  }
  const MAX_SNAPSHOT = 200000;
  const PLAIN_KEY = /^[\p{L}\p{N}_:.\- ]{1,80}$/u;
  // Class of every journal entry and the level of each class of a hero.
  function classCounts(c, entries) {
    const counts = {[c.class]: 1};
    for (const entry of entries) { const id = entry.classId || c.class; counts[id] = (counts[id] || 0) + 1; }
    return counts;
  }
  // The merge keeps the race and the background the sheet names, so a changed one has to win over the mark. Unknown names say nothing.
  function sameOrigin(entry, character, D) {
    const written = String(entry.raceText || '').slice(0, MAX_LABEL);
    const race = resolveRace(D.edition === '2024' ? written.replace(/(^|[\s(—–-])(?:наследие|род)(?=$|[\s):])/gi, '$1').trim() : written, D.config);
    if (race.race && (race.race.value !== character.race || (race.sub && race.sub.value !== character.race_sub))) return false;
    const background = matchWithRemainder(entry.backgroundText || '', optionsOf(D.config, 'background'), 4).option;
    return !background || background.value === character.background;
  }
  const NO_CARD_LINE = /— карточки нет в каталоге LSS/;
  function subclassesShown(sheet, extras) {
    const written = normalizeLabel(plainText(fieldValue(sheet.info?.charSubclass)));
    const own = values(extras.subclasses?.length ? extras.subclasses : extras.subclass);
    return own.every(s => !(s?.label || s?.name) || written.includes(normalizeLabel(s.label || s.name)));
  }
  // A spell without a card lives only in the text: a line that no longer names it was changed by the player.
  function cardlessShown(sheet, extras, D) {
    const lines = Object.entries(isObject(sheet.text) ? sheet.text : {}).filter(([key]) => key === 'attacks' || /^spells-level-\d$/.test(key)).flatMap(([, doc]) => textLines(doc)).map(normalizeLabel);
    return (extras.spells || []).every(s => Object.hasOwn(D.spellIds, s.id) || !s.label || lines.some(line => line.includes(normalizeLabel(s.label))));
  }
  /* The hero the mark describes, or null. The file is untrusted input: the class and the journal go through the engine, creation values must
     still be offered, and the whole hero must agree with what the player may change on the site (level, classes, subclasses, race, background,
     abilities, hit points, skills and expertise, languages, tools, spells).
     A sheet edited in LSS no longer agrees and is read by its text. */
  function readSnapshot(entry, D) {
    try {
      const sheet = isObject(entry.sheet) ? entry.sheet : {};
      const raw = sheet.creatorSnapshot;
      if (typeof raw !== 'string' || raw.length > MAX_SNAPSHOT || !/^(?:[0-9a-f]{2})+$/.test(raw) || !D.levelup) return null;
      const saved = copyDeep(JSON.parse(decodeURIComponent(raw.replace(/../g, '%$&'))));
      if (!isObject(saved) || saved.version !== 1 || saved.edition !== (D.edition === '2024' ? '2024' : '2014') || !isObject(saved.character)) return null;
      const character = {};
      for (const [key, value] of Object.entries(saved.character)) if (PLAIN_KEY.test(key) && !['level', 'advancement', 'pendingAdvancement', 'lssImport'].includes(key)) character[key] = value;
      character.level = 1;
      if (!Object.hasOwn(D.rules.CLASSES, character.class) || !Object.hasOwn(D.rules.RACES, character.race)) return null;
      const entries = Array.isArray(saved.advancement?.entries) ? saved.advancement.entries : [];
      if (entry.level !== entries.length + 1 || entry.level > maxLevel(D.edition === '2024' ? '2024' : '2014')) return null;
      const hero = entries.length ? {...character, level: entry.level, advancement: saved.advancement} : character;
      const context = advancementContext(hero, D);
      if (entries.length && D.levelup.inspect(hero, context).errors.length) return null;
      for (const g of D.creation.getChoices(character, {...creationContext(character, D), saved: true})) if (!values(character[g.id]).every(id => g.options.some(o => o.value === id))) return null;
      const extras = D.levelup.derive(hero, context, context.baseExtras), stats = D.rules.derivedStats(hero, extras);

      const counts = classCounts(character, entries), parts = resolveClasses(entry, sheet, D).parts;
      if (parts.length !== Object.keys(counts).length || parts.some(p => !p.id || (p.level ?? (parts.length === 1 ? entry.level : 1)) !== counts[p.id])) return null;
      for (const [code, id] of Object.entries(ABILITY_CODES)) if (num(fieldValue(sheet.stats?.[code]?.score ?? sheet.stats?.[code])) !== stats.abilities[id]) return null;
      if (num(fieldValue(sheet.vitality?.['hp-max'])) !== stats.hp) return null;
      const shown = sheetProficiencies(sheet, D), held = D.rules.resolveProficiencies(hero, extras);
      const same = (found, own) => found.size === new Set(own).size && own.every(id => found.has(id));
      // The sheet has no mark for expertise with a tool (rogue, artificer 6), so only skills are compared; the journal keeps the rest.
      if (!same(shown.skills, held.skills) || !same(shown.expertise, (held.expertise || []).filter(id => Object.hasOwn(D.rules.SKILLS, id)))) return null;
      if (!same(shown.languages, held.languages.filter(id => Object.hasOwn(D.rules.LANGUAGES, id))) || !same(shown.tools, held.tools.filter(id => Object.hasOwn(D.rules.TOOLS, id)))) return null;
      if (!sameOrigin(entry, character, D) || !subclassesShown(sheet, extras)) return null;
      // A card of the hero that the sheet lost means the spells were changed. A card added on the site is the user's and stays with the merge.
      const reverse = new Map(Object.entries(D.spellIds).map(([ours, lss]) => [lss, ours]));
      const wrapper = isObject(entry.wrapper) ? entry.wrapper : {};
      const onSheet = new Set([...['prepared', 'book', 'slotless'].flatMap(key => values(wrapper.spells?.[key])), ...values(wrapper.spells?.granted).map(g => (isObject(g) ? g.id : g)), ...values(sheet.spellsInfo?.available?.spells)].map(id => reverse.get(id)).filter(Boolean));
      const own = new Set((extras.spells || []).map(s => s.id).filter(id => Object.hasOwn(D.spellIds, id)));
      // Releases up to 3.8.0 had no cards of circle 3: such a line still says so, and its missing card is not an edit.
      const written = Object.values(isObject(sheet.text) ? sheet.text : {}).flatMap(textLines).filter(line => NO_CARD_LINE.test(line)).map(normalizeLabel);
      const neverCarded = id => (extras.spells || []).some(s => s.id === id && s.level === 3 && s.label && written.some(line => line.startsWith(normalizeLabel(s.label))));
      if (![...own].every(id => onSheet.has(id) || neverCarded(id))) return null;
      if (!cardlessShown(sheet, extras, D)) return null;
      // The 2014 merge does not carry official cards added by hand, so such a sheet is read by its text.
      if (D.edition !== '2024' && ![...onSheet].every(id => own.has(id))) return null;
      return {character, entries, cards: [...own].map(id => D.spellIds[id])};
    } catch (error) { return null; }
  }

  // Name and narrative fields follow the sheet: the player edits them on the site.
  function sheetTexts(character, sheet, D) {
    const read = {}, ignore = () => {};
    applyTexts(read, sheet, ignore);
    applyAlignment(read, isObject(sheet.info) ? sheet.info : {}, D, ignore);
    const lines = text => String(text || '').split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const same = (a, b) => [...new Set(lines(a))].join('\n') === [...new Set(lines(b))].join('\n');
    const written = ['concept', 'backstory', 'personality', 'ideals', 'bonds', 'flaws'].map(key => character[key]).filter(Boolean).join('\n');
    if (!same(plainText(sheet.text?.background), written)) { delete character.backstory; delete character.concept; if (read.concept) character.concept = read.concept; }
    for (const key of ['personality', 'ideals', 'bonds', 'flaws', 'age', 'height', 'weight']) {
      if (same(read[key], character[key])) continue;
      if (read[key]) character[key] = read[key]; else delete character[key];
    }
    if (read.name && read.name !== DEFAULT_NAME && !same(read.name, character.name)) character.name = read.name;
    if (read.alignment) character.alignment = read.alignment;
  }

  function fromSnapshot(entry, snapshot, D) {
    const character = {...snapshot.character};
    sheetTexts(character, isObject(entry.sheet) ? entry.sheet : {}, D);
    const report = [{field: 'snapshot', label: 'Выборы героя', status: 'recognized', value: 'восстановлены по метке мастера в листе', source: 'LSS'}];
    let restore = null;
    if (snapshot.entries.length) {
      restore = {classId: snapshot.entries[0].classId || character.class, entries: snapshot.entries};
      report.push({field: 'restore', label: `Уровни 2–${entry.level} из листа`, status: 'check', value: 'выборы, хиты и черты восстановятся по очереди при повышении', source: entry.classText});
    }
    const result = finishImport(entry, character, report, restore, D.edition);
    if (D.edition === '2024' && snapshot.cards.length) character.lssImport.cards = snapshot.cards;
    return result;
  }

  function makeEntry(item, index, edition) {
    const sheet = readSheet(item);
    const info = isObject(sheet?.info) ? sheet.info : {};
    const classText = cap(plainText(info.charClass));
    const classes = classLevels(classText);
    const numbered = classes.some(c => c.level !== null);
    // A conflict is raised only when every class part carries a number; otherwise info.level is trusted.
    const allNumbered = classes.length > 0 && classes.every(c => c.level !== null);
    // Without a number, a class counts as level 1 once some other part has one (e.g. "Плут 1 / Воин").
    const classSum = numbered ? classes.reduce((sum, c) => sum + (c.level ?? 1), 0) : null;
    const infoNum = levelValue(info.level);
    const hasInfoLevel = Number.isFinite(infoNum);
    const rawLevel = hasInfoLevel ? infoNum : classSum;
    const level = Number.isInteger(rawLevel) && rawLevel >= 1 ? rawLevel : null;
    const sourceEdition = scalar(item.sheetEdition, '') || scalar(item.edition, '') || edition;
    const mismatch = [item.edition, item.sheetEdition].map(v => scalar(v, '')).find(v => v !== '' && v !== edition);
    const warnings = mismatch ? [{code: 'edition_mismatch', message: `Лист отмечен в LSS редакцией ${mismatch}. Мастер работает по правилам ${edition} и выгрузит лист редакции ${edition} — проверьте распознанные выборы.`}] : [];
    let support;
    if (!sheet) support = {ok: false, code: 'corrupt', message: 'Данные листа повреждены: их не удалось прочитать. Скачайте лист из LSS заново.'};
    else if (level === null) support = {ok: false, code: 'level_unknown', message: 'Не удалось определить уровень персонажа. Проверьте лист в LSS и скачайте его заново.'};
    else if (allNumbered && hasInfoLevel && infoNum !== classSum) support = {ok: false, code: 'level_conflict', message: `Уровень в листе (${infoNum}) не совпадает с уровнями классов «${classText}». Исправьте лист в LSS и скачайте его заново.`};
    else if (level > maxLevel(edition)) support = {ok: false, code: 'level_unsupported', message: `Лист ${level}-го уровня: ${maxLevel(edition) >= 20 ? 'выше 20-го уровня персонажей не бывает, ' : 'пока '}поддерживаются только персонажи 1–${maxLevel(edition)}-го уровня.`};
    else support = {ok: true, code: 'ok', message: ''};
    // Entries expose copies only: the raw parsed objects can carry own "__proto__" keys.
    const sheetCopy = sheet ? copyDeep(sheet) : null;
    const wrapper = 'data' in item ? copyDeep(item) : {jsonType: 'character', version: '2', data: sheetCopy};
    return {
      index, name: cap(plainText(sheet?.name)) || DEFAULT_NAME, level, classText,
      subclassText: cap(plainText(info.charSubclass)), raceText: cap(plainText(info.race)), backgroundText: cap(plainText(info.background)),
      edition: sourceEdition, sourceEdition, wrapper, sheet: sheetCopy, support, warnings
    };
  }

  /* File -> {entries, errors}. Errors are file-level only (too_large, not_json, empty, not_character);
     per-character problems are reported in entry.support and entry.warnings.
     A leading BOM is ignored. Blank text or an empty array is `empty`; a non-empty array with no character is `not_character`. */
  function readLssFile(text, {edition = SUPPORTED_EDITION} = {}) {
    const current = edition === '2024' ? '2024' : SUPPORTED_EDITION;
    const fileError = code => ({entries: [], errors: [{code, message: FILE_ERRORS[code]}]});
    if (typeof text !== 'string') return fileError('not_json');
    if (text.length > MAX_FILE_CHARS) return fileError('too_large');
    const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    if (!body.trim()) return fileError('empty');
    let parsed;
    try { parsed = JSON.parse(body); } catch { return fileError('not_json'); }
    if (!Array.isArray(parsed) && !isObject(parsed)) return fileError('not_character');
    const items = Array.isArray(parsed) ? parsed : [parsed];
    if (!items.length) return fileError('empty');
    const entries = [];
    items.forEach((item, index) => { if (isObject(item) && isCharacterLike(item)) entries.push(makeEntry(item, index, current)); });
    return entries.length ? {entries, errors: []} : fileError('not_character');
  }

  /* ---------- A2: recognition of a sheet as a creation draft, the level-2 restore plan and HP inference ----------
     Dependencies are injected (see depsOf). Browser: LssImport.recognize(entry, {config, rules: CharacterRules, creation: CreationOptions,
     levelup: LevelUpRules, spellIds: LssExport.SPELL_IDS, spellData: LevelUpData.spells}). Node: spellData defaults to levelup-data.js.
     The 2024 edition passes {edition: '2024', config, rules, creation, levelup, spellIds: LssExport.SPELL_IDS_2024, spellData: the 2024 spell cards}; see the 2024 section below. */
  const ABILITY_IDS = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
  const ABILITY_CODES = {str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma'};
  const STANDARD_SCORES = [8, 10, 12, 13, 14, 15];
  const POINT_COST = {8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9};
  // Alignment abbreviations (normalizeLabel form). ИН is the "true neutral" abbreviation.
  const ALIGNMENT_ABBR = {зд: 'lawful-good', нд: 'neutral-good', хд: 'chaotic-good', зн: 'lawful-neutral', н: 'neutral', ин: 'neutral', хн: 'chaotic-neutral', зз: 'lawful-evil', нз: 'neutral-evil', хз: 'chaotic-evil'};
  // Subclass-type groups, plain or prefixed by a multiclass entry ("cleric:creation_domain").
  const SUBCLASS_GROUP = /(^|:)creation_(?:domain|origin|patron)$|(^|:)subclass$/;
  const DRAGON_GROUP = /(^|:)creation_(?:dragon|dragonborn_ancestry)$/;
  const ANCESTRY_GROUP = /(^|:)creation_dragonborn_ancestry$/;
  // Generic head words of a subclass text ("Домен Жизни", "Школа: Военная магия").
  const SUBCLASS_HEAD = /^(?:домен|школа|круг|коллегия|путь|архетип|покровитель|происхождение|клятва)\s*:?\s*/i;
  const REPLACEMENT_GROUP = /(^|:)(?:spell_remove|spell_add|cantrip_remove|cantrip_add|invocation_remove|invocation_add|bonus_remove|bonus_add|infusion_remove|infusion_add)$/;
  const FEAT_SPELL_GROUP = /(^|:)creation_(?:nature_cantrip|feat_cantrips|feat_spells)$/;
  // Subclass-domain cantrips (cleric Arcana, Trickery...): named on subclass lines, so they are granted cards for the sheet.
  const DOMAIN_CANTRIP_GROUP = /(^|:)creation_domain_cantrips$/;
  // Groups that take cantrips: a cantrip one of them holds is not a candidate for another.
  const CANTRIP_GROUP = /(^|:)creation_(?:cantrips|domain_cantrips|nature_cantrip|feat_cantrips)$/;
  // Subclass bonus cantrips, granted by the subclass (levelup-rules: bonus_cantrip, illusion_cantrip, archer_cantrip, giant_cantrip, guidance_bonus, tome_cantrips).
  const BONUS_CANTRIP_GROUP = /(^|:)(?:bonus_cantrip|illusion_cantrip|archer_cantrip|giant_cantrip|guidance_bonus|tome_cantrips)$/;
  const PREPARED_GROUP = /(^|:)prepared$/;
  const INVOCATION_GROUP = /(^|:)invocations$/;
  // Later picks our export names one by one on a line of their own: «<line>: <name>: <rule>; <name>: <rule>».
  const LINE_PICKS = {signature_spells: 'Фирменное заклинание', secrets_14: 'Тайны магии', secrets_18: 'Тайны магии', arcane_shot_18: 'Мистические выстрелы', spell_mastery_1: 'Мастерство заклинателя', spell_mastery_2: 'Мастерство заклинателя', totem_attunement: 'Гармония тотема', enemy_14: 'Третий избранный враг', humanoids_14: 'Третий избранный враг: Два вида гуманоидов',
    invocation_new: 'Воззвания', maneuvers_new: 'Боевые приёмы', arcane_shot_new: 'Мистические выстрелы', rune_new: 'Руны', maneuvers_10: 'Боевые приёмы', arcane_shot_10: 'Мистические выстрелы', rune_10: 'Руны', metamagic_10: 'Метамагия', style_10: 'Дополнительный боевой стиль',
    secrets_10: 'Тайны магии', terrain_10: 'Третья избранная местность', primal_skill_10: 'Первобытное знание, 10-й уровень', discipline_new: 'Стихийная дисциплина', discipline_11: 'Стихийная дисциплина', hunter_multiattack: 'Мультиатака охотника', arcanum_6: 'Таинственный арканум (6-й круг)', arcanum_7: 'Таинственный арканум (7-й круг)', arcanum_8: 'Таинственный арканум (8-й круг)', arcanum_9: 'Таинственный арканум (9-й круг)', metamagic_17: 'Метамагия', discipline_17: 'Стихийная дисциплина', kensei_weapon_17: 'Дополнительное оружие кэнсэя', arcane_mastery_6: 'Заклинания Мастерства магии', arcane_mastery_7: 'Заклинания Мастерства магии', arcane_mastery_8: 'Заклинания Мастерства магии', arcane_mastery_9: 'Заклинания Мастерства магии', maneuvers_15: 'Боевые приёмы', arcane_shot_15: 'Мистические выстрелы', rune_15: 'Руны', superior_defense: 'Улучшенная защита охотника', infusions: 'Инфузии', infusion_new: 'Инфузии',
    totem_aspect: 'Аспект зверя', defensive_tactics: 'Оборонительная тактика', enemy_new: 'Ещё один избранный враг', terrain_new: 'Ещё одна избранная местность',
    humanoids_new: 'Ещё один избранный враг: Два вида гуманоидов', expertise: 'Компетентность', kensei_weapon: 'Дополнительное оружие кэнсэя', kensei_weapon_11: 'Дополнительное оружие кэнсэя', magical_secrets: 'Дополнительные секреты магии'};
  // Lines that list the picks of several levels in the order taken: each level takes its own, first come first.
  const REPEATED_PICKS = new Set(['invocation_new', 'infusions', 'infusion_new', 'maneuvers_15', 'arcane_shot_15', 'rune_15', 'maneuvers_new', 'maneuvers_10', 'arcane_shot_new', 'arcane_shot_10', 'rune_new', 'rune_10', 'metamagic_10', 'discipline_new', 'discipline_11', 'discipline_17', 'metamagic_17', 'kensei_weapon', 'kensei_weapon_11', 'kensei_weapon_17', 'expertise', 'secrets_10', 'secrets_14', 'secrets_18', 'arcane_shot_18']);
  function namedOnLine(lines, head, key, options) {
    // These lines carry every rule text of the list, so they are far longer than MAX_LINE; splitting them stays linear.
    const rest = lines.map(t => t.slice(0, 20 * MAX_LINE)).filter(t => t.startsWith(head + ': ')).map(t => t.slice(head.length + 2));
    // Spell names and creature kinds are a comma list that ends at the first full stop; other picks are separated by semicolons.
    const listed = key === 'signature_spells' || key.startsWith('arcane_mastery_') || key.startsWith('spell_mastery_') || key === 'secrets_18' || key === 'magical_secrets' || key === 'secrets_10' || key === 'secrets_14' || key === 'humanoids_new' || key === 'humanoids_14';
    const parts = rest.flatMap(t => listed ? t.split('.')[0].split(', ') : t.split('; '));
    const place = o => { const label = o.label.toLowerCase(); return parts.findIndex(part => { const p = part.toLowerCase(); return p === label || p.startsWith(label + ':') || p.startsWith(label + '.'); }); };
    return options.map(o => ({value: o.value, at: place(o)})).filter(o => o.at >= 0).sort((a, b) => a.at - b.at).map(o => o.value);
  }
  const STYLE_GROUP = /(^|:)style$/;
  const ENTRY_SKILL_GROUP = /(^|:)entry_skill$/;
  // A spell line whose parenthesis names a grant (racial, feat, ritual, invocation, no slot) is not a class pick.
  const GRANT_NOTE = /расов|черта|ритуал|invocation|без ячейки/i;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const values = v => Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v];
  const sameList = (a, b) => JSON.stringify(values(a)) === JSON.stringify(values(b));

  // Config options of a page (race, background, class, alignment...). Emoji in labels are dropped by normalizeLabel.
  function optionsOf(config, pageId, elementId) {
    const page = (config?.pages || []).find(p => p.id === pageId);
    if (!page) return [];
    if (elementId === undefined) return Array.isArray(page.options) ? page.options : [];
    return (page.elements || []).find(e => e.id === elementId)?.options || [];
  }

  // Spell data: deps.spellData, then the browser global LevelUpData, then (Node only) levelup-data.js.
  function depsOf(deps) {
    const d = deps || {};
    if (d.edition === '2024') {
      if (!d.config || !d.rules || !d.creation) throw new Error('LssImport: нужны зависимости правил 2024: config, rules, creation.');
      return {edition: '2024', config: d.config, rules: d.rules, creation: d.creation, levelup: d.levelup, spellIds: d.spellIds || {}, spellData: d.spellData || {}};
    }
    if (!d.config || !d.rules || !d.creation || !d.levelup || !d.spellIds) throw new Error('LssImport: нужны зависимости правил: config, rules, creation, levelup, spellIds.');
    let spellData = d.spellData || globalThis.LevelUpData?.spells;
    if (!spellData && typeof module === 'object' && module.exports) spellData = require('./levelup-data.js').spells;
    if (!spellData) throw new Error('LssImport: не переданы данные заклинаний: передайте deps.spellData (LevelUpData.spells).');
    return {config: d.config, rules: d.rules, creation: d.creation, levelup: d.levelup, spellIds: d.spellIds, spellData};
  }

  // 0 (none), 1 (proficient) or 2 (expertise). Sheets write true/false, 0/1/2 or numeric strings.
  function profLevel(v) {
    if (v === true) return 1;
    const n = typeof v === 'string' ? num(v) : v;
    return finite(n) ? Math.floor(n) : 0;
  }

  /* Match a label against options. Exact normalized label first; then a prefix of the whole label or of one of its words
     (abbreviation, status 'check'); several prefix hits are ambiguous and match nothing. `minPrefix` is the shortest abbreviation. */
  function matchOption(text, options, minPrefix = 4) {
    const q = normalizeLabel(text);
    if (!q) return {option: null, status: 'none'};
    const labelled = options.map(option => ({option, n: normalizeLabel(option.label)})).filter(x => x.n);
    const exact = labelled.filter(x => x.n === q);
    if (exact.length === 1) return {option: exact[0].option, status: 'recognized'};
    if (exact.length > 1) return {option: null, ambiguous: exact.map(x => x.option), status: 'check'};
    if (q.length < minPrefix) return {option: null, status: 'none'};
    const prefix = labelled.filter(x => x.n.startsWith(q) || x.n.split(' ').some(word => word.startsWith(q)));
    if (prefix.length === 1) return {option: prefix[0].option, status: 'check'};
    if (prefix.length > 1) return {option: null, ambiguous: prefix.map(x => x.option), status: 'check'};
    return {option: null, status: 'none'};
  }

  // "Полурослик (к)" -> base «Полурослик» plus remainder «к». The whole text is tried first.
  function matchWithRemainder(text, options, minPrefix) {
    const whole = matchOption(text, options, minPrefix);
    if (whole.option || whole.ambiguous) return {...whole, remainder: null};
    const m = /^(.*?)\s*\((.+)\)\s*$/.exec(String(text));
    if (m) {
      const base = matchOption(m[1], options, minPrefix);
      if (base.option) return {...base, status: 'check', remainder: m[2].trim()};
    }
    return {...whole, remainder: null};
  }

  // Subclass text without its generic head word, then matched like any label: «Драконья кровь (медный)» leaves «медный».
  // Grammatical case («Жизни» for «Жизнь», «Школы» for «Школа»): each word agrees with the label on its first four letters.
  // Names that share no stem with the label: the wizard's War school is «Военная магия» (value war), written «Войны» in sheets.
  const SUBCLASS_ALIASES = {войны: 'war', война: 'war'};
  function matchSubclass(text, options) {
    // A name written in full is taken as it is: «Путь дикого сердца» loses its first word to the head pattern below.
    const exact = options.find(o => normalizeLabel(o.label) === normalizeLabel(String(text || '').trim()));
    if (exact) return {option: exact, status: 'recognized', remainder: null};
    const core = String(text || '').trim().replace(SUBCLASS_HEAD, '').trim();
    const alias = SUBCLASS_ALIASES[normalizeLabel(core)];
    const aliased = alias ? options.find(o => o.value === alias) : null;
    if (aliased) return {option: aliased, status: 'check', remainder: null};
    const hit = matchWithRemainder(core, options, 4);
    if (hit.option || hit.ambiguous || !core) return hit;
    const q = normalizeLabel(core.replace(/\(.*$/, '')).split(' ').filter(Boolean);
    const fits = options.filter(o => {
      const l = normalizeLabel(o.label).split(' ').filter(Boolean);
      return l.length === q.length && q.every((w, i) => w.length >= 4 && l[i].slice(0, 4) === w.slice(0, 4));
    });
    return fits.length === 1 ? {option: fits[0], status: 'check', remainder: null} : hit;
  }

  /* Race from the sheet: "Раса — Подраса", "Раса (подраса)", "Эльф — астральный" (the whole label «астральный эльф» first),
     only a subrace, or "Драконорожд. (Медн.)". Leftover text is returned for the race-related groups. Leftovers mean status check. */
  function resolveRace(raceText, config) {
    const races = optionsOf(config, 'race');
    const text = String(raceText || '').trim();
    const out = {race: null, sub: null, status: 'none', leftovers: [], ambiguous: null};
    if (!text) return out;
    const dash = text.split(/\s+[—–-]\s+/).map(s => s.trim()).filter(Boolean);
    const paren = /^(.*?)\s*\((.+)\)\s*$/.exec(text);
    const halves = dash.length === 2 ? dash : paren ? [paren[1].trim(), paren[2].trim()] : null;
    if (halves && halves[0] && halves[1]) {
      const whole = matchOption(`${halves[1]} ${halves[0]}`, races, 99);
      if (whole.option) { out.race = whole.option; out.status = 'recognized'; return out; }
    }
    let head = matchWithRemainder(dash[0] || text, races, 4);
    // «Дварф горный»: no separator; the first word is the race, the rest is the subrace text.
    const words = text.split(/\s+/);
    let spaced = null;
    if (!head.option && dash.length === 1 && !paren && words.length > 1) {
      const first = matchOption(words[0], races, 4);
      if (first.option) { head = {...first, remainder: null}; spaced = words.slice(1).join(' '); }
    }
    if (head.option) {
      out.race = head.option;
      out.status = head.status;
      const subs = head.option.suboptions || [];
      // «Эльф — Тёмный — лишнее»: the first piece after the race that matches is the subrace, every other piece is a leftover.
      const subTexts = [...dash.slice(1), spaced, head.remainder].filter(Boolean);
      for (const subText of subTexts) {
        const hit = !out.sub && subs.length ? matchOption(subText, subs, 1) : {option: null};
        if (hit.option) { out.sub = hit.option; if (hit.status === 'check') out.status = 'check'; }
        else out.leftovers.push(subText);
      }
    } else {
      // Only a subrace: every race whose subraces match. Several races (e.g. «Лесной») are ambiguous: nothing is picked.
      const found = races.map(race => ({race, hit: matchWithRemainder(text, race.suboptions || [], 4)})).filter(x => x.hit.option);
      if (found.length === 1) {
        out.race = found[0].race; out.sub = found[0].hit.option; out.status = 'check';
        if (found[0].hit.remainder) out.leftovers.push(found[0].hit.remainder);
      } else if (found.length > 1) {
        out.ambiguous = found.map(x => x.race.label); out.status = 'check';
      } else out.leftovers.push(text);
    }
    if (out.leftovers.length && out.status === 'recognized') out.status = 'check';
    return out;
  }

  // Subclass of one class from charSubclass: "Жрец: Жизнь / Волшебник: Школа" for multiclass, plain text for one class.
  function subclassFor(classLabel, text) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    // «Класс: Подкласс» counts only when the text before the colon is this class; «Домен: Света» is a head word and stays whole.
    const own = part => {
      const at = part.indexOf(':');
      return at > 0 && normalizeLabel(part.slice(0, at)) === normalizeLabel(classLabel) ? part.slice(at + 1).trim() : null;
    };
    const parts = raw.split(/\s*\/\s*/).filter(Boolean);
    if (parts.length > 1) {
      // Multiclass: only the parts of this class.
      for (const part of parts) {
        const hit = own(part);
        if (hit !== null) return hit;
      }
      return '';
    }
    const hit = own(raw);
    return hit !== null ? hit : raw;
  }

  const unique = list => [...new Set(list)];
  const sortedKey = list => [...list].sort().join(',');

  /* Classes of the sheet. The starting class is the one whose saving throws match the sheet (single known part: that one).
     Any part without a known class makes the result a check, and a multiclass sheet can only restore its SECOND known class
     (never the starting one). */
  function resolveClasses(entry, sheet, D) {
    const options = optionsOf(D.config, 'class', 'class');
    const seen = new Set();
    const parts = classLevels(entry.classText || '').map(part => {
      const m = matchOption(part.label, options, 4);
      // The same class twice («Воин 1 / Воин 1») is not a multiclass: the repeat is an unknown part.
      const id = m.option && !seen.has(m.option.value) ? m.option.value : null;
      if (id) seen.add(id);
      return {label: part.label, level: part.level, id, status: id ? m.status : 'duplicate', optionLabel: m.option ? m.option.label : ''};
    });
    const sheetSaves = sortedKey(Object.entries(isObject(sheet.saves) ? sheet.saves : {})
      .filter(([, v]) => profLevel(isObject(v) ? v.isProf : v) >= 1).map(([k]) => ABILITY_CODES[k]).filter(Boolean));
    const savesMatch = part => D.rules.CLASSES[part.id] && sortedKey(D.rules.CLASSES[part.id].saves) === sheetSaves;
    const known = parts.filter(p => p.id);
    const unknown = parts.filter(p => !p.id);
    let start = null, status = 'missing';
    if (parts.length === 1) {
      start = known[0] || null;
      status = start ? (start.status === 'check' ? 'check' : 'recognized') : 'missing';
    } else if (known.length) {
      const matching = known.filter(savesMatch);
      start = matching.length === 1 ? matching[0] : known[0];
      status = matching.length === 1 && !unknown.length ? 'recognized' : 'check';
    }
    const second = parts.length > 1 ? known.find(p => p !== start) || null : null;
    return {parts, unknown, start, second, status};
  }

  // Every creation ability input (creation context used by the UI): abilities with the derived bonuses.
  function creationContext(c, D) {
    const base = D.rules.finalAbilities(c);
    return {abilities: D.rules.finalAbilities(c, D.creation.derive(c, {abilities: base}))};
  }
  // Same shape the level-up UI passes (computeAdvancementContext in levelup-ui.js).
  function advancementContext(c, deps) {
    const D = depsOf(deps);
    const abilities = creationContext(c, D).abilities;
    const baseExtras = D.creation.derive(c, {abilities});
    return {abilities, baseExtras, proficiencies: D.rules.resolveProficiencies(c, baseExtras)};
  }
  const raceSpellIds = (c, D) => D.creation.raceSpells(c).map(s => s.id);
  const automaticIds = (c, D) => (c.class ? D.levelup.automaticSpells(c) : []);

  /* Ability base scores from the final sheet values. Each candidate is a race variant (human_stats / human_alt) and a bonus plan
     with a list of slot assignments. Base must lie in 3..18. Order: tier (exact standard array, then point buy, then manual),
     then variant order, then plan order, then the plan that puts bonuses into the highest final scores. */
  function solveAbilities(draft, finals, D) {
    const candidates = [];
    const features = draft.race === 'human' && D.edition !== '2024' ? ['human_stats', 'human_alt'] : [null];
    features.forEach((feature, featureIndex) => {
      const probe = {...draft, ...(feature ? {human_feature: feature} : {})};
      const profile = D.rules.abilityProfile(probe);
      if (!profile || profile.missingVariant) return;
      const plans = profile.plans ? profile.plans.map(plan => ({id: plan.id, slots: plan.choiceSlots || []})) : [{id: null, slots: profile.choiceSlots || []}];
      plans.forEach((plan, planIndex) => {
        let combos = [[]];
        for (let i = 0; i < plan.slots.length; i++) {
          const next = [];
          for (const combo of combos) for (const id of ABILITY_IDS) {
            if (profile.distinct && combo.includes(id)) continue;
            if (profile.excludeFixed && profile.fixed?.[id]) continue;
            if (profile.allowed && !profile.allowed.includes(id)) continue;
            next.push([...combo, id]);
          }
          combos = next;
        }
        for (const combo of combos) {
          const bonus = {...(profile.fixed || {})};
          combo.forEach((id, i) => { bonus[id] = (bonus[id] || 0) + plan.slots[i]; });
          const base = {};
          let ok = true;
          for (const id of ABILITY_IDS) {
            const score = finals[id];
            if (!finite(score)) { ok = false; break; }
            base[id] = score - (bonus[id] || 0);
            if (!Number.isInteger(base[id]) || base[id] < 3 || base[id] > 18) { ok = false; break; }
          }
          if (!ok) continue;
          const sorted = ABILITY_IDS.map(id => base[id]).sort((a, b) => a - b);
          const cost = ABILITY_IDS.reduce((sum, id) => sum + (POINT_COST[base[id]] ?? 99), 0);
          const tier = sorted.join(',') === STANDARD_SCORES.join(',') ? 0 : ABILITY_IDS.every(id => POINT_COST[base[id]] !== undefined) && cost <= 27 ? 1 : 2;
          const plausibility = combo.reduce((sum, id, i) => sum + finals[id] * plan.slots[i], 0);
          candidates.push({featureIndex, planIndex, feature, plan: plan.id, combo, base, tier, plausibility, slots: plan.slots});
        }
      });
    });
    candidates.sort((a, b) => a.tier - b.tier || a.featureIndex - b.featureIndex || a.planIndex - b.planIndex || b.plausibility - a.plausibility);
    const best = candidates[0];
    if (!best) {
      // No valid split: keep the final values minus the fixed bonuses of the first variant; the wizard shows them for a check.
      const human = draft.race === 'human' && D.edition !== '2024';
      const profile = D.rules.abilityProfile({...draft, ...(human ? {human_feature: 'human_stats'} : {})});
      const abilities = Object.fromEntries(ABILITY_IDS.map(id => [id, finite(finals[id]) ? finals[id] - (profile?.fixed?.[id] || 0) : undefined]));
      return {abilities, method: 'manual', check: true, feature: human ? 'human_stats' : null, plan: null, choices: {}, unresolved: true};
    }
    const choices = {};
    best.combo.forEach((id, i) => { choices['slot_' + i] = id; });
    // A background's +1 to all three gives one base in every slot order: only different bases of the best tier are a real doubt.
    const doubt = D.edition === '2024' ? new Set(candidates.filter(x => x.tier === best.tier).map(x => ABILITY_IDS.map(id => x.base[id]).join(','))).size > 1
      : candidates.length > 1 || best.combo.length > 0;
    return {abilities: best.base, method: ['standard', 'point_buy', 'manual'][best.tier], check: doubt,
      feature: best.feature, plan: best.plan, choices, unresolved: false};
  }

  // Spell names: English in brackets (always a spell), or the Russian label before the parenthesis when the parenthesis says it is a spell.
  function spellIndex(D) {
    const english = new Map(), russian = [];
    for (const [id, spell] of Object.entries(D.spellData)) {
      if (spell?.name && !english.has(normalizeLabel(spell.name))) english.set(normalizeLabel(spell.name), id);
      const ru = normalizeLabel(D.levelup.label(id));
      if (ru && /[а-я]/.test(ru)) russian.push([ru, id]);
    }
    return {english, russian};
  }
  function spellsInLine(line, index) {
    const bracket = /\[([^[\]]{2,80})\]/.exec(line);
    if (bracket) { const id = index.english.get(normalizeLabel(bracket[1])); return id ? [id] : []; }
    const cut = line.search(/[([]/);
    if (cut < 0) return [];
    // «Дубинка (1к4 …)» is a weapon: a Russian name counts only with a spell word in the parenthesis.
    if (!/заговор|уровень|круг/i.test(line.slice(cut))) return [];
    const head = normalizeLabel(line.slice(0, cut));
    const hit = index.russian.find(([ru]) => head === ru);
    return hit ? [hit[1]] : [];
  }
  /* Spell evidence of a sheet, as our ids. `all` is the ordered union; `granted` are the cards the sheet grants
     (racial, feat, invocation, slotless, ritual). `book` and `prepared` are the card lists. */
  // The source of a spell line: «Заговор (заговор; Иллюзия; …)» -> «иллюзия»; null when the line has no source segment.
  function lineSource(line) {
    const m = /\(([^()]*)\)/.exec(line);
    if (!m) return null;
    const seg = m[1].split(';');
    return seg.length > 1 ? normalizeLabel(seg[1]) : null;
  }
  function spellEvidence(entry, D, classLabels = []) {
    const wrapper = isObject(entry.wrapper) ? entry.wrapper : {};
    const sheet = isObject(entry.sheet) ? entry.sheet : {};
    const reverse = new Map(Object.entries(D.spellIds).map(([ours, lss]) => [lss, ours]));
    const ours = list => [...new Set(values(list).map(id => reverse.get(id)).filter(Boolean))];
    const book = ours(wrapper.spells?.book);
    const preparedCards = ours(wrapper.spells?.prepared);
    const grantedCards = ours([...values(wrapper.spells?.slotless), ...values(wrapper.spells?.granted).map(g => (isObject(g) ? g.id : g))]);
    const available = ours(sheet.spellsInfo?.available?.spells);
    const index = spellIndex(D);
    const names = [], grantedNames = [], preparedNames = [], byClass = {};
    const blocks = [...Object.keys(sheet.text || {}).filter(k => /^spells-level-\d+$/.test(k)).sort(), 'attacks'];
    for (const key of blocks) {
      for (const line of plainText(sheet.text?.[key]).split('\n')) {
        const ids = spellsInLine(line, index);
        // A spell whose source is not one of the sheet's classes (a subclass bonus cantrip, a race) is a grant, not a class pick.
        const source = lineSource(line);
        const foreign = source !== null && classLabels.length > 0 && !classLabels.includes(source);
        (GRANT_NOTE.test(line) || foreign ? grantedNames : names).push(...ids);
        // A prepared spell without an LSS card (ceremony, chromatic-orb...) is named only in its line: its status says «подготовлено».
        const isPrepared = /;\s*подготовлено/.test(line);
        if (isPrepared) preparedNames.push(...ids);
        if (source !== null && classLabels.includes(source)) {
          const own = byClass[source] || (byClass[source] = {prepared: []});
          if (isPrepared) own.prepared.push(...ids);
        }
      }
    }
    const granted = [...new Set([...grantedCards, ...grantedNames])];
    const prepared = [...new Set([...preparedCards, ...preparedNames])];
    const all = [...new Set([...book, ...prepared, ...available, ...names, ...granted])];
    // What is granted beyond doubt: on a sheet of two classes every card sits among the granted ones, only to get past LSS's limits.
    const grants = [...new Set([...ours(wrapper.spells?.slotless), ...grantedNames])];
    return {all, granted, book, prepared, byClass, grants};
  }

  // Lines of a rich text block; empty lines dropped.
  const textLines = block => plainText(block).split('\n').map(line => line.trim()).filter(Boolean);
  // Lines normalized once (padded with spaces) and then searched for whole labels: a large trait block is not re-normalized per option.
  const padLines = lines => lines.map(line => ' ' + normalizeLabel(line) + ' ');
  const hasLabel = (paddedLines, label) => {
    const n = normalizeLabel(label);
    return n.length >= 4 && paddedLines.some(line => line.includes(' ' + n + ' '));
  };

  // Proficiencies from the sheet: skills (proficiency level), tools and languages from «Языки: …» / «Инструменты: …» in text.prof.
  function sheetProficiencies(sheet, D) {
    const skills = new Set(), expertise = new Set(), tools = new Set(), languages = new Set();
    const skillSource = isObject(sheet.skills) ? sheet.skills : isObject(sheet.abilities) ? sheet.abilities : {};
    for (const [key, value] of Object.entries(skillSource)) {
      const id = key.trim().replace(/\s+/g, '_');
      if (!Object.hasOwn(D.rules.SKILLS, id)) continue;
      const level = profLevel(isObject(value) ? value.isProf : value);
      if (level >= 1) skills.add(id);
      if (level >= 2) expertise.add(id);
    }
    const byLabel = table => new Map(Object.entries(table).map(([id, label]) => [normalizeLabel(label), id]));
    const toolIds = byLabel(D.rules.TOOLS), langIds = byLabel(D.rules.LANGUAGES);
    for (const line of textLines(sheet.text?.prof)) {
      const m = /^(Языки|Инструменты)\s*:\s*(.*)$/i.exec(line);
      if (!m) continue;
      const table = /^языки/i.test(m[1]) ? langIds : toolIds;
      for (const token of m[2].split(/[,;]/)) {
        const id = table.get(normalizeLabel(token));
        if (id) (table === langIds ? languages : tools).add(id);
      }
    }
    return {skills, expertise, tools, languages, all: new Set([...skills, ...tools, ...languages])};
  }

  // Maximum matching of proficiency slots to evidence items (augmenting paths): every slot gets one item if any assignment exists.
  function matchSlots(slots, items) {
    const owner = new Map(), slotItem = new Map();
    const place = (i, seen) => {
      for (const id of slots[i].options) {
        if (!items.includes(id) || seen.has(id)) continue;
        seen.add(id);
        if (!owner.has(id) || place(owner.get(id), seen)) { owner.set(id, i); slotItem.set(i, id); return true; }
      }
      return false;
    };
    slots.forEach((_, i) => place(i, new Set()));
    return new Map([...slotItem].map(([i, id]) => [slots[i].id, id]));
  }
  // Proficiency slots (background, class, race, human variant) receive the sheet's proficiencies; fixed grants are never reassigned.
  function placeProficiencies(character, ev, D) {
    let prof = D.rules.resolveProficiencies(character, D.creation.derive(character, creationContext(character, D)));
    for (let round = 0; round < 3; round++) {
      const held = new Set([...prof.skills, ...prof.tools, ...prof.languages]);
      const expertiseHeld = new Set(prof.expertise);
      const open = prof.slots.filter(s => !character.proficiencyChoices?.[s.id] && !(s.expertise || s.type === 'expertise'));
      const openExpertise = prof.slots.filter(s => !character.proficiencyChoices?.[s.id] && (s.expertise || s.type === 'expertise'));
      const placed = matchSlots(open, [...ev.all].filter(id => !held.has(id)));
      const placedExpertise = matchSlots(openExpertise, [...ev.expertise].filter(id => held.has(id) && !expertiseHeld.has(id)));
      if (!placed.size && !placedExpertise.size) break;
      character.proficiencyChoices = {...(character.proficiencyChoices || {}), ...Object.fromEntries([...placed, ...placedExpertise])};
      prof = D.rules.resolveProficiencies(character, D.creation.derive(character, creationContext(character, D)));
    }
    return prof;
  }

  // Alignment and the free texts are read the same way in both editions.
  function applyAlignment(character, info, D, add) {
    const alignments = optionsOf(D.config, 'general', 'alignment');
    const alignText = plainText(info.alignment);
    // Stems: words of the label (hyphen = space), first three letters, «истинно» dropped: «Законно-доброе» = «Законно доброе».
    const alignStems = s => String(s ?? '').toLowerCase().replace(/ё/g, 'е').split(/[\s\-—–]+/).filter(w => w && w !== 'истинно').map(w => w.slice(0, 3)).sort().join(' ');
    const alignKey = alignStems(alignText);
    const alignHit = matchOption(alignText, alignments, 99).option
      || (ALIGNMENT_ABBR[normalizeLabel(alignText)] ? alignments.find(o => o.value === ALIGNMENT_ABBR[normalizeLabel(alignText)]) : null)
      || (alignKey ? alignments.find(o => alignStems(o.label) === alignKey) : null);
    if (alignHit) { character.alignment = alignHit.value; add('alignment', 'Мировоззрение', 'recognized', alignHit.label, alignText); }
    else if (alignText) add('alignment', 'Мировоззрение', 'missing', '', alignText);
  }
  // Our export appends the personality texts to text.background. They have fields of their own, so that tail is not part of the note.
  // Only trailing lines of a text the sheet also holds in full are cut, in the exporter's order: nothing is lost and a new export writes them back.
  function ownNote(background, texts) {
    const lines = background.split('\n'), present = new Set(lines), order = new Map();
    for (const text of texts) { const parts = text.split('\n').filter(Boolean); if (parts.every(part => present.has(part))) for (const part of parts) if (!order.has(part)) order.set(part, order.size); }
    let end = lines.length;
    for (let i = lines.length - 1, next = Infinity; i >= 0; i--) {
      if (!lines[i]) continue;
      const at = order.get(lines[i]);
      if (at === undefined || at >= next) break;
      next = at; end = i;
    }
    return lines.slice(0, end).join('\n').trim();
  }
  function applyTexts(character, sheet, add) {
    const text = isObject(sheet.text) ? sheet.text : {};
    // Texts ----------------------------------------------------------------
    const name = plainText(sheet.name);
    if (name) { character.name = name.slice(0, 80); add('name', 'Имя персонажа', 'recognized', character.name, 'LSS'); }
    else add('name', 'Имя персонажа', 'missing', 'заполните в мастере', 'LSS');
    const subInfo = isObject(sheet.subInfo) ? sheet.subInfo : {};
    for (const key of ['age', 'height', 'weight']) {
      const value = plainText(subInfo[key]).slice(0, 40);
      if (value) character[key] = value;
    }
    for (const key of ['personality', 'ideals', 'bonds', 'flaws']) {
      const value = plainText(text[key]);
      if (value) character[key] = value.slice(0, 2000);
    }
    const background = plainText(text.background), concept = ownNote(background, ['personality', 'ideals', 'bonds', 'flaws'].map(key => plainText(text[key]))).slice(0, 1000);
    if (concept) character.concept = concept;
    if (background || character.personality) add('texts', 'Описание и черты', 'recognized', 'текст перенесён из LSS', 'LSS');
  }

  /* What the levels above the first took, as far as the sheet says it. Ability increases are part of the final scores, so they are
     taken off before the creation scores are solved. */
  const INCREASE_LINE = /^(Увеличение характеристик|Прибавка черты за уровень)\s*:\s*(.{1,120})/;
  // The capstones of level 20 name what they really added (2024: Primal Champion, Body and Mind).
  const CAPSTONE_LINE = /^(?:Дикий чемпион|Тело и разум)\s*:\s*((?:[А-Яа-яё]{4,14} \+[1-4](?:, )?){1,2}) \(не выше 25\)\./;
  function levelIncreases(lines) {
    // `asiList` and `featAbilities` keep every level that raised something; `asi` and `featAbility` are the last one.
    const out = {bonuses: {}, asi: null, featAbility: null, asiList: [], featAbilities: [], order: []};
    const seen = new Set();
    const ids = new Map(Object.entries(ABILITY_NAMES_2024).map(([id, label]) => [label, id]));
    for (const line of lines) {
      const top = CAPSTONE_LINE.exec(line.slice(0, MAX_LINE));
      if (top && !seen.has(line)) {
        seen.add(line);
        // The capstone is no choice of a level: only the scores before it matter.
        for (const [, word, n] of top[1].matchAll(/(Сила|Ловкость|Телосложение|Мудрость) \+([1-4])/g)) out.bonuses[ids.get(word)] = (out.bonuses[ids.get(word)] || 0) + Number(n);
        continue;
      }
      const hit = INCREASE_LINE.exec(line.slice(0, MAX_LINE));
      // The same words twice are one line shown in two blocks; a second equal increase says that it is repeated.
      if (!hit || seen.has(line) || seen.size >= 8) continue;
      seen.add(line);
      const found = [...hit[2].matchAll(/(Сила|Ловкость|Телосложение|Интеллект|Мудрость|Харизма) \+([12])/g)].map(m => [ids.get(m[1]), Number(m[2])]);
      if (!found.length || found.length > 2) continue;
      for (const [id, n] of found) out.bonuses[id] = (out.bonuses[id] || 0) + n;
      if (hit[1] === 'Увеличение характеристик') out.asiList.push(out.asi = {mode: found.length === 2 ? 'plus1x2' : 'plus2', ids: found.map(([id]) => id)});
      else out.featAbilities.push(out.featAbility = found[0][0]);
      out.order.push(hit[1] === 'Увеличение характеристик' ? {asi: out.asi} : {ability: found[0][0]});
    }
    return out;
  }
  // Feat lines that creation does not explain belong to a level.
  function levelFeatNames(lines, character, D) {
    const creation = new Set((D.creation.derive(character, creationContext(character, D)).features || []).map(f => String(f.name)));
    return unique(lines.map(line => line.slice(0, MAX_LINE))).map(line => /^Черта: ([^:]{1,60}):/.exec(line)?.[1]).filter(name => name && !creation.has('Черта: ' + name));
  }
  // 2024: every level feat line in sheet order. A feat taken again has its own line with its level, so lines are not merged by name.
  function levelFeatList2024(lines, character, D) {
    const creation = new Set((D.creation.derive(character, creationContext(character, D)).features || []).map(f => String(f.name)));
    return unique(lines.map(line => line.slice(0, MAX_LINE)).filter(line => /^Черта: [^:]{1,60}:/.test(line))).map(line => ({line, name: /^Черта: ([^:]{1,60}):/.exec(line)[1]}))
      .filter(({line, name}) => !creation.has('Черта: ' + name) || /\(\d{1,2}-й уровень\)|Получено повторно/.test(line)).map(feat => feat.name);
  }
  // The class of every level above the first: the starting class first. Empty when the sheet does not say how the levels are split.
  function classSequence(cls, level) {
    const start = cls.start?.id;
    if (!start || level < 2) return [];
    if (cls.parts.length === 1) return Array(level - 1).fill(start);
    const numbered = cls.parts.every(p => p.id && p.level) && cls.parts.reduce((sum, p) => sum + p.level, 0) === level;
    if (numbered) return [...Array(cls.parts.find(p => p.id === start).level - 1).fill(start), ...cls.parts.filter(p => p.id !== start).flatMap(p => Array(p.level).fill(p.id))];
    return level === 2 && cls.second ? [cls.second.id] : [];
  }
  function levelPlan(entry, cls) {
    const levels = classSequence(cls, entry.level), known = cls.parts.filter(p => p.id);
    const label = p => p.optionLabel || p.label;
    return {levels, sourceLevel: entry.level, multiclass: cls.parts.length > 1, classId: levels[0] || null,
      labels: Object.fromEntries(known.map(p => [p.id, label(p)])),
      subclassTexts: Object.fromEntries(known.map(p => [p.id, subclassFor(label(p), entry.subclassText)]))};
  }
  const restoreTitle = level => level === 2 ? 'Уровень 2 из листа' : `Уровни 2–${level} из листа`;
  function addLevelNotes(add, entry, increases, feats, character) {
    if (entry.level < 3) return;
    add('level_hp', 'Хиты за уровни', 'check', 'лист хранит только сумму: подобраны средние значения, разница отнесена на последний уровень', 'LSS');
    if (entry.level >= 4 && !increases.asi && !feats.length) add('level_abilities', 'Прибавки 4-го уровня', 'check', 'по листу не определить, какие характеристики выросли: проверьте значения до повышения', 'LSS');
  }

  /* Sheet -> creation draft (level 1, or the level-1 part of a level-2 sheet). Never mutates the entry.
     Unknown things stay unset and are listed in the report. */
  function recognize(entry, deps) {
    if (!isObject(entry) || !isObject(entry.support) || entry.support.ok !== true) {
      throw new Error(entry?.support?.message || 'Этот лист нельзя импортировать.');
    }
    const D = depsOf(deps);
    const snapshot = readSnapshot(entry, D);
    if (snapshot) return fromSnapshot(entry, snapshot, D);
    if (D.edition === '2024') return recognize2024(entry, D);
    const sheet = isObject(entry.sheet) ? entry.sheet : {};
    const info = isObject(sheet.info) ? sheet.info : {};
    const text = isObject(sheet.text) ? sheet.text : {};
    const sourceLevel = entry.level;
    const report = [];
    const add = (field, label, status, value, source = '') => report.push({field, label, status, value: String(value ?? '').replace(EMOJI, '').replace(/\s+/g, ' ').trim(), source: String(source ?? '')});
    const character = {level: 1, proficiencyChoices: {}};

    if (Array.isArray(entry.warnings) && entry.warnings.some(w => w?.code === 'edition_mismatch')) {
      add('edition', 'Редакция листа', 'check', entry.sourceEdition, 'LSS');
    }

    // Classes -------------------------------------------------------------
    const cls = resolveClasses(entry, sheet, D);
    if (cls.start) character.class = cls.start.id;
    add('class', 'Класс', cls.status, cls.parts.map(p => p.level ? `${p.optionLabel || p.label} ${p.level}` : (p.optionLabel || p.label)).join(' / '), entry.classText);
    for (const part of cls.unknown) add('class_part', 'Класс не распознан', 'missing', part.label, entry.classText);
    const startLabel = cls.start ? cls.start.optionLabel || cls.start.label : '';
    const leftovers = [];

    // Race ---------------------------------------------------------------
    const race = resolveRace(entry.raceText, D.config);
    const raceLabel = race.race ? [race.race.label, race.sub?.label].filter(Boolean).join(' — ') : '';
    if (race.race) {
      character.race = race.race.value;
      if (race.sub) character.race_sub = race.sub.value;
      add('race', 'Раса', race.status, raceLabel, entry.raceText);
    } else if (race.ambiguous) add('race', 'Раса', 'check', `несколько рас с подрасой: ${race.ambiguous.join(', ')}`, entry.raceText);
    else add('race', 'Раса', 'missing', '', entry.raceText);
    if (race.race && race.race.suboptions?.length && !race.sub) add('race_sub', 'Подраса', 'missing', '', entry.raceText);
    leftovers.push(...race.leftovers);

    // Background, alignment ---------------------------------------------------
    const bgText = entry.backgroundText || '';
    const bg = matchWithRemainder(bgText, optionsOf(D.config, 'background'), 4);
    if (bg.option) { character.background = bg.option.value; add('background', 'Предыстория', bg.status, bg.option.label, bgText); }
    else add('background', 'Предыстория', 'missing', '', bgText);
    if (bg.remainder) leftovers.push(bg.remainder);

    applyAlignment(character, info, D, add);

    // Abilities ----------------------------------------------------------
    const levelLines = [...textLines(text.traits), ...textLines(text.features)].slice(0, 10 * MAX_ITEMS);
    const increases = sourceLevel > 1 ? levelIncreases(levelLines) : levelIncreases([]);
    const stats = isObject(sheet.stats) ? sheet.stats : null;
    if (stats) {
      const finals = {};
      for (const [code, id] of Object.entries(ABILITY_CODES)) finals[id] = num(fieldValue(stats[code]?.score ?? stats[code]));
      // Primal Champion: a barbarian of level 20 holds +4 Strength and Constitution on top of every increase.
      if (sourceLevel >= 20 && cls.parts.length === 1 && cls.start?.id === 'barbarian') for (const id of ['strength', 'constitution']) if (finals[id] > 4) finals[id] -= 4;
      for (const [id, n] of Object.entries(increases.bonuses)) finals[id] -= n;
      const solved = solveAbilities({race: character.race, race_sub: character.race_sub}, finals, D);
      character.abilities = solved.abilities;
      character.abilityMethod = solved.method;
      if (solved.feature && character.race === 'human') {
        character.human_feature = solved.feature;
        add('human_feature', 'Вариант человека', solved.check ? 'check' : 'recognized', solved.feature === 'human_alt' ? 'Вариантный человек' : 'Увеличение характеристик', 'LSS');
      }
      if (solved.plan) character.abilityBonusPlan = solved.plan;
      if (Object.keys(solved.choices).length) character.abilityBonusChoices = solved.choices;
      const shown = ABILITY_IDS.map(id => `${finite(solved.abilities[id]) ? solved.abilities[id] : '?'}`).join(', ');
      const label = solved.method === 'standard' ? 'Стандартный набор' : solved.method === 'point_buy' ? 'Покупка характеристик' : 'Вручную';
      add('abilities', 'Характеристики', solved.unresolved || solved.check ? 'check' : 'recognized', `${label}: ${shown} (до расовых бонусов${Object.keys(increases.bonuses).length ? ' и повышений' : ''})`, 'Итоговые значения LSS');
    } else add('abilities', 'Характеристики', 'missing', '', 'stats');

    applyTexts(character, sheet, add);

    // Creation choices -----------------------------------------------------
    const ev = sheetProficiencies(sheet, D);
    const spells = spellEvidence(entry, D, cls.parts.map(p => normalizeLabel(p.optionLabel || p.label)));
    const multiclass = cls.parts.length > 1;
    if (character.class) {
      // Phase A: subclass, ancestry and other non-spell groups to a fixed point. Only set groups are never revisited.
      const traitLines = padLines([...textLines(text.traits), ...textLines(text.features)]);
      const nonSpell = () => {
        let changed = false;
        for (const g of D.creation.getChoices(character, creationContext(character, D))) {
          if (g.section === 'spells' || values(character[g.id]).length) continue;
          if (/^creation_style$/.test(g.id)) {
            const found = namedOptions([...textLines(text.traits), ...textLines(text.features)].filter(line => /^\s*Боевой стиль/i.test(line.slice(0, 40))).slice(0, MAX_ITEMS), ['Боевой стиль'], g.options);
            // Two styles on a sheet (the second class's one) do not say which was first.
            if (found.length === 1) { character[g.id] = found[0]; add(g.id, g.label, 'recognized', g.options.find(o => o.value === found[0]).label, 'LSS: черты'); changed = true; }
          } else if (SUBCLASS_GROUP.test(g.id)) {
            const sub = subclassFor(startLabel, entry.subclassText);
            const hit = matchSubclass(sub, g.options);
            if (hit.option) {
              character[g.id] = hit.option.value;
              add(g.id, g.label, hit.status, hit.option.label, entry.subclassText);
              if (hit.remainder) leftovers.push(hit.remainder);
              changed = true;
            }
          } else if (DRAGON_GROUP.test(g.id)) {
            for (const part of [...leftovers]) {
              const hit = matchOption(part, g.options, 4);
              if (!hit.option) continue;
              character[g.id] = hit.option.value;
              leftovers.splice(leftovers.indexOf(part), 1);
              add(g.id, g.label, hit.status, hit.option.label, entry.raceText || entry.subclassText);
              changed = true;
              break;
            }
            if (!values(character[g.id]).length && ANCESTRY_GROUP.test(g.id)) {
              // The ancestry line of the sheet's traits («Драконье наследие: Медный — кислота»).
              const option = g.options.find(o => hasLabel(traitLines, o.label));
              if (option) { character[g.id] = option.value; add(g.id, g.label, 'recognized', option.label, 'LSS: черты'); changed = true; }
            }
          }
        }
        return changed;
      };
      for (let round = 0; round < 4 && nonSpell(); round++);

      // Phase B: spells, only for a single-class sheet (a multiclass sheet mixes the classes' cards). Excluded: granted cards,
      // racial and automatic spells, so no class pool receives them. Preference: prepared cards first, book cards first for the book.
      const spellRows = new Map();
      if (!multiclass) {
        const raceIds = new Set(raceSpellIds(character, D));
        const automatic = new Set(automaticIds(character, D));
        // Granted cards and automatic spells never enter a class pool. Racial spells (a drow's dancing-lights) rank last:
        // they fill a group only when the class candidates cannot, since a class may legitimately choose the same spell.
        const hardExcluded = new Set([...spells.granted.filter(id => !raceIds.has(id)), ...automatic]);
        for (let pass = 0; pass < 6; pass++) {
          let changed = false;
          // Domain and feat/nature cantrips first: their names come from the subclass or feat lines, and a class cantrip group must not take them.
          const groups = D.creation.getChoices(character, creationContext(character, D)).filter(g => g.section === 'spells')
            .sort((a, b) => Number(!(DOMAIN_CANTRIP_GROUP.test(a.id) || FEAT_SPELL_GROUP.test(a.id))) - Number(!(DOMAIN_CANTRIP_GROUP.test(b.id) || FEAT_SPELL_GROUP.test(b.id))));
          for (const g of groups) {
            const options = new Set(g.options.map(o => o.value));
            const feat = FEAT_SPELL_GROUP.test(g.id) || DOMAIN_CANTRIP_GROUP.test(g.id);
            // A cantrip already held by another cantrip group is not a candidate here.
            const heldElsewhere = new Set(CANTRIP_GROUP.test(g.id) ? groups.filter(h => h.id !== g.id && CANTRIP_GROUP.test(h.id)).flatMap(h => values(character[h.id])) : []);
            const preferred = ids => {
              if (/(^|:)creation_spellbook$/.test(g.id)) return [...ids.filter(id => spells.book.includes(id)), ...ids.filter(id => !spells.book.includes(id))];
              if (PREPARED_GROUP.test(g.id) || /creation_prepared$/.test(g.id)) return [...ids.filter(id => spells.prepared.includes(id)), ...ids.filter(id => !spells.prepared.includes(id))];
              if (DOMAIN_CANTRIP_GROUP.test(g.id)) return [...ids.filter(id => spells.granted.includes(id)), ...ids.filter(id => !spells.granted.includes(id))];
              return ids;
            };
            const tier1 = spells.all.filter(id => options.has(id) && !heldElsewhere.has(id) && (feat || (!hardExcluded.has(id) && !raceIds.has(id))));
            const tier2 = feat ? [] : spells.all.filter(id => options.has(id) && !heldElsewhere.has(id) && raceIds.has(id) && !automatic.has(id));
            const pool = [...preferred(tier1), ...preferred(tier2)];
            if (!pool.length) continue;
            const picks = pool.slice(0, g.count);
            const value = g.count === 1 ? picks[0] : picks;
            spellRows.set(g.id, {pool: pool.length, picks: picks.length, count: g.count, label: g.label, ids: picks, racial: picks.filter(id => raceIds.has(id)).length});
            if (sameList(character[g.id], value)) continue;
            character[g.id] = value;
            changed = true;
          }
          if (!changed) break;
        }
        for (const [id, row] of spellRows) {
          const exact = row.picks === row.count && row.pool === row.count && !row.racial;
          const rest = sourceLevel >= 2 && row.pool > row.picks ? ' Остальные заклинания листа добавятся при восстановлении следующих уровней.' : '';
          const racial = row.racial ? ' Расовое заклинание взято без других кандидатов — проверьте.' : '';
          add(id, row.label, exact ? 'recognized' : 'check', row.ids.map(x => D.levelup.label(x)).join(', ') + (exact ? '' : ' — проверьте заклинания') + racial + rest, 'LSS');
        }
      }

      // Phase C: a value that is no longer an option of its group (the options moved) is dropped.
      for (const g of D.creation.getChoices(character, creationContext(character, D))) {
        const selected = values(character[g.id]);
        if (!selected.length) continue;
        const valid = selected.filter(id => g.options.some(o => o.value === id));
        if (valid.length === selected.length) continue;
        if (valid.length) character[g.id] = g.count === 1 ? valid[0] : valid;
        else delete character[g.id];
      }

      // Proficiencies, then the report of what the sheet could not answer.
      const prof = placeProficiencies(character, ev, D);
      const names = list => list.map(id => D.rules.LABELS[id] || id).join(', ');
      const placed = new Set([...prof.skills, ...prof.tools, ...prof.languages]);
      const unplacedSkills = [...ev.skills].filter(id => !placed.has(id));
      const unplaced = [...ev.all].filter(id => !placed.has(id));
      const proven = list => list.filter(id => ev.all.has(id));
      if (proven(prof.skills).length) add('skills', 'Навыки', unplacedSkills.length ? 'check' : 'recognized', names(proven(prof.skills)), 'LSS');
      if (proven(prof.tools).length) add('tools', 'Инструменты', 'recognized', names(proven(prof.tools)), 'LSS');
      if (proven(prof.languages).length) add('languages', 'Языки', 'recognized', names(proven(prof.languages)), 'LSS');
      if (unplaced.length) add('proficiencies_unplaced', 'Владения из листа без места в выборах', 'check', names(unplaced), 'LSS: проверьте в мастере');
      for (const slot of prof.slots) if (!character.proficiencyChoices[slot.id]) add('proficiency:' + slot.id, slot.label, 'missing', '', 'LSS: в листе нет подходящего владения');

      // Remaining creation groups: the sheet answers none of them, the user chooses (optional groups are not reported).
      const unresolved = D.creation.getChoices(character, creationContext(character, D)).filter(g => !g.optional && !values(character[g.id]).length);
      if (unresolved.some(g => g.section === 'equipment')) add('equipment', 'Снаряжение', 'missing', 'выберите стартовый комплект — инвентарь из LSS сохранится при выгрузке', 'LSS');
      for (const g of unresolved) {
        if (g.section === 'equipment') continue;
        if (SUBCLASS_GROUP.test(g.id) && entry.subclassText) add(g.id, g.label, 'check', subclassFor(startLabel, entry.subclassText), entry.subclassText);
        else add(g.id, g.label, 'missing', '', 'LSS: в листе нет этого выбора');
      }
    }
    if (leftovers.length && character.race) add('race_extra', 'Раса: не распознано', 'check', leftovers.join(', '), entry.raceText);

    // Higher levels: data for the restore plans.
    let restore = null;
    if (sourceLevel >= 2) {
      const plan = levelPlan(entry, cls), restoreLabel = plan.classId ? plan.labels[plan.classId] : '';
      const feats = character.class ? levelFeatNames(levelLines, character, D) : [];
      const lines = [...textLines(text.traits), ...textLines(text.features)];
      const hpMax = num(fieldValue(sheet.vitality?.['hp-max']));
      restore = {
        ...plan, asi: increases.asi, asiList: increases.asiList, featAbility: increases.featAbility, featAbilities: increases.featAbilities, increaseOrder: increases.order, levelFeats: feats,
        subclassText: plan.classId ? plan.subclassTexts[plan.classId] : '',
        hpMax: finite(hpMax) ? hpMax : null,
        spellIds: spells.all,
        prepared: spells.prepared,
        // Two classes share one pile of cards: only the line says whose a spell is, and «granted» proves nothing.
        ...(plan.multiclass ? {byClass: spells.byClass, grants: spells.grants} : {}),
        grantedIds: spells.granted,
        skillIds: [...ev.skills],
        languageIds: [...ev.languages],
        invocationTexts: lines
      };
      if (restore.classId) add('restore', restoreTitle(sourceLevel), 'check', `${restoreLabel}: выборы ${sourceLevel === 2 ? '2-го уровня' : 'уровней'} восстановятся при повышении`, entry.classText);
      else add('restore', restoreTitle(sourceLevel), 'missing', 'Второй класс не распознан — выберите класс при повышении', entry.classText);
      addLevelNotes(add, entry, increases, feats, character);
    }

    return finishImport(entry, character, report, restore);
  }

  function finishImport(entry, character, report, restore, edition) {
    const original = sanitizeWrapper(entry.wrapper, entry.sheet, edition);
    character.lssImport = {
      version: 1,
      sourceLevel: entry.level,
      sourceName: entry.name,
      sourceEdition: entry.sourceEdition,
      importedAt: new Date().toISOString(),
      original: JSON.stringify(original).length > MAX_STORED_CHARS ? null : original,
      report,
      restore,
      warnings: Array.isArray(entry.warnings) ? entry.warnings.map(w => ({code: w.code, message: w.message})) : []
    };
    return {character, report, restore};
  }

  /* Level advancement from the sheet: the pending advancement (step 0). Groups are filled only with sheet evidence:
     a group takes its candidates only when they all fit its remaining room (a choice between several is left to the user).
     Excluded from learning: cards already known or in the book, racial, automatic and granted spells. */
  /* Plan of the next level from the sheet. */
  function buildRestorePlan(character, context, deps) {
    const D = depsOf(deps);
    const restore = character?.lssImport?.restore;
    if (!restore) throw new Error('Нет данных для восстановления уровня: лист 1-го уровня или не распознан.');
    if (!restore.classId) throw new Error(`В листе не распознан класс ${restore.sourceLevel > 2 ? 'следующего' : '2-го'} уровня: выберите повышение вручную.`);
    const L = D.levelup;
    if (!L) throw new Error('LssImport: нужна зависимость правил повышения уровня.');
    const level = L.inspect(character, context).state.level;
    if (restore.entries) {
      const saved = restore.entries[level - 1];
      // The draft and the mark have to name the same class of level 2, or the plan is not to be trusted.
      if (level === 1 && saved && (saved.classId || character.class) !== restore.classId) throw new Error('Класс 2-го уровня не совпадает с записью листа: выберите повышение вручную.');
      return restoreEntry(character, context, D, saved);
    }
    // A draft saved before levels 3–5 holds only the class of level 2.
    let classId = restore.levels ? restore.levels[level - 1] : restore.classId;
    // The classes whose levels are still to be restored, in the order of the plan.
    const waiting = [...(restore.levels || [])];
    let reserved = {};
    if (D.edition === '2024') {
      for (const taken of character.advancement?.entries || []) if (waiting.includes(taken.classId)) waiting.splice(waiting.indexOf(taken.classId), 1);
      reserved = boonLevels(character, D, restore);
      classId = beforeBoons(waiting, reserved) || classId;
    }
    if (!classId) throw new Error('В листе нет данных об этом уровне.');
    const planFor = id => {
      const step = {...restore, classId: id, classLabel: restore.labels?.[id] ?? restore.classLabel, subclassText: restore.subclassTexts?.[id] ?? restore.subclassText};
      return D.edition === '2024' ? restorePlan2024(character, context, D, step) : restorePlan2014(character, context, D, step);
    };
    let plan = planFor(classId);
    // The sheet does not keep the order of the classes. An Expertise in a skill the other class brings has to wait for that class.
    // A class whose remaining levels are all kept for a boon does not stand in.
    const other = D.edition === '2024' && withSpareLevels(waiting.filter(id => id !== classId), reserved);
    if (other && waitsForSkills(character, context, D, plan, restore)) plan = planFor(other);
    return restore.sourceLevel > 2 ? {...plan, ...levelHitPoints(character, context, D, plan, restore, level + 1)} : plan;
  }
  function waitsForSkills(character, context, D, plan, restore) {
    const held = D.rules.resolveProficiencies(character, D.levelup.derive(character, context, context.baseExtras || {}));
    const later = (restore.expertiseIds || []).filter(id => !(held.expertise || []).includes(id) && !(held.skills || []).includes(id));
    return later.length > 0 && D.levelup.getChoices(character, plan, context).some(g => /expertise/.test(g.id) && !/^feat_/.test(g.id) && values(plan.choices[g.id]).length < g.count);
  }
  /* Epic Boons ask for character level 19, and the sheet says neither which class took one nor at which of its levels. So the class
     levels that can hold them are kept for the end: a level that brings a feat, with no more levels of its class after it than
     the character has after level 19. Two boons need two classes that end on such a level. */
  function boonLevels(character, D, restore) {
    const boons = unique((restore.lines || []).map(line => /^Черта: (Дар [^:]{1,60}):/.exec(line)?.[1]).filter(Boolean)).length;
    if (!boons || restore.sourceLevel < 19) return {};
    const found = unique([...(restore.levels || [])].reverse().concat(character.class)).flatMap(id => {
      const final = (restore.levels || []).filter(x => x === id).length + (id === character.class ? 1 : 0);
      for (let after = 0; after <= (boons > 1 ? 0 : restore.sourceLevel - 19); after++) if (D.levelup.asiAt?.(id, final - after)) return [{id, after}];
      return [];
    });
    return Object.fromEntries(found.sort((x, y) => x.after - y.after).slice(0, boons).map(({id, after}) => [id, after + 1]));
  }
  // The first class still waiting that has levels besides the ones kept for the boons.
  function withSpareLevels(waiting, reserved) {
    return waiting.find(id => waiting.filter(x => x === id).length > (reserved[id] || 0));
  }
  // The same, and once only reserved levels are left, the first of them.
  function beforeBoons(waiting, reserved) {
    return withSpareLevels(waiting, reserved) || waiting[0];
  }
  // The exact entry of the creator's mark, set on the foundation of the draft as it is now.
  function restoreEntry(character, context, D, saved) {
    if (!saved) throw new Error('В листе нет данных об этом уровне.');
    const L = D.levelup;
    let p = L.begin(character, context);
    const classId = saved.classId || character.class;
    if (classId !== (p.classId || character.class)) p = L.selectClass(character, p, classId, context);
    p = {...p, hp: copyDeep(saved.hp), choices: copyDeep(saved.choices)};
    if (L.normalize) p = L.normalize(character, p, context);
    return {...p, lssHpInferred: true, step: 0};
  }
  // Above level 2 the sheet's total cannot be split: every level takes the average and the last one takes the difference, when a die allows it.
  function levelHitPoints(character, context, D, plan, restore, to) {
    const L = D.levelup, die = L.hpGain(character, plan, context).die, average = {hp: {mode: 'average', value: die / 2 + 1}, lssHpInferred: false};
    if (to < restore.sourceLevel || !finite(restore.hpMax)) return average;
    try {
      const {lssHpInferred, step, ...pending} = plan;
      const next = L.commit(character, {...pending, hp: average.hp}, context);
      const after = D.rules.derivedStats(next, L.derive(next, context, context.baseExtras || {})).hp;
      const raw = average.hp.value + restore.hpMax - after;
      return Number.isInteger(raw) && raw >= 1 && raw <= die ? {hp: {mode: raw === average.hp.value ? 'average' : 'roll', value: raw}, lssHpInferred: true} : average;
    } catch (error) { return average; } // Choices are still open: the hit points stay average.
  }

  function restorePlan2014(character, context, D, restore) {
    const L = D.levelup;
    let p = L.begin(character, context);
    if (restore.classId !== character.class) p = L.selectClass(character, p, restore.classId, context);
    const state = L.inspect(character, context).state;
    const racial = new Set(raceSpellIds(character, D));
    // Signature spells are granted cards too, yet they were learnt into the book at some level.
    const signed = new Set(namedOnLine(restore.invocationTexts || [], LINE_PICKS.signature_spells, 'signature_spells', (restore.spellIds || []).map(id => ({value: id, label: L.label(id)}))));
    const granted = new Set([...(restore.grantedIds || [])].filter(id => !racial.has(id) && !signed.has(id)));
    const automatic = new Set(automaticIds(character, D));
    const learnExcluded = new Set([...granted, ...automatic, ...values(state.known), ...values(state.book), ...values(state.cantrips)]);
    const prepareExcluded = new Set([...[...(restore.grants || [])].filter(id => !racial.has(id)), ...(restore.grants ? [] : granted), ...automatic]);
    const spellOrder = restore.spellIds || [];
    const preparedOrder = restore.prepared && restore.prepared.length ? restore.prepared : spellOrder;
    // The class of this level and the other classes of the hero, as the spell lines name them.
    const sourceOf = id => normalizeLabel(restore.labels?.[id] || ''), ownSource = sourceOf(p.classId || restore.classId);
    const own = restore.byClass?.[ownSource];
    const othersPrepared = new Set(Object.keys(restore.labels || {}).map(sourceOf).filter(name => name !== ownSource).flatMap(name => restore.byClass?.[name]?.prepared || []));
    const texts = (restore.invocationTexts || []).map(t => normalizeLabel(t));
    const inText = label => {
      const n = normalizeLabel(label);
      return n.length >= 4 && texts.some(t => (' ' + t + ' ').includes(' ' + n + ' '));
    };
    const subclassText = restore.subclassText || '';
    const remainder = /\(([^()]+)\)\s*$/.exec(subclassText)?.[1] || '';
    const heldSkills = new Set(context.proficiencies?.skills || []);
    const heads = new Set((restore.invocationTexts || []).map(t => normalizeLabel(t.split(':')[0])));
    // Increases already taken at earlier levels are used up. A draft saved before 3.9 holds only `asi`.
    const used = (character.advancement?.entries || []).filter(x => x.choices?.asi_mode && x.choices.asi_mode !== 'feat').length;
    let increase = (restore.asiList || (restore.asi ? [restore.asi] : []))[used];
    // A feat that raised a score and stands before the next increase line belongs to this level: the lines keep the level order.
    const order = [...(restore.increaseOrder || [])], queue = [...(restore.levelFeats || [])];
    for (const {choices} of character.advancement?.entries || []) if (choices?.asi_mode) {
      const feat = choices.asi_mode === 'feat', taken = D.creation.FEATS[values(choices.feat)[0]];
      const ability = values(taken?.fixed)[0] || values(choices.feat_ability)[0];
      const at = order.findIndex(x => feat ? ability !== undefined && x.ability === ability : x.asi);
      if (at >= 0) order.splice(at, 1);
      if (feat && queue.includes(taken?.label)) queue.splice(queue.indexOf(taken.label), 1);
    }
    if (order[0]?.ability && queue.length) increase = null;
    // The same for feats: each one uses up the first line with its ability, fixed or chosen.
    const featAbilities = [...(restore.featAbilities || (restore.featAbility ? [restore.featAbility] : []))];
    if (restore.featAbilities) for (const {choices} of character.advancement?.entries || []) if (choices?.asi_mode === 'feat') {
      const at = featAbilities.indexOf(values(D.creation.FEATS[values(choices.feat)[0]]?.fixed)[0] || values(choices.feat_ability)[0]);
      if (at >= 0) featAbilities.splice(at, 1);
    }

    const step = spellPhase => {
      let changed = false;
      const groups = L.getChoices(character, p, context);
      const active = new Set(groups.map(g => g.id));
      for (const key of Object.keys(p.choices)) if (!active.has(key)) delete p.choices[key];
      for (const g of groups) {
        if (REPLACEMENT_GROUP.test(g.id)) continue;
        const isSpell = g.section === 'spells';
        if (isSpell !== spellPhase) continue;
        const selected = values(p.choices[g.id]);
        if (selected.length >= g.count) continue;
        const opts = new Set(g.options.map(o => o.value));
        let cands = [];
        if (/(^|:)asi_mode$/.test(g.id)) {
          cands = increase ? [increase.mode] : queue.length ? ['feat'] : [];
        } else if (/(^|:)asi_ability$/.test(g.id)) {
          cands = (increase?.ids || []).filter(id => opts.has(id));
        } else if (/(^|:)feat$/.test(g.id)) {
          // Feats of earlier levels are no longer offered; the first of the rest in sheet order belongs to this level.
          cands = queue.map(label => g.options.find(o => o.label === label)?.value).filter(Boolean).slice(0, 1);
        } else if (/(^|:)feat_ability$/.test(g.id)) {
          cands = featAbilities.filter(id => opts.has(id)).slice(0, 1);
        } else if (SUBCLASS_GROUP.test(g.id)) {
          const hit = matchSubclass(subclassText, g.options);
          if (hit.option) cands = [hit.option.value];
        } else if (DRAGON_GROUP.test(g.id)) {
          const hit = remainder ? matchOption(remainder, g.options, 4) : {option: null};
          if (hit.option) cands = [hit.option.value];
        } else if (INVOCATION_GROUP.test(g.id)) {
          // An invocation is a trait line whose name (before the colon) is the invocation label.
          cands = g.options.filter(o => heads.has(normalizeLabel(o.label))).map(o => o.value);
          // Our own export lists them on one line in the order taken: the first ones not taken by an earlier level are these.
          if (!cands.length) cands = namedOnLine(restore.invocationTexts || [], 'Воззвания', 'invocations', g.options).slice(0, g.count - selected.length);
        } else if (LINE_PICKS[g.id.split(':').pop()]) {
          const key = g.id.split(':').pop();
          cands = namedOnLine(restore.invocationTexts || [], LINE_PICKS[key], key, g.options);
          if (REPEATED_PICKS.has(key)) cands = cands.filter(id => !selected.includes(id)).slice(0, g.count - selected.length);
          // A Magical Secrets spell replaced later has left the line: the sheet's other spells make up the number.
          if ((key === 'secrets_10' || key === 'secrets_14' || key === 'secrets_18') && cands.length < g.count - selected.length) cands = [...new Set([...cands, ...spellOrder.filter(id => opts.has(id) && !learnExcluded.has(id) && !racial.has(id) && !selected.includes(id))])].slice(0, g.count - selected.length);
        } else if (/(^|:)enemy_language_(?:new|14)$/.test(g.id)) {
          cands = (restore.languageIds || []).filter(id => opts.has(id));
        } else if (STYLE_GROUP.test(g.id)) {
          cands = g.options.filter(o => inText(o.label)).map(o => o.value);
        } else if (ENTRY_SKILL_GROUP.test(g.id)) {
          const skills = (restore.skillIds || []).filter(id => opts.has(id) && !heldSkills.has(id));
          if (skills.length === 1) cands = skills;
        } else if (isSpell && BONUS_CANTRIP_GROUP.test(g.id)) {
          // Subclass bonus cantrips (Land druid, Illusion wizard) are exported as granted cards: they are the candidates here.
          const bonusExcluded = new Set([...automatic, ...values(state.known), ...values(state.book), ...values(state.cantrips)]);
          cands = (restore.grantedIds || []).filter(id => opts.has(id) && !bonusExcluded.has(id) && !racial.has(id));
        } else if (isSpell) {
          const prepared = PREPARED_GROUP.test(g.id);
          const excluded = prepared ? prepareExcluded : learnExcluded;
          const src = prepared ? preparedOrder : spellOrder;
          // Class candidates first; racial spells only when the class candidates cannot fill the group.
          const order = list => [...list.filter(id => opts.has(id) && !excluded.has(id) && !racial.has(id)), ...list.filter(id => opts.has(id) && !excluded.has(id) && racial.has(id))];
          cands = order(src);
          if (prepared && own?.prepared.length) {
            // The lines of this class first; a card no other class claims (added on the site) only fills what they leave open.
            cands = order(own.prepared);
            if (cands.length < g.count - selected.length) cands = order([...own.prepared, ...src.filter(id => !othersPrepared.has(id))]);
          }
        }
        cands = [...new Set(cands)].filter(id => !selected.includes(id));
        // An artificer gains one cantrip at 10 and one at 14: the text does not say which came first, and either order ends the same.
        if (p.classId === 'artificer' && g.id.split(':').pop() === 'new_cantrip' && cands.length === 2) cands = cands.slice(0, 1);
        if (!cands.length || cands.length > g.count - selected.length) continue;
        p.choices[g.id] = g.count === 1 ? cands[0] : [...selected, ...cands];
        changed = true;
      }
      return changed;
    };
    for (let round = 0; round < 8; round++) {
      const a = step(false);
      const b = step(true);
      if (!a && !b) break;
    }

    // HP: hp-max of the sheet minus the level-1 maximum, inverted through levelHp (the plan flag lssHpInferred is set here; the UI clears it on a manual HP change and strips it before commit).
    const base = L.derive(character, context, context.baseExtras || {});
    const hpBefore = D.rules.derivedStats(character, base).hp;
    const info = L.hpGain(character, p, context);
    const inferred = inferHpRoll({hpMax: restore.hpMax, hpBefore, constitutionMod: info.constitution, bonus: info.bonus, die: info.die});
    p.hp = inferred || {mode: 'average', value: info.die / 2 + 1};
    p.lssHpInferred = !!inferred;
    return {...p, step: 0};
  }

  /* Inverse of R.levelHp = max(1, raw + CON) + bonus. Returns {mode, value} for a single raw die result (1..die),
     'average' when the result is die/2 + 1, and null when the gain does not determine one result (floor at 1 with several raw values)
     or when it is out of range. */
  function inferHpRoll({hpMax, hpBefore, constitutionMod, bonus = 0, die} = {}) {
    if (![hpMax, hpBefore, constitutionMod, bonus, die].every(finite) || die < 2) return null;
    const inner = hpMax - hpBefore - bonus;
    if (inner < 1) return null;
    let raw;
    if (inner > 1) raw = inner - constitutionMod;
    else {
      const candidates = [];
      for (let r = 1; r <= die; r++) if (r + constitutionMod <= 1) candidates.push(r);
      if (candidates.length !== 1) return null;
      raw = candidates[0];
    }
    if (!Number.isInteger(raw) || raw < 1 || raw > die) return null;
    return {mode: raw === die / 2 + 1 ? 'average' : 'roll', value: raw};
  }

  /* ---------- 2024 ----------
     The same two steps for the 2024 rules. Spells are read by their Russian label or English name in the text and by
     their cards of the 2024 catalogue (2014 ids mean nothing here), features by the «Умение: Выбор» lines our export writes, everything else by labels.
     What the sheet does not answer stays unset and is listed. */
  const ABILITY_LABELS_2024 = {сила: 'strength', ловкость: 'dexterity', телосложение: 'constitution', интеллект: 'intelligence', мудрость: 'wisdom', харизма: 'charisma'};
  const ABILITY_NAMES_2024 = {strength: 'Сила', dexterity: 'Ловкость', constitution: 'Телосложение', intelligence: 'Интеллект', wisdom: 'Мудрость', charisma: 'Харизма'};
  // Longest part of a line that is parsed: the rest of a long line is description.
  const MAX_LINE = 400;
  const MAX_ITEMS = 200;

  // Spell names of the 2024 catalogue: the Russian label and the English name, which is the id with spaces.
  function spellIndex2024(D) {
    const names = new Map(), labels = new Map();
    const put = (name, id) => { const n = normalizeLabel(name); if (n && !names.has(n)) names.set(n, id); };
    for (const [id, label] of Object.entries(D.creation.SPELL_NAMES || {})) labels.set(id, label);
    for (const [id, spell] of Object.entries(D.spellData)) if (spell?.label) labels.set(id, spell.label);
    for (const [id, label] of labels) { put(label, id); put(id.replace(/-/g, ' '), id); }
    return {names, label: id => labels.get(id) || id};
  }

  /* Spell lines of a sheet: {id, cat, status, ability}. cat is the kind of source our export names (class, feat, tome, species,
     invocation, other) or null for a free-text line. spells-level-N blocks may list bare names; the attacks block needs a spell word
     or a bracketed English name, since weapons share names with spells («Дубинка»). */
  function spellLines2024(sheet, classLabels, index) {
    const out = [];
    const find = name => index.names.get(normalizeLabel(name));
    const category = source => !source ? null : classLabels.includes(source) ? 'class' : source.startsWith('посвященный в магию') || source.startsWith('черта') ? 'feat'
      : source === 'книга теней' ? 'tome' : source === 'вид' ? 'species' : source.startsWith('воззвание') ? 'invocation' : source.startsWith('боевой стиль') ? 'style' : 'other';
    const STATUSES = ['заговор', 'подготовлено', 'книга заклинаний', 'от вида', 'черта', 'воззвание', 'ритуал', 'умение', 'известно'];
    const blocks = [...Object.keys(sheet.text || {}).filter(k => /^spells-level-\d+$/.test(k)).sort(), 'attacks'];
    for (const key of blocks) {
      const loose = key !== 'attacks';
      for (const full of textLines(sheet.text?.[key]).slice(0, 10 * MAX_ITEMS)) {
        const line = full.slice(0, MAX_LINE);
        const list = /^(заговоры|заклинания|подготовленные|подготовлено|книга)[^:(]{0,40}:/i.exec(line);
        if (list) {
          const head = normalizeLabel(list[1]);
          const status = head.startsWith('подготовл') ? 'подготовлено' : head === 'книга' ? 'книга заклинаний' : null;
          for (const token of full.slice(list[0].length).split(/[,;]/).slice(0, MAX_ITEMS)) {
            const id = find(token.slice(0, MAX_LABEL).replace(/[\s.]+$/, ''));
            if (id) out.push({id, cat: null, status, ability: null});
          }
          continue;
        }
        // A spells block of free text may list bare names: «Щит, Доспехи мага».
        if (loose && /[,;]/.test(line) && !/[([:]/.test(line)) {
          for (const token of full.split(/[,;]/).slice(0, MAX_ITEMS)) { const id = find(token.slice(0, MAX_LABEL).replace(/[\s.]+$/, '')); if (id) out.push({id, cat: null, status: null, ability: null}); }
          continue;
        }
        const open = line.indexOf('(');
        const cut = line.search(/[([:—]/);
        const bracket = /\[([^[\]]{2,80})\]/.exec(line);
        // «Слово силы: смерть» carries a colon in its own name.
        const named = line.slice(0, line.search(/[([—]|$/)).trim();
        const id = (bracket && find(bracket[1])) || find(named) || find(cut < 0 ? line : line.slice(0, cut));
        if (!id) continue;
        const parts = open < 0 ? [] : line.slice(open + 1).split(';', 4);
        const level = normalizeLabel((parts[0] || '').split(')')[0]);
        const ours = /^(?:заговор|\d\s?й уровень|\d уровень)$/.test(level) && parts.length > 2;
        if (!ours && !loose && !(bracket && find(bracket[1])) && !/заговор|уровень|круг/i.test(parts.join(';').split(')')[0])) continue;
        let source = ours ? normalizeLabel(parts[1]) : null;
        const statusText = ours ? normalizeLabel(parts[2].split(')')[0]) : '';
        const status = STATUSES.includes(statusText) ? statusText : /подготовлен/i.test(line) ? 'подготовлено' : null;
        if (source !== null && category(source) === 'other' && !STATUSES.includes(statusText)) source = null;
        const ability = ours && parts[3] ? ABILITY_LABELS_2024[normalizeLabel(parts[3].split(',')[0])] || null : null;
        // Older exports ask for the card on every line: a card of such a spell was added by hand and says nothing about the rest.
        out.push({id, cat: category(source), source, status, ability, ...(ours && !/— карточк(?:у добавьте|и нет в каталоге)/.test(full) ? {carded: true} : {})});
      }
    }
    return out;
  }

  /* Cards of the 2024 catalogue laid over the spell lines. The cards are the sheet's current state: on the site the player prepares another spell of the
     book, removes a card or adds one, and the text of our export stays as it was. Returns {lines, total, known, extra}: `known` are our ids of the
     recognised cards, `extra` those that no line names. The `granted` list is never read as «given by a feature»: our export of a multiclass hero grants every card. */
  function cardLines2024(entry, lines, parts, D) {
    const spells = isObject(entry.wrapper?.spells) ? entry.wrapper.spells : {};
    const abilities = isObject(entry.sheet?.spellsInfo?.abilities) ? entry.sheet.spellsInfo.abilities : {};
    const reverse = new Map(Object.entries(D.spellIds).map(([ours, lss]) => [lss, ours]));
    const ids = {prepared: values(spells.prepared), book: values(spells.book), slotless: values(spells.slotless), granted: values(spells.granted).map(grant => (isObject(grant) ? grant.id : grant))};
    const has = Object.fromEntries(Object.entries(ids).map(([key, list]) => [key, new Set(list.map(id => reverse.get(id)).filter(Boolean))]));
    const known = unique([...has.prepared, ...has.book, ...has.slotless, ...has.granted]), seen = new Set(known);
    const total = unique(Object.values(ids).flat().filter(id => typeof id === 'string' && id)).length;
    if (!known.length) return {lines, total, known, extra: []};
    const count = new Map();
    for (const line of lines) count.set(line.id, (count.get(line.id) || 0) + 1);
    const status = id => (!D.spellData[id]?.level ? 'заговор' : has.prepared.has(id) ? 'подготовлено' : has.book.has(id) ? 'книга заклинаний' : null);
    const out = lines.map(line => {
      if (!line.carded || !Object.hasOwn(D.spellIds, line.id)) return line;
      if (!seen.has(line.id)) return {...line, status: null, removed: true};
      // One line, so the card belongs to that source: the lists tell a prepared spell from one that is only in the book.
      // A book spell our export granted is cast for free by a feature: its card sits among the prepared ones, yet the hero has not prepared it.
      if (line.status === 'книга заклинаний' && has.granted.has(line.id)) return line;
      return line.cat === 'class' && count.get(line.id) === 1 && ['подготовлено', 'книга заклинаний'].includes(line.status) && status(line.id) ? {...line, status: status(line.id)} : line;
    });
    const extra = known.filter(id => !count.has(id)), level = id => D.spellData[id]?.level || 0;
    for (const id of extra) {
      const code = abilities[Object.hasOwn(D.spellIds, id) ? D.spellIds[id] : ''];
      const line = {id, cat: null, source: null, status: status(id), ability: Object.hasOwn(ABILITY_CODES, code) ? ABILITY_CODES[code] : null, card: true};
      // A card does not name its class: on a multiclass sheet it counts only when one of the classes has the spell on its list.
      if (parts.length > 1) {
        const owners = parts.filter(part => part.id && D.creation.spellList(part.id, level(id)).includes(id));
        Object.assign(line, owners.length === 1 ? {cat: 'class', source: normalizeLabel(owners[0].optionLabel || owners[0].label)} : {cat: 'other'});
      }
      out.push(line);
    }
    return {lines: out, total, known, extra};
  }

  /* Options named by lines «Умение: Выбор: описание» (our export), or by lines headed by the choice's own name (free text).
     Returns values in line order, each once; a line names at most the longest matching option. */
  function namedOptions(lines, prefixes, options) {
    const named = lineMatcher(prefixes, options);
    return [...new Set(lines.map(named).filter(value => value !== null))];
  }
  // The same for one line at a time, with the option names prepared once: line -> value or null.
  function lineMatcher(prefixes, options) {
    const heads = prefixes.map(normalizeLabel);
    // A bound choice («Мучительный взрыв: Мистический заряд») needs its name at the start and its target anywhere in the line.
    const known = options.filter(o => o.value !== 'none').map(o => {
      const [head, target] = String(o.value).includes(':') ? String(o.label).split(/: (.*)/) : [o.label];
      return {value: o.value, need: target ? normalizeLabel(target) : '',
        names: [normalizeLabel(head), normalizeLabel(String(o.value).split(':')[0].replace(/[-_]/g, ' '))].filter(n => n.length >= 3)};
    });
    return full => {
      const line = full.slice(0, MAX_LINE);
      const colon = line.indexOf(':');
      const prefixed = colon > 0 && heads.includes(normalizeLabel(line.slice(0, colon)));
      const body = prefixed ? line.slice(colon + 1) : line;
      const whole = normalizeLabel(body);
      const head = normalizeLabel(body.split(/[:—(.[]/)[0]);
      // «Божественный орден (Защитник)», «Боевой стиль — Оборона».
      const tail = prefixed ? null : /^([^:—(]{3,60})[:—(]\s*([^:—().;]{3,60})/.exec(body);
      const second = tail && heads.includes(normalizeLabel(tail[1])) ? normalizeLabel(tail[2]) : null;
      let best = null, size = 0;
      for (const o of known) for (const n of o.names) {
        if (n.length + o.need.length <= size || !(head === n || whole === n || second === n || (prefixed && whole.startsWith(n + ' ')))) continue;
        if (o.need && !(' ' + whole + ' ').includes(' ' + o.need + ' ')) continue;
        best = o.value;
        size = n.length + o.need.length;
      }
      return best;
    };
  }

  // «Черта: Бдительный: … (Человек)», or a free line headed by the feat's name; `origin` is the grant our export names in the last parentheses.
  function featMentions(lines, D) {
    const options = Object.entries(D.creation.FEATS).map(([value, feat]) => ({value, label: feat.label}));
    const named = lineMatcher(['Черта'], options);
    const out = [];
    for (const line of lines) {
      const id = named(line);
      if (!id) continue;
      const end = line.trimEnd();
      const open = end.endsWith(')') ? end.lastIndexOf('(') : -1;
      const note = open < 0 ? '' : normalizeLabel(end.slice(open + 1, -1).slice(0, 80));
      const list = ['cleric', 'druid', 'wizard'].find(c => note === normalizeLabel(D.creation.CLASS_LABELS?.[c] || ''));
      out.push({id, origin: note === 'человек' ? 'human' : note === 'предыстория' ? 'background' : null, list: list || null});
    }
    return out;
  }

  // Weapon labels of the «Оружейное мастерство: A — приём; B — приём» lines.
  function masteryNames(lines, options) {
    const byName = new Map();
    for (const o of options) for (const n of [o.label, o.value.replace(/-/g, ' ')]) byName.set(normalizeLabel(n), o.value);
    const found = [];
    for (const line of lines) {
      const m = /(?:оружейное мастерство|weapon mastery)/i.exec(line.slice(0, MAX_LINE));
      if (!m) continue;
      for (const token of line.slice(m.index + m[0].length, m.index + MAX_LINE).split(/[:;,.]/)) {
        const id = byName.get(normalizeLabel(token.split(/[—–(]|\s-\s/)[0]));
        if (id && !found.includes(id)) found.push(id);
      }
    }
    return found;
  }

  // Pact weapon: «Оружие договора: кинжал» (attack line or weapon row).
  function pactWeaponNames(sheet, lines, options) {
    const rows = values(sheet.weaponsList).map(w => (isObject(w) ? plainText(w.name) : ''));
    const found = [];
    for (const line of [...lines, ...textLines(sheet.text?.attacks), ...rows]) {
      const m = /^оружие договора\s*:\s*([^:(]{2,60})/i.exec(line.slice(0, MAX_LINE));
      if (!m) continue;
      const hit = options.find(o => normalizeLabel(o.label) === normalizeLabel(m[1]));
      if (hit && !found.includes(hit.value)) found.push(hit.value);
    }
    return found;
  }

  // Equipment lines «Предмет × 2» as a sorted multiset of normalized names.
  function sheetItems(sheet) {
    const items = new Map();
    for (const full of textLines(sheet.text?.equipment).slice(0, MAX_ITEMS)) {
      const line = full.slice(0, MAX_LABEL);
      const m = /[×xх]\s*(\d{1,4})$/.exec(line);
      const name = normalizeLabel(m ? line.slice(0, m.index) : line);
      if (name) items.set(name, (items.get(name) || 0) + (m ? Number(m[1]) : 1));
    }
    return items;
  }
  const itemKey = entries => [...entries].map(([name, count]) => `${name}*${count}`).sort().join('|');

  /* Starting kits are taken only when the sheet lists exactly the items and the gold of one pair of packages.
     Returns null, or {sure}: false when two instruments could have come from either source. */
  function matchEquipment(character, sheet, D, ev) {
    const items = sheetItems(sheet);
    const gold = num(fieldValue(sheet.coins?.gp));
    const wanted = itemKey(items);
    const groups = D.creation.getChoices(character, creationContext(character, D));
    const optionsFor = id => groups.find(g => g.id === id)?.options.map(o => o.value) || [];
    const classKits = optionsFor('creation_equipment'), bgKits = optionsFor('creation_background_equipment');
    if (!classKits.length || !bgKits.length || !finite(gold)) return null;
    const toolsIn = ids => ids.filter(id => items.has(normalizeLabel(D.rules.TOOLS[id] || '')));
    const instruments = [undefined, ...toolsIn(D.rules.INSTRUMENTS)], sets = [undefined, ...toolsIn(D.rules.GAMING_SETS)];
    // The tool a kit takes from a proficiency choice (background tool, monk tool) is the one the sheet lists.
    const backgroundSlot = `background:${character.background}:0:0`, classSlot = 'class:monk:1:0';
    const listed = [undefined, ...toolsIn([...ev.tools])];
    const hits = [];
    let trials = 0;
    for (const kit of classKits) for (const bgKit of bgKits) for (const instrument of instruments) for (const set of sets) for (const tool of listed) for (const own of character.class === 'monk' ? listed : [undefined]) {
      if (++trials > 3000) return null;
      if (tool && tool === own) continue;
      const trial = {...character, creation_equipment: kit, creation_background_equipment: bgKit, creation_instrument: instrument, creation_gaming_set: set,
        proficiencyChoices: {...character.proficiencyChoices, ...(tool ? {[backgroundSlot]: tool} : {}), ...(own ? {[classSlot]: own} : {})}};
      const list = D.creation.getEquipment(trial);
      if (itemKey(new Map(list.map(i => [normalizeLabel(i.label), i.quantity]))) !== wanted) continue;
      if (D.creation.derive(trial, creationContext(trial, D)).money.gp !== gold) continue;
      const needed = new Set(D.creation.getChoices(trial, creationContext(trial, D)).map(g => g.id));
      const fields = {creation_equipment: kit, creation_background_equipment: bgKit,
        ...(instrument && needed.has('creation_instrument') ? {creation_instrument: instrument} : {}), ...(set && needed.has('creation_gaming_set') ? {creation_gaming_set: set} : {})};
      hits.push({kits: `${kit} ${bgKit}`, fields, slots: [[backgroundSlot, tool], [classSlot, own]].filter(([, value]) => value), key: JSON.stringify([fields, tool, own])});
    }
    if (new Set(hits.map(h => h.kits)).size !== 1) return null;
    const [{fields, slots}] = hits;
    Object.assign(character, fields);
    const fits = () => D.rules.resolveProficiencies(character, D.creation.derive(character, creationContext(character, D))).slots;
    for (const [id, tool] of slots) {
      if (!fits().some(s => s.id === id && s.options.includes(tool))) continue;
      for (const [other, value] of Object.entries(character.proficiencyChoices)) if (value === tool && other !== id) delete character.proficiencyChoices[other];
      character.proficiencyChoices[id] = tool;
    }
    // Trials that differ only by a tool the kit does not use are one answer.
    return {sure: new Set(hits.map(h => JSON.stringify([h.fields, D.creation.getEquipment({...character, ...h.fields, proficiencyChoices: {...character.proficiencyChoices, ...Object.fromEntries(h.slots)}})]))).size === 1};
  }

  // What later levels add to the armour class, as far as the sheet names it: the Unarmored Defense of the other classes, the formulas of
  // the Dance and Draconic subclasses, the Defense style in armour.
  function laterArmor(character, others, lines, defense) {
    const has = name => lines.some(line => line.startsWith(name + ':'));
    const acFormulas = [];
    if (has('Ослепительные фуэте')) acFormulas.push({label: 'Защита без доспехов (танец)', abilities: ['dexterity', 'charisma'], shield: false});
    if (has('Драконья устойчивость')) acFormulas.push({label: 'Драконья устойчивость', abilities: ['dexterity', 'charisma'], shield: true});
    // The monk's line names the speed bonus. It tells armour from none only while nothing else on the sheet changes the speed.
    const other = lines.some(line => /^(?:Быстрое передвижение|Аура рвения|Вездеходность|Черта: Быстрый|Черта: Дар скорости):/.test(line));
    const monk = !other && lines.map(line => /^Движение без доспехов: Без доспеха и щита скорость увеличена на (\d{2}) /.exec(line)).find(Boolean);
    return {unarmoredDefense: [character.class, ...others].filter(Boolean), acFormulas, defense, monkSpeed: monk ? Number(monk[1]) : 0};
  }

  // Worn armour and shield are proven by the sheet's armour class when only one combination gives it. The armour class of the sheet
  // already holds the ability increases of later levels, so the level-1 trials get them too.
  function matchArmor(character, sheet, D, increases = {}, later = null) {
    const raised = character.abilities && Object.fromEntries(Object.entries(character.abilities).map(([id, score]) => [id, score + (increases[id] || 0)]));
    const ac = num(fieldValue(sheet.vitality?.ac));
    const groups = D.creation.getChoices(character, creationContext(character, D));
    const armor = groups.find(g => g.id === 'creation_worn_armor'), shield = groups.find(g => g.id === 'creation_shield_equipped');
    if (!armor && !shield) return;
    const hits = [];
    for (const worn of armor ? armor.options.map(o => o.value) : [null]) for (const held of shield ? shield.options.map(o => o.value) : [null]) {
      const trial = {...character, ...(raised ? {abilities: raised} : {}), ...(worn ? {creation_worn_armor: worn} : {}), ...(held ? {creation_shield_equipped: held} : {})};
      const extras = D.creation.derive(trial, creationContext(trial, D));
      // The only armour bonus of creation is the Defense style of a level-1 fighter: the same style is not added again.
      const added = later && {unarmoredDefense: later.unarmoredDefense, acFormulas: [...(extras.acFormulas || []), ...later.acFormulas], acBonus: extras.acBonus || (later.defense && worn && worn !== 'none' ? 1 : 0)};
      const stats = D.rules.derivedStats(trial, added ? {...extras, ...added} : extras);
      const free = (!worn || worn === 'none') && held !== 'yes';
      if (stats.ac === ac) hits.push({worn, held, speed: stats.speed + (free ? later?.monkSpeed || 0 : 0)});
    }
    const speed = num(fieldValue(sheet.vitality?.speed));
    const fast = later?.monkSpeed ? hits.filter(h => h.speed === speed) : [];
    if (fast.length) hits.splice(0, hits.length, ...fast);
    const only = field => new Set(hits.map(h => h[field])).size === 1 ? hits[0][field] : null;
    if (armor && only('worn')) character.creation_worn_armor = only('worn');
    if (shield && only('held')) character.creation_shield_equipped = only('held');
  }

  /* Spell groups filled from the sheet's spell lines: lines naming the group's source first, then free-text lines.
     Returns {rows: Map(group id -> report data), used: ids}. */
  function fillSpells2024(character, spells, D, ownClass, subclassText, classLevel) {
    /* A school savant takes spells of its school at later levels: the first spellbook leaves those levels enough of them. */
    const words = normalizeLabel(subclassText), savant = character.class === 'wizard' && D.levelup.subclasses('wizard').find(s => words.includes(normalizeLabel(s.label)));
    const school = savant && D.levelup.savantSchool(savant.id), needed = school ? D.levelup.savantSpells(classLevel) : 0;
    const species = new Set(D.creation.raceSpells(character).map(s => s.id));
    const rows = new Map();
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      const taken = new Set();
      rows.clear();
      const groups = D.creation.getChoices(character, creationContext(character, D)).filter(g => g.section === 'spells');
      for (const g of groups) {
        const name = g.id.replace(/^creation_/, '');
        const cat = /_magic_(?:cantrips|spell)$/.test(name) ? 'feat' : name.startsWith('tome_') ? 'tome' : 'class';
        const options = new Set(g.options.map(o => o.value));
        // The spellbook and the prepared list share lines; every other group takes its own line.
        const shared = name === 'spellbook' || name === 'prepared';
        const usable = line => options.has(line.id) && (shared || !taken.has(line))
          && !(name === 'prepared' && line.status === 'книга заклинаний') && !(cat === 'class' && !ownClass && line.cat === null);
        const tagged = spells.filter(line => line.cat === cat && usable(line) && !line.removed);
        // A sheet of our own export names every source: free-text lines only serve sheets that do not.
        const free = spells.filter(line => line.cat === null && usable(line) && !species.has(line.id));
        const spare = spells.filter(line => line.cat === null && usable(line) && species.has(line.id));
        if (name === 'prepared') free.sort((a, b) => Number(b.status === 'подготовлено') - Number(a.status === 'подготовлено'));
        const pool = [];
        // A spell whose card was removed on the site is taken only when nothing else fills the place.
        const gone = tagged.length + free.length < g.count ? spells.filter(line => line.cat === cat && usable(line) && line.removed) : [];
        for (const line of [...tagged, ...free, ...gone, ...spare]) if (!pool.some(x => x.id === line.id)) pool.push(line);
        if (needed && name === 'spellbook') {
          const of = id => D.levelup.school(id) === school;
          const written = [...new Set(spells.filter(line => (line.cat === cat || line.cat === null) && !line.removed && of(line.id) && D.levelup.spellLevel(line.id)).map(line => line.id))];
          // The two spells of level 3 are of the first two circles.
          const short = () => { const left = written.filter(id => !pool.slice(0, g.count).some(line => line.id === id)); return left.length < needed || left.filter(id => D.levelup.spellLevel(id) <= 2).length < 2; };
          for (let i = Math.min(g.count, pool.length) - 1; i >= 0 && short(); i--) {
            const other = pool.findIndex((line, at) => at >= g.count && !of(line.id));
            if (other < 0) break;
            if (of(pool[i].id)) [pool[i], pool[other]] = [pool[other], pool[i]];
          }
        }
        const picks = pool.slice(0, g.count);
        if (!shared) for (const line of picks) taken.add(line);
        if (!picks.length) continue;
        const ids = picks.map(line => line.id);
        const value = g.count === 1 ? ids[0] : ids;
        rows.set(g.id, {label: g.label, ids, lines: picks, exact: ids.length === g.count && pool.length === g.count && picks.every(line => line.cat === cat && !line.removed)});
        if (sameList(character[g.id], value)) continue;
        character[g.id] = value;
        changed = true;
      }
      if (!changed) break;
    }
    return rows;
  }

  function recognize2024(entry, D) {
    const C = D.creation;
    const sheet = isObject(entry.sheet) ? entry.sheet : {};
    const info = isObject(sheet.info) ? sheet.info : {};
    const text = isObject(sheet.text) ? sheet.text : {};
    const sourceLevel = entry.level;
    const report = [];
    const add = (field, label, status, value, source = '') => report.push({field, label, status, value: String(value ?? '').replace(EMOJI, '').replace(/\s+/g, ' ').trim(), source: String(source ?? '')});
    const character = {level: 1, proficiencyChoices: {}};
    const context = () => creationContext(character, D);
    const choicesNow = () => C.getChoices(character, context());
    const lines = [...textLines(text.traits), ...textLines(text.features)].slice(0, 10 * MAX_ITEMS);

    if (Array.isArray(entry.warnings) && entry.warnings.some(w => w?.code === 'edition_mismatch')) add('edition', 'Редакция листа', 'check', entry.sourceEdition, 'LSS');

    const cls = resolveClasses(entry, sheet, D);
    if (cls.start) character.class = cls.start.id;
    add('class', 'Класс', cls.status, cls.parts.map(p => p.level ? `${p.optionLabel || p.label} ${p.level}` : (p.optionLabel || p.label)).join(' / '), entry.classText);
    for (const part of cls.unknown) add('class_part', 'Класс не распознан', 'missing', part.label, entry.classText);

    // Species and lineage. 2014 race names that 2024 does not have simply match nothing.
    const raceText = String(entry.raceText || '').slice(0, MAX_LABEL);
    const race = resolveRace(raceText.replace(/(^|[\s(—–-])(?:наследие|род)(?=$|[\s):])/gi, '$1').trim(), D.config);
    if (race.race) {
      character.race = race.race.value;
      if (race.sub) character.race_sub = race.sub.value;
      add('race', 'Вид', race.status, [race.race.label, race.sub?.label].filter(Boolean).join(' — '), entry.raceText);
    } else if (race.ambiguous) add('race', 'Вид', 'check', `несколько видов с наследием: ${race.ambiguous.join(', ')}`, entry.raceText);
    else add('race', 'Вид', 'missing', '', entry.raceText);
    if (race.race?.suboptions?.length && !race.sub) add('race_sub', 'Наследие', 'missing', '', entry.raceText);
    const leftovers = [...race.leftovers];

    const bgText = entry.backgroundText || '';
    const bg = matchWithRemainder(bgText, optionsOf(D.config, 'background'), 4);
    if (bg.option) { character.background = bg.option.value; add('background', 'Предыстория', bg.status, bg.option.label, bgText); }
    else add('background', 'Предыстория', 'missing', '', bgText);

    applyAlignment(character, info, D, add);

    const increases = levelIncreases(sourceLevel > 1 ? lines : []);
    const stats = isObject(sheet.stats) ? sheet.stats : null;
    if (stats) {
      const finals = {};
      for (const [code, id] of Object.entries(ABILITY_CODES)) finals[id] = num(fieldValue(stats[code]?.score ?? stats[code]));
      for (const [id, n] of Object.entries(increases.bonuses)) finals[id] -= n;
      const solved = solveAbilities({race: character.race, race_sub: character.race_sub, background: character.background}, finals, D);
      character.abilities = solved.abilities;
      character.abilityMethod = solved.method;
      if (solved.plan) character.abilityBonusPlan = solved.plan;
      if (Object.keys(solved.choices).length) character.abilityBonusChoices = solved.choices;
      const shown = ABILITY_IDS.map(id => `${finite(solved.abilities[id]) ? solved.abilities[id] : '?'}`).join(', ');
      const method = solved.method === 'standard' ? 'Стандартный набор' : solved.method === 'point_buy' ? 'Покупка характеристик' : 'Вручную';
      const note = !character.background ? ' — это итоговые значения листа: после выбора предыстории вычтите её прибавки' : solved.unresolved ? ' — прибавки предыстории не сходятся с листом' : ' (до прибавок предыстории)';
      add('abilities', 'Характеристики', solved.unresolved || solved.check ? 'check' : 'recognized', `${method}: ${shown}${note}`, 'Итоговые значения LSS');
      if (!solved.unresolved) add('abilityBonusChoices', 'Прибавки предыстории', solved.check ? 'check' : 'recognized',
        Object.entries(D.rules.abilityBonuses(character)).map(([id, n]) => `${ABILITY_NAMES_2024[id]} +${n}`).join(', '), 'Итоговые значения LSS');
    } else add('abilities', 'Характеристики', 'missing', '', 'stats');

    applyTexts(character, sheet, add);

    const ev = sheetProficiencies(sheet, D);
    const classLabels = unique([...cls.parts.map(p => p.optionLabel || p.label), character.class ? C.CLASS_LABELS?.[character.class] : ''].filter(Boolean).map(normalizeLabel));
    const index = spellIndex2024(D);
    const cards = cardLines2024(entry, spellLines2024(sheet, classLabels, index), cls.parts, D);
    const sheetSpells = cards.lines;
    const multiclass = cls.parts.length > 1;
    const startLabel = normalizeLabel(cls.start ? cls.start.optionLabel || cls.start.label : '');
    // A multiclass sheet names the class of each line: the other class's lines are not candidates of the level-1 choices.
    const spells = multiclass ? sheetSpells.map(s => (s.cat === 'class' && s.source !== startLabel ? {...s, cat: 'other'} : s)) : sheetSpells;
    const feats = featMentions(lines, D);
    const notes = new Map();
    const set = (g, ids, status, source) => {
      character[g.id] = g.count === 1 ? ids[0] : ids;
      notes.set(g.id, {label: g.label, status, source, value: ids.map(id => g.options.find(o => o.value === id)?.label || id).join(', ')});
    };

    if (character.class) {
      // Invocation and order first: they decide which further groups exist. Only unset groups are visited, to a fixed point.
      const answer = g => {
        const name = g.id.replace(/^creation_/, '');
        const sure = (ids, source = 'LSS') => { if (!ids.length) return false; const picks = ids.slice(0, g.count); set(g, picks, ids.length === g.count ? 'recognized' : 'check', source); return true; };
      if (name === 'order') return sure(namedOptions(lines, ['Божественный орден', 'Природный орден'], g.options), 'LSS: черты');
        if (name === 'style') return sure(namedOptions(lines, ['Боевой стиль'], g.options), 'LSS: черты');
        if (name === 'invocation') {
          const ids = namedOptions(lines, ['Воззвание', 'Таинственное воззвание'], g.options);
          // A level-2 sheet lists three invocations: the one the sheet's own data proves goes to level 1.
          const proven = ids.find(id => (id === 'pact-of-the-tome' && spells.some(s => s.cat === 'tome')) || (id === 'pact-of-the-blade' && lines.concat(textLines(text.attacks)).some(l => /^оружие договора/i.test(l))));
          return sure(proven ? [proven, ...ids.filter(id => id !== proven)] : ids, 'LSS: черты');
        }
        if (name === 'pact_weapon') return sure(pactWeaponNames(sheet, lines, g.options));
        if (name === 'weapon_mastery') {
          // A Barbarian or Fighter line also names the kinds of class levels 4 and 10, after the ones of creation.
          const ids = masteryNames(lines, g.options), grown = ['barbarian', 'fighter'].includes(character.class) && ids.length <= g.count + 2;
          return sure(grown ? ids.slice(0, g.count) : ids, 'LSS: черты');
        }
        if (name === 'size') {
          const line = lines.map(l => /^(?:размер|size)\s*:\s*(маленьк|средн|small|medium)/i.exec(l.slice(0, 80))).find(Boolean);
          return line ? sure([/^(?:маленьк|small)/i.test(line[1]) ? 'small' : 'medium']) : false;
        }
        if (name === 'dragonborn_ancestry') {
          const own = padLines(lines.filter(l => /наследие драконов|драконье наследие|draconic ancestry/i.test(l.slice(0, 80))).map(l => l.slice(0, MAX_LINE)));
          const hit = (o, list) => list.some(line => line.includes(' ' + normalizeLabel(o.label) + ' '));
          let found = g.options.filter(o => hit(o, own));
          if (found.length !== 1) found = g.options.filter(o => leftovers.some(part => matchOption(part, [o], 4).option));
          if (found.length !== 1) return false;
          const at = leftovers.findIndex(part => matchOption(part, found, 4).option);
          if (at >= 0) leftovers.splice(at, 1);
          return sure([found[0].value], 'LSS: черты');
        }
        if (name === 'high_elf_cantrip') return sure(unique(spells.filter(s => s.cat === 'species' && g.options.some(o => o.value === s.id)).map(s => s.id)));
        if (name === 'racial_spell_ability') {
          const found = unique(spells.filter(s => s.cat === 'species' && s.ability).map(s => s.ability));
          return found.length === 1 ? sure(found) : false;
        }
        if (name === 'human_feat') {
          let found = feats.filter(f => f.origin === 'human');
          if (!found.length) {
            // Without the grant named: the feat lines minus the background's one.
            const rest = feats.filter(f => f.origin !== 'background');
            const own = D.rules.BACKGROUNDS[character.background]?.feat;
            const at = rest.length === feats.length ? rest.findIndex(f => f.id === own) : -1;
            if (at >= 0) rest.splice(at, 1);
            found = rest;
          }
          const ids = unique(found.map(f => f.id)).filter(id => g.options.some(o => o.value === id));
          if (ids.length !== 1) return false;
          set(g, ids, found[0].origin === 'human' ? 'recognized' : 'check', 'LSS: черты');
          return true;
        }
        if (name === 'human_magic_list') {
          const named = feats.find(f => f.id === 'magic-initiate' && f.list && g.options.some(o => o.value === f.list));
          if (named) return sure([named.list], 'LSS: черты');
          // The spells of the background's Magic Initiate are set aside first; the rest must fit one list only.
          const rest = spells.filter(s => s.cat === 'feat');
          const bgList = D.rules.BACKGROUNDS[character.background]?.featList;
          if (bgList) for (const [level, room] of [[0, 2], [1, 1]]) for (let n = 0; n < room; n++) {
            const at = rest.findIndex(s => C.spellList(bgList, level).includes(s.id));
            if (at >= 0) rest.splice(at, 1);
          }
          const fit = rest.length ? g.options.filter(o => rest.every(s => [...C.spellList(o.value, 0), ...C.spellList(o.value, 1)].includes(s.id))) : [];
          return fit.length === 1 ? sure([fit[0].value], 'LSS: заклинания') : false;
        }
        return false;
      };
      const nonSpell = () => {
        let changed = false;
        for (const g of choicesNow()) if (g.section !== 'spells' && g.section !== 'equipment' && !values(character[g.id]).length && answer(g)) changed = true;
        return changed;
      };
      for (let round = 0; round < 4 && nonSpell(); round++);
    }

    // Spells. The class groups of a multiclass sheet take only lines that name the starting class.
    const rows = character.class ? fillSpells2024(character, spells, D, !multiclass, entry.subclassText, multiclass ? cls.parts.find(part => part.id === 'wizard')?.level : sourceLevel) : new Map();
    // The ability of each Magic Initiate is written on its spell lines.
    for (const g of character.class ? choicesNow() : []) {
      const owner = /^creation_(.+)_magic_ability$/.exec(g.id)?.[1];
      if (!owner || values(character[g.id]).length) continue;
      const found = unique([`creation_${owner}_magic_cantrips`, `creation_${owner}_magic_spell`].flatMap(id => (rows.get(id)?.lines || []).map(line => line.ability)).filter(Boolean));
      if (found.length === 1) set(g, found, 'recognized', 'LSS');
    }
    for (const [id, row] of rows) {
      const rest = sourceLevel >= 2 && !row.exact ? ' Остальные заклинания листа учитываются при восстановлении следующих уровней.' : '';
      notes.set(id, {label: row.label, status: row.exact ? 'recognized' : 'check', source: 'LSS', value: row.ids.map(index.label).join(', ') + (row.exact ? '' : ' — проверьте заклинания.') + rest});
    }

    // Values that are no longer offered are dropped.
    for (const g of choicesNow()) {
      const selected = values(character[g.id]);
      if (!selected.length) continue;
      const valid = selected.filter(id => g.options.some(o => o.value === id));
      if (valid.length === selected.length) continue;
      if (valid.length) character[g.id] = g.count === 1 ? valid[0] : valid;
      else { delete character[g.id]; notes.delete(g.id); }
    }

    let prof = placeProficiencies(character, ev, D);
    const kits = character.class && character.background ? matchEquipment(character, sheet, D, ev) : null;
    if (kits) {
      prof = placeProficiencies(character, ev, D);
      // A later armour class may include a second class's formula, a subclass formula or the Defense style: the trials add them.
      const defense = !(character.class === 'fighter' && !multiclass) && namedOptions(lines, ['Боевой стиль'], [{value: 'defense', label: C.STYLES.defense[0]}]).length > 0;
      matchArmor(character, sheet, D, increases.bonuses, sourceLevel > 1 ? laterArmor(character, cls.parts.filter(p => p.id && p !== cls.start).map(p => p.id), lines, defense) : null);
      for (const g of choicesNow()) {
        const selected = values(character[g.id]);
        if (g.section === 'equipment' && selected.length) notes.set(g.id, {label: g.label, status: kits.sure || !/instrument/.test(g.id) ? 'recognized' : 'check', source: 'LSS: снаряжение', value: selected.map(id => g.options.find(o => o.value === id)?.label || id).join(', ')});
      }
    }
    for (const [id, note] of notes) if (values(character[id]).length) add(id, note.label, note.status, note.value, note.source);

    const names = list => list.map(id => D.rules.LABELS[id] || id).join(', ');
    const placed = new Set([...prof.skills, ...prof.tools, ...prof.languages]);
    const unplaced = [...ev.all].filter(id => !placed.has(id));
    const proven = list => list.filter(id => ev.all.has(id));
    if (proven(prof.skills).length) add('skills', 'Навыки', [...ev.skills].some(id => !placed.has(id)) ? 'check' : 'recognized', names(proven(prof.skills)), 'LSS');
    if (proven(prof.tools).length) add('tools', 'Инструменты', 'recognized', names(proven(prof.tools)), 'LSS');
    if (proven(prof.languages).length) add('languages', 'Языки', 'recognized', names(proven(prof.languages)), 'LSS');
    if (unplaced.length) add('proficiencies_unplaced', 'Владения из листа без места в выборах', 'check', names(unplaced), 'LSS: проверьте в мастере');
    for (const slot of prof.slots) if (!character.proficiencyChoices[slot.id]) add('proficiency:' + slot.id, slot.label, 'missing', '', 'LSS: в листе нет подходящего владения');

    if (character.class) {
      const open = choicesNow().filter(g => !g.optional && values(character[g.id]).length < g.count);
      if (open.some(g => g.section === 'equipment')) add('equipment', 'Снаряжение', 'missing', 'выберите стартовый комплект — инвентарь из LSS сохранится при выгрузке', 'LSS');
      for (const g of open) if (g.section !== 'equipment' && !values(character[g.id]).length) add(g.id, g.label, 'missing', '', 'LSS: в листе нет этого выбора');
      // Level 1: a spell of the sheet that no choice and no source holds is shown, not dropped in silence.
      if (sourceLevel === 1) {
        const held = new Set([...C.derive(character, context()).spells.map(s => s.id), ...choicesNow().filter(g => g.section === 'spells').flatMap(g => values(character[g.id]))]);
        const lost = unique(spells.filter(s => !s.removed).map(s => s.id).filter(id => !held.has(id)));
        if (lost.length) add('spells_unplaced', 'Заклинания из листа без места в выборах', 'check', lost.map(index.label).join(', '), 'LSS: проверьте в мастере');
      }
    }
    if (cards.total) add('spell_cards', 'Карточки заклинаний LSS', cards.known.length === cards.total && !cards.extra.length ? 'recognized' : 'check',
      `${cards.total}: распознано ${cards.known.length}${cards.known.length < cards.total ? ', остальных нет среди карточек мастера 2024 года' : ''}${cards.extra.length ? `; только карточкой, без строки в тексте: ${cards.extra.map(index.label).join(', ')}` : ''}`, 'LSS');
    if (leftovers.length && character.race) add('race_extra', 'Вид: не распознано', 'check', leftovers.join(', '), entry.raceText);

    let restore = null;
    if (sourceLevel >= 2) {
      const plan = levelPlan(entry, cls), restoreLabel = plan.classId ? plan.labels[plan.classId] : '';
      const feats = character.class ? levelFeatList2024(lines, character, D) : [];
      const hpMax = num(fieldValue(sheet.vitality?.['hp-max']));
      restore = {
        ...plan, asi: increases.asi, featAbility: increases.featAbility, asiList: increases.asiList, featAbilities: increases.featAbilities, levelFeats: feats,
        classLabel: restoreLabel,
        hpMax: finite(hpMax) ? hpMax : null,
        spellIds: unique(sheetSpells.map(s => s.id)),
        spells: sheetSpells.map(s => ({id: s.id, cat: s.cat, source: s.source || null, status: s.status, ability: s.ability, ...(s.card ? {card: true} : {})})).slice(0, MAX_ITEMS),
        skillIds: [...ev.skills], expertiseIds: [...ev.expertise], languageIds: [...ev.languages], toolIds: [...ev.tools],
        pactWeapons: pactWeaponNames(sheet, lines, Object.entries(C.weaponChoices).map(([value, item]) => ({value, label: item.label}))),
        lines: lines.map(line => line.slice(0, MAX_LINE)).slice(0, 4 * MAX_ITEMS)
      };
      if (restore.classId) add('restore', restoreTitle(sourceLevel), 'check', `${restoreLabel}: выборы ${sourceLevel === 2 ? '2-го уровня' : 'уровней'} восстановятся при повышении`, entry.classText);
      else add('restore', restoreTitle(sourceLevel), 'missing', 'Второй класс не распознан — выберите класс при повышении', entry.classText);
      addLevelNotes(add, entry, increases, feats, character);
    }
    const result = finishImport(entry, character, report, restore, '2024');
    // Cards our export had put on the sheet: a merge replaces these and keeps the ones the player added.
    const own = unique(sheetSpells.filter(s => s.carded && Object.hasOwn(D.spellIds, s.id)).map(s => D.spellIds[s.id])).slice(0, MAX_ITEMS);
    if (own.length) character.lssImport.cards = own;
    return result;
  }

  const EXPERTISE_LINES = {
    bard_expertise: /^Экспертность: Удвоенный бонус мастерства в (?:двух|четырёх) навыках: ([^.]{1,200})\./,
    explorer_expertise: /^Искусный исследователь: [^(]{1,120}\(компетентность: ([^;)]{1,60})/,
    ranger_expertise: /^Экспертность: [^:]{1,60} следопыта: ([^.]{1,120})\./
  };
  /* 2024 restore plan. The engine seeds defaults (the current prepared list, «Не заменять»); the sheet's evidence is laid over them,
     normalize running after every change. A group takes its candidates only when they all fit; a swap is never guessed. */
  function restorePlan2024(character, context, D, restore) {
    const L = D.levelup;
    if (!L) throw new Error('LssImport: нужна зависимость правил повышения уровня 2024.');
    const normalize = p => (L.normalize ? L.normalize(character, p, context) : p);
    let p = L.begin(character, context);
    if (restore.classId !== character.class) p = L.selectClass(character, p, restore.classId, context);
    const state = L.inspect(character, context).state;
    const lines = restore.lines || [];
    const classLabel = normalizeLabel(restore.classLabel);
    // A multiclass sheet names the class of every spell line: lines of the other class are not candidates.
    const multiclass = restore.multiclass || restore.classId !== character.class;
    const sheetSpells = restore.spells || [];
    const species = new Set(D.creation.raceSpells(character).map(s => s.id));
    // What this class already has: a second class may prepare a spell the first one has too.
    const held = new Set(multiclass ? [] : [...values(state.known), ...values(state.book), ...values(state.cantrips)]);
    const featHeld = new Set(Object.values(state.feats || {}).flatMap(feat => [...values(feat.cantrips), ...values(feat.spell)]));
    const taken = state.levelFeats || [];
    const proficiencies = context.proficiencies || {};
    const set = new Set();
    /* Feat lines of the levels, each with its own details. Taken feats use theirs up (the closest one of the same name), then
       the line that names the class level being restored comes first, then lines without a level. */
    const classLevel = (state.classStates[p.classId]?.level || 0) + 1;
    // A feat line names a class level but not the class: another class that has yet to reach the same level may own it.
    const shared = Object.keys(D.rules.CLASSES).some(id => id !== p.classId && (state.classStates[id]?.level || 0) < classLevel
      && [character.class, ...(restore.levels || [])].filter(x => x === id).length >= classLevel);
    const featRows = unique(lines.filter(line => /^Черта: [^:]{1,60}:/.test(line) && !/\((?:Предыстория|Человек|уроки древних)\)/i.test(line)))
      .map(line => ({line, name: /^Черта: ([^:]{1,60}):/.exec(line)[1], level: Number(/\((\d{1,2})-й уровень\)/.exec(line)?.[1]) || 0}))
      .filter(row => values(restore.levelFeats).includes(row.name));
    const detail = (line, pattern) => [...line.matchAll(pattern)].pop()?.[1];
    const ABILITY_LINE = /(Сила|Ловкость|Телосложение|Интеллект|Мудрость|Харизма) \+1\./g;
    const abilityOf = line => Object.keys(ABILITY_NAMES_2024).find(id => ABILITY_NAMES_2024[id] === detail(line, ABILITY_LINE));
    for (const feat of taken) {
      const fit = row => (row.level === feat.level ? 2 : 0) + (abilityOf(row.line) === feat.ability ? 4 : 0) + (!feat.element || row.line.includes('урон: ' + L.label(feat.element).toLowerCase()) ? 1 : 0);
      const same = featRows.filter(row => row.name === L.label(feat.id));
      if (same.length) featRows.splice(featRows.indexOf(same.reduce((best, row) => fit(row) > fit(best) ? row : best)), 1);
    }
    featRows.sort((a, b) => (a.level === classLevel ? 0 : a.level ? 2 : 1) - (b.level === classLevel ? 0 : b.level ? 2 : 1));
    const chosenRow = () => featRows.find(row => row.name === L.label(values(p.choices.feat)[0]))?.line || '';
    // A fighting style taken instead of an Ability Score Improvement has a style line, not a feat line.
    const styleLines = options => namedOptions(lines, ['Боевой стиль'], options);
    const spellCandidates = (name, options) => {
      const lineIds = test => unique(sheetSpells.filter(s => options.has(s.id) && test(s)).map(s => s.id));
      const fromClass = s => (s.cat === 'class' && (!multiclass || s.source === classLabel)) || (s.cat === null && !species.has(s.id));
      // Spell Mastery: our feature line names both spells; they are prepared by the feature, not among the prepared ones.
      const mastered = () => lines.find(line => line.startsWith('Мастерство заклинателя:')) || '', named = id => mastered().includes(`«${L.label(id)}»`);
      if (name.startsWith('spell_mastery_')) return [...options].filter(named);
      // Signature Spells of level 20 likewise: the feature line names them.
      const signed = id => (lines.find(line => line.startsWith('Фирменные заклинания:')) || '').includes(`«${L.label(id)}»`);
      if (name === 'signature_spells') return [...options].filter(signed);
      if (name === 'prepared') {
        const own = s => fromClass(s) && !(classLevel >= 18 && named(s.id)) && !(classLevel >= 20 && signed(s.id));
        const marked = lineIds(s => own(s) && s.status === 'подготовлено');
        return marked.length ? marked : lineIds(s => own(s) && s.status !== 'книга заклинаний');
      }
      if (name === 'feat_spell' || name === 'feat_rituals') {
        const feat = normalizeLabel('Черта: ' + L.label(values(p.choices.feat)[0]));
        return lineIds(s => normalizeLabel(s.source) === feat);
      }
      // Magic Initiate taken at a level: the sheet lists the spells of each such feat together, in the order they were taken.
      if (name === 'feat_magic_cantrips' || name === 'feat_magic_spell') return lineIds(s => s.cat === 'feat' && !featHeld.has(s.id)).slice(0, name.endsWith('spell') ? 1 : 2);
      if (name === 'style_cantrips') return lineIds(s => s.cat === 'style' || s.cat === null);
      if (name === 'tome_cantrips' || name === 'tome_rituals') return lineIds(s => s.cat === 'tome' || s.cat === null);
      // Magic Initiate taken as a lesson: the feat lines the origin feats do not hold.
      if (/^lesson_.*_magic_(?:cantrips|spell)$/.test(name)) return lineIds(s => s.cat === 'feat' && !featHeld.has(s.id));
      // Mystic Arcanum: our export names it on the spell line, like Magical Discoveries.
      if (name === 'arcanum') return lineIds(s => s.source === 'таинственный арканум');
      // A swap is never guessed.
      if (/_(?:add|remove)$/.test(name) && name !== 'book_add') return [];
      return lineIds(s => fromClass(s) && !held.has(s.id));
    };
    const candidates = g => {
      const name = g.id.replace(/^[a-z]+:(?=creation_|entry_|proficiency:)/, '').replace(/^creation_/, '');
      const options = new Set(g.options.map(o => o.value).filter(v => v !== 'none'));
      const all = (...tables) => options.size > 0 && [...options].every(id => tables.some(table => Object.hasOwn(table, id)));
      if (g.section === 'spells' && name !== 'lore_discoveries') return spellCandidates(name, options);
      if (name === 'subclass') { const hit = matchSubclass(restore.subclassText, g.options); return hit.option ? [hit.option.value] : []; }
      // The sheet does not say which level took what: ability increases come first, then feats not taken yet.
      const asis = restore.asiList || (restore.asi ? [restore.asi] : []), asi = asis[taken.filter(f => f.id === 'asi').length];
      const styles = () => styleLines(L.getChoices(character, {...p, choices: {...p.choices, asi_mode: 'feat'}}, context).find(x => x.id === 'feat')?.options || []);
      if (name === 'asi_mode') return featRows[0]?.level === classLevel && !(asi && shared) ? ['feat'] : asi ? [asi.mode] : featRows.length || styles().length ? ['feat'] : [];
      if (name === 'asi_ability') return asi?.ids || [];
      // The next feat line of the sheet; a line no option answers to is passed over.
      if (name === 'feat') {
        const rows = list => list.map(row => g.options.find(o => o.label === row.name)?.value).filter(Boolean), later = row => row.level && row.level !== classLevel;
        return [...rows(featRows.filter(row => !later(row))), ...styleLines(g.options), ...rows(featRows.filter(later))].slice(0, 1);
      }
      if (name === 'feat_ability') { const own = abilityOf(chosenRow()) || restore.featAbilities?.[taken.filter(f => f.ability).length] || restore.featAbility; return options.has(own) ? [own] : []; }
      if (name === 'feat_resist') {
        const words = (detail(chosenRow(), /Сопротивление урону: ([^.]{1,60})\./g) || '').split(', ').map(normalizeLabel);
        return g.options.filter(o => words.includes(normalizeLabel(o.label))).map(o => o.value);
      }
      if (/^feat_(?:element|skill|expertise|mastery)$/.test(name)) {
        const line = chosenRow();
        const word = name === 'feat_element' ? detail(line, /Выбранный урон: ([а-яё]+)\./gi) : name === 'feat_mastery' ? detail(line, /Приём: ([^.]{1,60})\./g)
          : name === 'feat_expertise' ? detail(line, /Компетентность: ([^.]{1,60})\./g) : detail(line, /Владение: ([^.]{1,60})\./g) || detail(line, /Компетентность: ([^.]{1,60})\./g);
        return word ? g.options.filter(o => normalizeLabel(o.label) === normalizeLabel(word)).map(o => o.value) : [];
      }
      // Magical Discoveries of the College of Lore: our export names them on their spell lines.
      if (name === 'lore_discoveries') return unique(sheetSpells.filter(s => options.has(s.id) && s.source === 'магические открытия').map(s => s.id));
      if (name === 'invocation' || name === 'invocations') return namedOptions(lines, ['Воззвание', 'Таинственное воззвание'], g.options).filter(id => !values(state.invocations).includes(id));
      if (name === 'metamagic') return namedOptions(lines, ['Метамагия'], g.options).slice(0, g.count);
      // Manoeuvres of two levels share these lines: each level takes its own, in the order of the sheet.
      if (name === 'maneuvers') return namedOptions(lines, ['Приём'], g.options).slice(0, g.count);
      // The Champion's second style: the style lines no other source of the hero holds.
      if (name === 'extra_style') return namedOptions(lines, ['Боевой стиль'], g.options).slice(0, g.count);
      if (name === 'style') return namedOptions(lines, ['Боевой стиль'], g.options);
      // The Land druid's terrain and the Fey Wanderer's gift stand on their feature lines.
      if (name === 'land') { const line = lines.find(l => l.startsWith('Заклинания круга земли:')) || ''; return g.options.filter(o => line.includes(`Местность: ${o.label.toLowerCase()};`)).map(o => o.value); }
      if (name === 'fey_gift') return namedOptions(lines, ['Благословение фей'], g.options);
      if (name === 'order') return namedOptions(lines, ['Божественный орден', 'Природный орден'], g.options);
      if (name === 'pact_weapon') return restore.pactWeapons || [];
      if (name === 'weapon_mastery') return masteryNames(lines, g.options);
      // The kinds added by class levels 4 and 10 are on the same line: each takes the first one not held yet.
      if (name === 'mastery_add') return masteryNames(lines, g.options).slice(0, g.count);
      if (/_magic_(?:list|ability)$/.test(name)) {
        const found = sheetSpells.filter(s => s.cat === 'feat' && !featHeld.has(s.id));
        const fits = spells => spells.length ? [...options].filter(list => spells.every(s => [...D.creation.spellList(list, 0), ...D.creation.spellList(list, 1)].includes(s.id))) : [];
        if (name.endsWith('_ability')) { const all = unique(found.map(s => s.ability).filter(Boolean)); return all.length > 1 && name === 'feat_magic_ability' ? all.slice(0, 1) : all; }
        // Several such feats on one sheet: the next three spells belong to the one being restored.
        const fit = fits(name === 'feat_magic_list' ? found.slice(0, 3) : found);
        return fit.length === 1 ? fit : [];
      }
      /* A class that gains Expertise twice lists both gains on its own line, in the order taken: the level being restored takes the
         first names not held yet. */
      const expertLine = Object.hasOwn(EXPERTISE_LINES, name) && EXPERTISE_LINES[name], listed = expertLine && lines.map(line => expertLine.exec(line)?.[1]).find(Boolean);
      if (listed) return listed.split(', ').map(word => g.options.find(o => normalizeLabel(o.label) === normalizeLabel(word))?.value).filter(Boolean).slice(0, g.count);
      const expert = /expert|компетент|scholar/i.test(`${name} ${g.label}`);
      if (all(D.rules.SKILLS)) {
        const have = new Set(expert ? proficiencies.expertise || [] : proficiencies.skills || []);
        return (expert ? restore.expertiseIds : restore.skillIds || []).filter(id => options.has(id) && !have.has(id));
      }
      if (all(D.rules.SKILLS, D.rules.TOOLS, D.rules.LANGUAGES)) {
        const have = new Set([...(proficiencies.skills || []), ...(proficiencies.tools || []), ...(proficiencies.languages || [])]);
        return [...(restore.skillIds || []), ...(restore.toolIds || []), ...(restore.languageIds || [])].filter(id => options.has(id) && !have.has(id));
      }
      return namedOptions(lines, [g.label], g.options);
    };
    const step = spellPhase => {
      let changed = false;
      const groups = L.getChoices(character, p, context);
      for (const g of groups) {
        if (/(?:_remove|_add|style_change)$/.test(g.id) && !/(^|:)(?:book|mastery)_add$/.test(g.id)) continue;
        if ((g.section === 'spells') !== spellPhase || set.has(g.id)) continue;
        let cands = unique(candidates(g)).filter(id => g.options.some(o => o.value === id));
        // Cards without a line may be extra (a scroll copied into the book): when all do not fit, the spells the text names are the answer.
        if (g.section === 'spells' && cands.length > g.count) cands = cands.filter(id => !sheetSpells.some(s => s.card && s.id === id));
        // The slots of one feat are interchangeable: they take the sheet's extra proficiencies in turn.
        const family = /^(proficiency:.*):\d+$/.exec(g.id)?.[1];
        const siblings = family ? groups.filter(h => h.id.startsWith(family + ':') && !set.has(h.id)).length : 0;
        if ((family && cands.length <= siblings) || g.id === 'feat_rituals') cands = cands.slice(0, g.count);
        /* Skilled taken at a level asks slot by slot. They are filled only when every proficiency the hero still lacks fits the
           slots of such feats: a skill another feat line names is that feat's, and a surplus may belong to a later level. */
        if (/^feat_prof_\d$/.test(g.id)) {
          const named = new Set(featRows.flatMap(row => [...row.line.matchAll(/(?:Владение|Компетентность): ([^.]{1,60})\./g)].map(m => normalizeLabel(m[1]))));
          const free = cands.filter(id => !named.has(normalizeLabel(g.options.find(o => o.value === id).label)));
          const feats = featRows.filter(row => row.name === L.label(values(p.choices.feat)[0])).length;
          const room = feats * groups.filter(h => /^feat_prof_\d$/.test(h.id)).length - [...set].filter(id => /^feat_prof_\d$/.test(id)).length;
          cands = free.length <= room ? free.slice(0, 1) : [];
        }
        if (!cands.length || cands.length > g.count) continue;
        const current = values(p.choices[g.id]);
        // A partly listed prefilled list keeps the current spells in its free places.
        if (cands.length < g.count) cands = [...cands, ...current.filter(id => !cands.includes(id))].slice(0, g.count);
        set.add(g.id);
        const value = g.count === 1 ? cands[0] : cands;
        if (sameList(p.choices[g.id], value)) continue;
        p = normalize({...p, choices: {...p.choices, [g.id]: value}});
        changed = true;
        break;
      }
      return changed;
    };
    for (let round = 0; round < 60; round++) if (!step(false) && !step(true)) break;

    const base = L.derive(character, context, context.baseExtras || {});
    const hpBefore = D.rules.derivedStats(character, base).hp;
    const info = L.hpGain(character, p, context);
    const inferred = inferHpRoll({hpMax: restore.hpMax, hpBefore, constitutionMod: info.constitution, bonus: info.bonus, die: info.die});
    return {...p, hp: inferred || {mode: 'average', value: info.die / 2 + 1}, lssHpInferred: !!inferred, step: 0};
  }

  return {MAX_FILE_CHARS, MAX_STORED_CHARS, readLssFile, num, plainText, htmlToText, normalizeLabel, sanitizeWrapper, classLevels,
    recognize, buildRestorePlan, inferHpRoll, advancementContext, solveAbilities};
});
