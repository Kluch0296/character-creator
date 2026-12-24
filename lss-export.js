(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./rules.js') : root.CharacterRules);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LssExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (rules) {
  'use strict';
  const ABILITIES = {strength:'str',dexterity:'dex',constitution:'con',intelligence:'int',wisdom:'wis',charisma:'cha'};
  const ABILITY_NAMES = {strength:'Сила',dexterity:'Ловкость',constitution:'Телосложение',intelligence:'Интеллект',wisdom:'Мудрость',charisma:'Харизма'};
  const SKILLS = {athletics:'str',acrobatics:'dex','sleight of hand':'dex',stealth:'dex',arcana:'int',history:'int',investigation:'int',nature:'int',religion:'int','animal handling':'wis',insight:'wis',medicine:'wis',perception:'wis',survival:'wis',deception:'cha',intimidation:'cha',performance:'cha',persuasion:'cha'};
  const DAMAGE = {bludgeoning:'дробящий',piercing:'колющий',slashing:'рубящий'};
  const SPELL_DAMAGE = {force:'силовое поле',radiant:'излучение',fire:'огонь',cold:'холод',necrotic:'некротическая энергия',lightning:'электричество',thunder:'звук',acid:'кислота',poison:'яд',psychic:'психическая энергия',chosen:'на выбор'};
  // IDs of the SRD 2014 spells of circles 0-8 from the official LSS catalogue
  // (circles 0-3 verified 2026-10-15, circles 4 to 7 — 2026-12-23, circles 8 and 9 — 2026-12-24; cards with playerId, i.e. user homebrew, are never used).
  // Non-SRD spells absent from it remain in the sheet text with source and usage.
  const SPELL_IDS = {
    'acid-splash':'65d3c170f3d820fa1add476e','mage-hand':'65d3c16af3d820fa1add43a8',shillelagh:'65d3c16bf3d820fa1add4442',
    'vicious-mockery':'65d3c16ef3d820fa1add4695',druidcraft:'65d3c16ff3d820fa1add46fe','chill-touch':'65d3c170f3d820fa1add4759',
    'ray-of-frost':'65d3c168f3d820fa1add420b','minor-illusion':'65d3c169f3d820fa1add427b','true-strike':'65d3c174f3d820fa1add4951',
    'eldritch-blast':'65d3c175f3d820fa1add4997','fire-bolt':'65d3c169f3d820fa1add429e','dancing-lights':'65d3c175f3d820fa1add499e',
    mending:'65d3c168f3d820fa1add425f',light:'65d3c173f3d820fa1add4919','sacred-flame':'65d3c169f3d820fa1add42ac',
    message:'65d3c16ff3d820fa1add46f0',resistance:'65d3c172f3d820fa1add488d','produce-flame':'65d3c16bf3d820fa1add4457',
    guidance:'65d3c168f3d820fa1add41ef','spare-the-dying':'65d3c173f3d820fa1add4912',prestidigitation:'65d3c174f3d820fa1add4958',
    thaumaturgy:'65d3c171f3d820fa1add482b','shocking-grasp':'65d3c168f3d820fa1add41f6','poison-spray':'65d3c169f3d820fa1add42d6',
    'hellish-rebuke':'65d3c16cf3d820fa1add44c7','silent-image':'65d3c16af3d820fa1add438c',bless:'65d3c16df3d820fa1add45d1',
    'divine-favor':'65d3c174f3d820fa1add497b',thunderwave:'65d3c16ff3d820fa1add46e9','magic-missile':'65d3c16bf3d820fa1add446c',
    heroism:'65d3c175f3d820fa1add49cf','mage-armor':'65d3c16af3d820fa1add434d','animal-friendship':'65d3c16df3d820fa1add45b5',
    'protection-from-evil-and-good':'65d3c168f3d820fa1add422e','healing-word':'65d3c175f3d820fa1add49b3','cure-wounds':'65d3c172f3d820fa1add4871',
    'disguise-self':'65d3c16af3d820fa1add4377','inflict-wounds':'65d3c16af3d820fa1add42f9','guiding-bolt':'65d3c174f3d820fa1add495f',
    'illusory-script':'65d3c170f3d820fa1add4760','unseen-servant':'65d3c16ff3d820fa1add46aa','detect-poison-and-disease':'65d3c16cf3d820fa1add44ea',
    'detect-evil-and-good':'65d3c168f3d820fa1add4204','detect-magic':'65d3c16ff3d820fa1add4713','burning-hands':'65d3c173f3d820fa1add48cc',
    'faerie-fire':'65d3c16ef3d820fa1add4617',identify:'65d3c16cf3d820fa1add4545',entangle:'65d3c16bf3d820fa1add4426',
    'charm-person':'65d3c16df3d820fa1add45f4','purify-food-and-drink':'65d3c16cf3d820fa1add448f','feather-fall':'65d3c171f3d820fa1add4840',
    'find-familiar':'65d3c176f3d820fa1add49e4','comprehend-languages':'65d3c16cf3d820fa1add454c',bane:'65d3c16bf3d820fa1add441f',
    'expeditious-retreat':'65d3c176f3d820fa1add4a0e',command:'65d3c16af3d820fa1add439a',jump:'65d3c173f3d820fa1add490b',
    'false-life':'65d3c174f3d820fa1add4974','speak-with-animals':'65d3c16ff3d820fa1add4721','color-spray':'65d3c171f3d820fa1add480f',
    alarm:'65d3c172f3d820fa1add485c',grease:'65d3c16af3d820fa1add4393',longstrider:'65d3c16bf3d820fa1add4418',
    'create-or-destroy-water':'65d3c173f3d820fa1add48fd','fog-cloud':'65d3c168f3d820fa1add4212',sanctuary:'65d3c171f3d820fa1add47c9',
    sleep:'65d3c16af3d820fa1add437e',goodberry:'65d3c169f3d820fa1add42cf',shield:'65d3c172f3d820fa1add486a',
    'shield-of-faith':'65d3c172f3d820fa1add48be','pass-without-trace':'65d3c16ef3d820fa1add4672',levitate:'65d3c16ef3d820fa1add464f',
    'animal-messenger':'65d3c16af3d820fa1add43e0','tashas-hideous-laughter':'65d3c176f3d820fa1add49f2','tensers-floating-disk':'65d3c176f3d820fa1add4a31',
    'hunters-mark':'65d3c170f3d820fa1add474b','spiritual-weapon':'65d3c16bf3d820fa1add440a','continual-flame':'65d3c16ff3d820fa1add470c',
    'see-invisibility':'65d3c172f3d820fa1add4894',suggestion:'65d3c16af3d820fa1add43ee','magic-mouth':'65d3c169f3d820fa1add4266',
    'arcane-lock':'65d3c16bf3d820fa1add4411',augury:'65d3c173f3d820fa1add48c5','blindness-deafness':'65d3c168f3d820fa1add419b',
    'flame-blade':'65d3c16df3d820fa1add457d',shatter:'65d3c175f3d820fa1add49c8',barkskin:'65d3c16ff3d820fa1add46f7',
    'protection-from-poison':'65d3c173f3d820fa1add4927','melfs-acid-arrow':'65d3c16df3d820fa1add45e6','branding-smite':'65d3c16bf3d820fa1add442d',
    'nystuls-magic-aura':'65d3c171f3d820fa1add481d',moonbeam:'65d3c175f3d820fa1add49ac','ray-of-enfeeblement':'65d3c16cf3d820fa1add450d',
    'magic-weapon':'65d3c171f3d820fa1add47de','lesser-restoration':'65d3c171f3d820fa1add4824','prayer-of-healing':'65d3c171f3d820fa1add4839',
    invisibility:'65d3c172f3d820fa1add48b7','gentle-repose':'65d3c16df3d820fa1add45c3','zone-of-truth':'65d3c169f3d820fa1add4290',
    'detect-thoughts':'65d3c16ef3d820fa1add468e',knock:'65d3c170f3d820fa1add4767','mirror-image':'65d3c172f3d820fa1add487f',
    'warding-bond':'65d3c169f3d820fa1add42c8','scorching-ray':'65d3c176f3d820fa1add49dd','spider-climb':'65d3c174f3d820fa1add4989',
    web:'65d3c173f3d820fa1add48da',aid:'65d3c169f3d820fa1add42eb','locate-animals-or-plants':'65d3c16cf3d820fa1add44b2',
    'find-traps':'65d3c174f3d820fa1add496d','locate-object':'65d3c16ff3d820fa1add4705','find-steed':'65d3c16cf3d820fa1add44c0',
    'gust-of-wind':'65d3c169f3d820fa1add4282','flaming-sphere':'65d3c16cf3d820fa1add44ab',blur:'65d3c169f3d820fa1add42dd',
    'heat-metal':'65d3c168f3d820fa1add41e1',enthrall:'65d3c16bf3d820fa1add4403','alter-self':'65d3c16af3d820fa1add435b',
    silence:'65d3c16ff3d820fa1add46a3','rope-trick':'65d3c16df3d820fa1add4584','misty-step':'65d3c16bf3d820fa1add4434',
    darkness:'65d3c173f3d820fa1add4904',darkvision:'65d3c16af3d820fa1add430e','enlarge-reduce':'65d3c168f3d820fa1add41be',
    'hold-person':'65d3c16cf3d820fa1add44f1','enhance-ability':'65d3c16ef3d820fa1add465d','calm-emotions':'65d3c16cf3d820fa1add4537',
    'spike-growth':'65d3c16af3d820fa1add433f',
    // Circle 3 (read 2026-12-23).
    revivify:'65d3c16ef3d820fa1add466b', 'animate-dead':'65d3c170f3d820fa1add4736', 'conjure-animals':'65d3c16cf3d820fa1add449d',
    'gaseous-form':'65d3c172f3d820fa1add4847', 'hypnotic-pattern':'65d3c16df3d820fa1add4561', daylight:'65d3c175f3d820fa1add49c1',
    'spirit-guardians':'65d3c16bf3d820fa1add4450', slow:'65d3c16ef3d820fa1add4664', 'protection-from-energy':'65d3c16cf3d820fa1add4506',
    'stinking-cloud':'65d3c176f3d820fa1add4a2a', counterspell:'65d3c168f3d820fa1add41fd', 'magic-circle':'65d3c16af3d820fa1add4300',
    'beacon-of-hope':'65d3c16cf3d820fa1add44ce', blink:'65d3c16df3d820fa1add45ca', 'sleet-storm':'65d3c174f3d820fa1add493c',
    'mass-healing-word':'65d3c16df3d820fa1add45bc', 'lightning-bolt':'65d3c172f3d820fa1add48b0', nondetection:'65d3c170f3d820fa1add4791',
    'major-image':'65d3c16df3d820fa1add45d8', fireball:'65d3c16df3d820fa1add458b', 'glyph-of-warding':'65d3c16af3d820fa1add43bd',
    'water-breathing':'65d3c16df3d820fa1add4576', clairvoyance:'65d3c16df3d820fa1add456f', fly:'65d3c168f3d820fa1add4258',
    sending:'65d3c16ef3d820fa1add4602', 'phantom-steed':'65d3c171f3d820fa1add47e5', 'call-lightning':'65d3c16ff3d820fa1add46c6',
    'vampiric-touch':'65d3c16ef3d820fa1add4633', 'bestow-curse':'65d3c16cf3d820fa1add453e', 'speak-with-dead':'65d3c16ef3d820fa1add469c',
    'speak-with-plants':'65d3c168f3d820fa1add41cc', 'dispel-magic':'65d3c176f3d820fa1add4a1c', 'meld-into-stone':'65d3c16af3d820fa1add43af',
    'remove-curse':'65d3c175f3d820fa1add49d6', 'create-food-and-water':'65d3c168f3d820fa1add41b7', 'wind-wall':'65d3c16cf3d820fa1add44f8',
    fear:'65d3c171f3d820fa1add47ec', haste:'65d3c16af3d820fa1add43a1', 'leomunds-tiny-hut':'65d3c16bf3d820fa1add447a',
    'water-walk':'65d3c169f3d820fa1add42b3', tongues:'65d3c176f3d820fa1add4a15',
    'mordenkainens-faithful-hound':'65d3c16af3d820fa1add4346', 'control-water':'65d3c171f3d820fa1add47fa', 'phantasmal-killer':'65d3c171f3d820fa1add47c2',
    'conjure-woodland-beings':'65d3c176f3d820fa1add49eb', 'conjure-minor-elementals':'65d3c174f3d820fa1add4943', 'greater-invisibility':'65d3c16bf3d820fa1add443b',
    'giant-insect':'65d3c170f3d820fa1add4752', 'ice-storm':'65d3c171f3d820fa1add4808', 'death-ward':'65d3c169f3d820fa1add42e4',
    banishment:'65d3c16df3d820fa1add45ed', fabricate:'65d3c16af3d820fa1add4338', 'stone-shape':'65d3c16af3d820fa1add4369',
    'mordenkainens-private-sanctum':'65d3c168f3d820fa1add41e8', stoneskin:'65d3c16af3d820fa1add43c4', 'arcane-eye':'65d3c16ff3d820fa1add46cd',
    'hallucinatory-terrain':'65d3c16bf3d820fa1add4488', 'wall-of-fire':'65d3c16cf3d820fa1add451b', 'fire-shield':'65d3c16af3d820fa1add431c',
    'dimension-door':'65d3c16ff3d820fa1add46db', 'dominate-beast':'65d3c170f3d820fa1add473d', 'locate-creature':'65d3c170f3d820fa1add4783',
    'leomunds-secret-chest':'65d3c16af3d820fa1add4354', polymorph:'65d3c169f3d820fa1add42f2', divination:'65d3c16df3d820fa1add4599',
    compulsion:'65d3c16af3d820fa1add4385', 'freedom-of-movement':'65d3c170f3d820fa1add479f', confusion:'65d3c16af3d820fa1add43cb',
    'guardian-of-faith':'65d3c16ff3d820fa1add471a', 'otilukes-resilient-sphere':'65d3c169f3d820fa1add42a5', blight:'65d3c16cf3d820fa1add4496',
    'evards-black-tentacles':'65d3c168f3d820fa1add41c5',
    dream:'65d3c16df3d820fa1add45df', 'conjure-elemental':'65d3c173f3d820fa1add48e8', 'greater-restoration':'65d3c16ef3d820fa1add463a',
    'tree-stride':'65d3c171f3d820fa1add47d0', contagion:'65d3c168f3d820fa1add4235', 'legend-lore':'65d3c169f3d820fa1add42ba',
    'modify-memory':'65d3c173f3d820fa1add48e1', 'wall-of-stone':'65d3c172f3d820fa1add484e', 'cone-of-cold':'65d3c171f3d820fa1add47f3',
    'teleportation-circle':'65d3c16cf3d820fa1add44d5', 'rarys-telepathic-bond':'65d3c16df3d820fa1add45a7', 'mass-cure-wounds':'65d3c177f3d820fa1add4a38',
    scrying:'65d3c16af3d820fa1add4362', 'insect-plague':'65d3c168f3d820fa1add424a', 'flame-strike':'65d3c170f3d820fa1add47a6',
    geas:'65d3c16bf3d820fa1add43fc', cloudkill:'65d3c16df3d820fa1add455a', commune:'65d3c16ef3d820fa1add4680',
    'commune-with-nature':'65d3c170f3d820fa1add47ad', 'raise-dead':'65d3c172f3d820fa1add489b', 'animate-objects':'65d3c16bf3d820fa1add4449',
    'planar-binding':'65d3c170f3d820fa1add4744', 'dominate-person':'65d3c173f3d820fa1add48ef', 'antilife-shell':'65d3c16bf3d820fa1add43f5',
    seeming:'65d3c176f3d820fa1add4a07', awaken:'65d3c16ff3d820fa1add472f', 'dispel-evil-and-good':'65d3c171f3d820fa1add4816',
    reincarnate:'65d3c16ff3d820fa1add46bf', 'contact-other-plane':'65d3c170f3d820fa1add47b4', hallow:'65d3c16af3d820fa1add4331',
    'wall-of-force':'65d3c168f3d820fa1add4220', passwall:'65d3c173f3d820fa1add4920', creation:'65d3c168f3d820fa1add41da',
    telekinesis:'65d3c16ef3d820fa1add4679', 'hold-monster':'65d3c174f3d820fa1add4935', mislead:'65d3c174f3d820fa1add494a',
    'bigbys-hand':'65d3c16cf3d820fa1add44ff',
    'magic-jar':'65d3c171f3d820fa1add47d7', 'conjure-fey':'65d3c16ef3d820fa1add4625',
    'move-earth':'65d3c16cf3d820fa1add4530', 'programmed-illusion':'65d3c168f3d820fa1add4227',
    'forbiddance':'65d3c16ff3d820fa1add46b8', 'true-seeing':'65d3c169f3d820fa1add4274',
    'circle-of-death':'65d3c16ff3d820fa1add46e2', 'wall-of-ice':'65d3c16bf3d820fa1add4473',
    'otilukes-freezing-sphere':'65d3c16af3d820fa1add43d2', 'mass-suggestion':'65d3c174f3d820fa1add4982',
    'ottos-irresistible-dance':'65d3c168f3d820fa1add41a9', 'flesh-to-stone':'65d3c172f3d820fa1add4855',
    'heroes-feast':'65d3c16ef3d820fa1add4648', 'planar-ally':'65d3c169f3d820fa1add4289',
    'chain-lightning':'65d3c16cf3d820fa1add44e3', 'find-the-path':'65d3c16af3d820fa1add43e7',
    'heal':'65d3c170f3d820fa1add4775', 'harm':'65d3c171f3d820fa1add4832',
    'drawmijs-instant-summons':'65d3c169f3d820fa1add4297', 'contingency':'65d3c176f3d820fa1add4a00',
    'transport-via-plants':'65d3c174f3d820fa1add4966', 'eyebite':'65d3c16ef3d820fa1add4610',
    'disintegrate':'65d3c16ef3d820fa1add461e', 'word-of-recall':'65d3c169f3d820fa1add426d',
    'sunbeam':'65d3c16af3d820fa1add43d9', 'create-undead':'65d3c168f3d820fa1add41b0',
    'blade-barrier':'65d3c168f3d820fa1add4251', 'guards-and-wards':'65d3c170f3d820fa1add478a',
    'globe-of-invulnerability':'65d3c16cf3d820fa1add4529', 'wall-of-thorns':'65d3c173f3d820fa1add48d3',
    'wind-walk':'65d3c171f3d820fa1add47bb',
    'divine-word':'65d3c16ef3d820fa1add45fb', 'mordenkainens-magnificent-mansion':'65d3c176f3d820fa1add4a23',
    'resurrection':'65d3c16df3d820fa1add4592', 'conjure-celestial':'65d3c16bf3d820fa1add4465',
    'delayed-blast-fireball':'65d3c168f3d820fa1add41a2', 'symbol':'65d3c16af3d820fa1add4315',
    'reverse-gravity':'65d3c168f3d820fa1add41d3', 'sequester':'65d3c16ff3d820fa1add4728',
    'mordenkainens-sword':'65d3c16ef3d820fa1add4687', 'fire-storm':'65d3c172f3d820fa1add4886',
    'finger-of-death':'65d3c16af3d820fa1add43b6', 'simulacrum':'65d3c172f3d820fa1add48a2',
    'project-image':'65d3c172f3d820fa1add4878', 'prismatic-spray':'65d3c16af3d820fa1add4370',
    'regenerate':'65d3c16bf3d820fa1add445e', 'mirage-arcane':'65d3c169f3d820fa1add42c1',
    'teleport':'65d3c176f3d820fa1add49f9', 'forcecage':'65d3c16cf3d820fa1add44b9',
    'plane-shift':'65d3c16cf3d820fa1add44dc', 'etherealness':'65d3c168f3d820fa1add4219',
    'antipathy-sympathy':'65d3c168f3d820fa1add4186', 'holy-aura':'65d3c16df3d820fa1add45ae',
    'control-weather':'65d3c170f3d820fa1add4798', 'incendiary-cloud':'65d3c168f3d820fa1add418d',
    'clone':'65d3c16df3d820fa1add4568', 'demiplane':'65d3c173f3d820fa1add48f6',
    'earthquake':'65d3c16cf3d820fa1add4522', 'maze':'65d3c175f3d820fa1add49a5',
    'glibness':'65d3c16cf3d820fa1add4553', 'dominate-monster':'65d3c16ff3d820fa1add46b1',
    'animal-shapes':'65d3c173f3d820fa1add492e', 'antimagic-field':'65d3c172f3d820fa1add4863',
    'feeblemind':'65d3c16af3d820fa1add4307', 'power-word-stun':'65d3c16bf3d820fa1add4481',
    'mind-blank':'65d3c16ef3d820fa1add4641', 'sunburst':'65d3c172f3d820fa1add48a9',
    'gate':'65d3c168f3d820fa1add4194', 'storm-of-vengeance':'65d3c170f3d820fa1add477c',
    'imprisonment':'65d3c16df3d820fa1add45a0', 'wish':'65d3c168f3d820fa1add423c',
    'true-resurrection':'65d3c16af3d820fa1add4323', 'true-polymorph':'65d3c16af3d820fa1add432a',
    'meteor-swarm':'65d3c16ef3d820fa1add4656', 'mass-heal':'65d3c16ff3d820fa1add46d4',
    'time-stop':'65d3c171f3d820fa1add4801', 'shapechange':'65d3c16ef3d820fa1add462c',
    'foresight':'65d3c175f3d820fa1add49ba', 'astral-projection':'65d3c175f3d820fa1add4990',
    'prismatic-wall':'65d3c16cf3d820fa1add44a4', 'power-word-kill':'65d3c16cf3d820fa1add4514',
    'weird':'65d3c168f3d820fa1add4243'
  };
  // The same for the 339 SRD 2024 spells of circles 0-9 (circles 0-2 verified 2026-12-22, circles 3 to 6 — 2026-12-23, circles 7 to 9 — from the same snapshot, 2026-12-24). Ids of the two catalogues never coincide, and a sheet gets only the
  // ids of its own edition. 52 spells of the 2024 Player's Handbook have no official card: they stay in the sheet text.
  const SPELL_IDS_2024 = {
    'poison-spray':'698197b2a5dc6923c7028a63','true-strike':'698197b3a5dc6923c7028a7f','acid-splash':'698197b6a5dc6923c7028ae8',
    druidcraft:'698197baa5dc6923c7028b82',elementalism:'698197bca5dc6923c7028bcf','starry-wisp':'698197bfa5dc6923c7028c23',
    'chill-touch':'698197c5a5dc6923c7028cfc','ray-of-frost':'698197c5a5dc6923c7028d03','mage-hand':'698197c7a5dc6923c7028d3b',
    'minor-illusion':'698197c8a5dc6923c7028d50',prestidigitation:'698197c9a5dc6923c7028d88',guidance:'698197cba5dc6923c7028dce',
    'fire-bolt':'698197cfa5dc6923c7028e4c','dancing-lights':'698197d5a5dc6923c7028f17','eldritch-blast':'698197daa5dc6923c7028faa',
    mending:'698197daa5dc6923c7028fb1',light:'698197e3a5dc6923c70290ec','sacred-flame':'698197e4a5dc6923c7029108',
    'produce-flame':'698197e9a5dc6923c70291b0',message:'698197eaa5dc6923c70291d3',resistance:'698197eaa5dc6923c70291da',
    'spare-the-dying':'698197eba5dc6923c70291e1',thaumaturgy:'698197eda5dc6923c7029220','sorcerous-burst':'698197f3a5dc6923c70292f9',
    shillelagh:'698197f4a5dc6923c7029307','shocking-grasp':'698197f4a5dc6923c7029315','vicious-mockery':'698197f5a5dc6923c702932a',
    'hellish-rebuke':'698197afa5dc6923c7028a01','tashas-hideous-laughter':'698197b0a5dc6923c7028a32',bless:'698197b0a5dc6923c7028a39',
    'divine-smite':'698197b0a5dc6923c7028a40','magic-missile':'698197b4a5dc6923c7028aa9',heroism:'698197b7a5dc6923c7028b20',
    thunderwave:'698197b8a5dc6923c7028b3c','dissonant-whispers':'698197b9a5dc6923c7028b5f',goodberry:'698197baa5dc6923c7028b6d',
    'animal-friendship':'698197baa5dc6923c7028b7b','searing-smite':'698197bba5dc6923c7028ba5','protection-from-evil-and-good':'698197bea5dc6923c7028c00',
    'disguise-self':'698197c0a5dc6923c7028c54','illusory-script':'698197c1a5dc6923c7028c69','cure-wounds':'698197c2a5dc6923c7028c8c',
    'healing-word':'698197c2a5dc6923c7028c93','ice-knife':'698197c6a5dc6923c7028d0a','false-life':'698197c6a5dc6923c7028d1f',
    'ray-of-sickness':'698197c7a5dc6923c7028d2d','mage-armor':'698197c7a5dc6923c7028d42',grease:'698197c8a5dc6923c7028d5e',
    'hunters-mark':'698197caa5dc6923c7028dab','divine-favor':'698197caa5dc6923c7028db2','inflict-wounds':'698197cba5dc6923c7028dc0',
    'guiding-bolt':'698197cba5dc6923c7028dc7','unseen-servant':'698197cca5dc6923c7028ddc','silent-image':'698197cca5dc6923c7028de3',
    'fog-cloud':'698197cda5dc6923c7028dff','detect-evil-and-good':'698197cda5dc6923c7028e0d','detect-magic':'698197cda5dc6923c7028e1b',
    'detect-poison-and-disease':'698197cea5dc6923c7028e29',identify:'698197d0a5dc6923c7028e7d',entangle:'698197d1a5dc6923c7028e84',
    'ensnaring-strike':'698197d1a5dc6923c7028e8b','purify-food-and-drink':'698197d2a5dc6923c7028eb5','tensers-floating-disk':'698197d3a5dc6923c7028eca',
    'feather-fall':'698197d4a5dc6923c7028ef4','comprehend-languages':'698197d8a5dc6923c7028f80',bane:'698197d8a5dc6923c7028f87',
    'expeditious-retreat':'698197d9a5dc6923c7028fa3','charm-person':'698197daa5dc6923c7028fc6','find-familiar':'698197dca5dc6923c702900c',
    command:'698197dda5dc6923c7029021',jump:'698197dfa5dc6923c7029060','burning-hands':'698197e0a5dc6923c702907c',
    'speak-with-animals':'698197e1a5dc6923c7029098',hex:'698197e4a5dc6923c702910f',alarm:'698197e4a5dc6923c7029116',
    longstrider:'698197e6a5dc6923c702914e','create-or-destroy-water':'698197e9a5dc6923c70291a2',sleep:'698197eaa5dc6923c70291cc',
    sanctuary:'698197efa5dc6923c7029274','faerie-fire':'698197f2a5dc6923c70292c8','chromatic-orb':'698197f2a5dc6923c70292dd',
    'color-spray':'698197f3a5dc6923c70292e4',shield:'698197f4a5dc6923c702931c','shield-of-faith':'698197f5a5dc6923c7029323',
    'pass-without-trace':'699198d55cdd824d27d668ef','continual-flame':'698197b3a5dc6923c7028a86','see-invisibility':'698197b3a5dc6923c7028a8d',
    suggestion:'698197b3a5dc6923c7028a94','magic-weapon':'698197b4a5dc6923c7028ab0','arcane-lock':'698197b5a5dc6923c7028abe',
    'magic-mouth':'698197b5a5dc6923c7028ad3',augury:'698197b7a5dc6923c7028b0b',barkskin:'698197baa5dc6923c7028b89',
    'dragons-breath':'698197bba5dc6923c7028b90','animal-messenger':'698197bca5dc6923c7028bb3',enthrall:'698197bea5dc6923c7028bf9',
    'protection-from-poison':'698197bfa5dc6923c7028c15','warding-bond':'698197bfa5dc6923c7028c1c','mirror-image':'698197bfa5dc6923c7028c31',
    'alter-self':'698197c1a5dc6923c7028c70','prayer-of-healing':'698197c2a5dc6923c7028c9a','melfs-acid-arrow':'698197c3a5dc6923c7028cb6',
    levitate:'698197c5a5dc6923c7028cee',moonbeam:'698197c6a5dc6923c7028d26','nystuls-magic-aura':'698197c7a5dc6923c7028d34',
    'zone-of-truth':'698197caa5dc6923c7028d96',invisibility:'698197cba5dc6923c7028dd5','lesser-restoration':'698197cca5dc6923c7028df1',
    darkvision:'698197cca5dc6923c7028df8','find-traps':'698197cda5dc6923c7028e14','detect-thoughts':'698197cea5dc6923c7028e22',
    'flame-blade':'698197cfa5dc6923c7028e45','scorching-ray':'698197d0a5dc6923c7028e76','ray-of-enfeeblement':'698197d1a5dc6923c7028e99',
    'hold-person':'698197d2a5dc6923c7028ebc',web:'698197d3a5dc6923c7028ed1','spider-climb':'698197d3a5dc6923c7028ed8',
    'locate-animals-or-plants':'698197d6a5dc6923c7028f3a','locate-object':'698197d6a5dc6923c7028f41',aid:'698197d8a5dc6923c7028f79',
    'gust-of-wind':'698197d9a5dc6923c7028f8e','gentle-repose':'698197d9a5dc6923c7028f9c','spiritual-weapon':'698197dba5dc6923c7028fd4',
    'find-steed':'698197dca5dc6923c7029005','flaming-sphere':'698197e0a5dc6923c7029075',shatter:'698197e0a5dc6923c7029091',
    'heat-metal':'698197e1a5dc6923c70290ad',blur:'698197e1a5dc6923c70290b4','phantasmal-force':'698197e4a5dc6923c702911d',
    'shining-smite':'698197e6a5dc6923c7029147','blindness-deafness':'698197e6a5dc6923c7029155','calm-emotions':'698197eba5dc6923c70291e8',
    knock:'698197eca5dc6923c7029212',silence:'698197eea5dc6923c702925f','misty-step':'698197efa5dc6923c7029266',
    darkness:'698197efa5dc6923c702926d','enlarge-reduce':'698197f0a5dc6923c7029282','mind-spike':'698197f0a5dc6923c702929e',
    'enhance-ability':'698197f1a5dc6923c70292b3','rope-trick':'698197f2a5dc6923c70292cf','spike-growth':'698197f4a5dc6923c702930e',
    // Circle 3 (read 2026-12-23).
    revivify:'698197b4a5dc6923c7028aa2', 'call-lightning':'698197b6a5dc6923c7028aef', 'gaseous-form':'698197b7a5dc6923c7028b12',
    daylight:'698197b9a5dc6923c7028b66', 'water-breathing':'698197bba5dc6923c7028b97', 'hypnotic-pattern':'698197bca5dc6923c7028bc8',
    slow:'698197bda5dc6923c7028be4', 'protection-from-energy':'698197bea5dc6923c7028c0e', 'vampiric-touch':'698197c3a5dc6923c7028caf',
    counterspell:'698197c4a5dc6923c7028ccb', 'magic-circle':'698197c7a5dc6923c7028d49', 'mass-healing-word':'698197c9a5dc6923c7028d7a',
    blink:'698197c9a5dc6923c7028d8f', nondetection:'698197cca5dc6923c7028dea', fireball:'698197cfa5dc6923c7028e5a',
    'animate-dead':'698197d0a5dc6923c7028e68', tongues:'698197d7a5dc6923c7028f5d', 'major-image':'698197d8a5dc6923c7028f6b',
    fly:'698197d8a5dc6923c7028f72', sending:'698197d9a5dc6923c7028f95', 'spirit-guardians':'698197dba5dc6923c7028fdb',
    'conjure-animals':'698197dba5dc6923c7028fe9', 'bestow-curse':'698197dea5dc6923c7029044', 'sleet-storm':'698197dfa5dc6923c7029067',
    'speak-with-dead':'698197e1a5dc6923c702909f', 'speak-with-plants':'698197e1a5dc6923c70290a6', 'dispel-magic':'698197e2a5dc6923c70290c2',
    'plant-growth':'698197e3a5dc6923c70290de', 'beacon-of-hope':'698197e3a5dc6923c70290f3', 'meld-into-stone':'698197e7a5dc6923c702915c',
    'stinking-cloud':'698197e8a5dc6923c7029186', 'remove-curse':'698197e8a5dc6923c7029194', 'create-food-and-water':'698197e8a5dc6923c702919b',
    'wind-wall':'698197eba5dc6923c70291ef', 'glyph-of-warding':'698197eca5dc6923c7029204', 'lightning-bolt':'698197f0a5dc6923c7029290',
    fear:'698197f0a5dc6923c7029297', haste:'698197f1a5dc6923c70292ba', 'phantom-steed':'698197f2a5dc6923c70292c1',
    'leomunds-tiny-hut':'699196855cdd824d27d668b0', 'water-walk':'698197f2a5dc6923c70292d6', clairvoyance:'698197f5a5dc6923c7029331',
    // Circle 4 (read 2026-12-23).
    'arcane-eye':'698197b4a5dc6923c7028ab7', 'aura-of-life':'698197afa5dc6923c7028a16',
    banishment:'698197c0a5dc6923c7028c3f', blight:'698197f0a5dc6923c7029289',
    'charm-monster':'698197dba5dc6923c7028fcd', compulsion:'698197dda5dc6923c7029028',
    confusion:'698197bda5dc6923c7028beb', 'conjure-minor-elementals':'698197dca5dc6923c7028ff7',
    'conjure-woodland-beings':'698197dca5dc6923c7028ff0', 'control-water':'698197f1a5dc6923c70292a5',
    'death-ward':'698197bea5dc6923c7028c07', 'dimension-door':'698197b8a5dc6923c7028b43',
    divination:'698197dea5dc6923c702904b', 'dominate-beast':'698197d6a5dc6923c7028f2c',
    'evards-black-tentacles':'698197f4a5dc6923c7029300', fabricate:'698197c0a5dc6923c7028c46',
    'fire-shield':'698197d0a5dc6923c7028e61', 'freedom-of-movement':'698197e3a5dc6923c70290fa',
    'giant-insect':'698197b8a5dc6923c7028b27', 'greater-invisibility':'698197b6a5dc6923c7028af6',
    'guardian-of-faith':'698197eca5dc6923c702920b', 'hallucinatory-terrain':'698197c1a5dc6923c7028c62',
    'ice-storm':'698197c5a5dc6923c7028cf5', 'leomunds-secret-chest':'698197eda5dc6923c702922e',
    'locate-creature':'698197d7a5dc6923c7028f4f', 'mordenkainens-faithful-hound':'698197b3a5dc6923c7028a78',
    'mordenkainens-private-sanctum':'698197c6a5dc6923c7028d18', 'otilukes-resilient-sphere':'698197e5a5dc6923c7029132',
    'phantasmal-killer':'698197efa5dc6923c702927b', polymorph:'698197d7a5dc6923c7028f64',
    'stone-shape':'698197daa5dc6923c7028fbf', stoneskin:'698197c3a5dc6923c7028ca1',
    'vitriolic-sphere':'699198325cdd824d27d668d9', 'wall-of-fire':'698197cea5dc6923c7028e3e',
    // Circle 5 (read 2026-12-23).
    'antilife-shell':'698197b0a5dc6923c7028a24', commune:'698197b1a5dc6923c7028a47',
    contagion:'698197b2a5dc6923c7028a5c', 'raise-dead':'698197b4a5dc6923c7028a9b',
    'greater-restoration':'698197b6a5dc6923c7028afd', geas:'698197b7a5dc6923c7028b19',
    'tree-stride':'698197baa5dc6923c7028b74', 'commune-with-nature':'698197bba5dc6923c7028b9e',
    'legend-lore':'698197c0a5dc6923c7028c38', 'wall-of-stone':'698197c3a5dc6923c7028ca8',
    'cone-of-cold':'698197c4a5dc6923c7028cd2', 'teleportation-circle':'698197c4a5dc6923c7028ce0',
    seeming:'698197c6a5dc6923c7028d11', 'modify-memory':'698197c8a5dc6923c7028d57',
    'mass-cure-wounds':'698197c9a5dc6923c7028d73', mislead:'698197cda5dc6923c7028e06',
    'flame-strike':'698197cfa5dc6923c7028e53', 'animate-objects':'698197d0a5dc6923c7028e6f',
    hallow:'698197d1a5dc6923c7028e92', 'hold-monster':'698197d2a5dc6923c7028ec3',
    'planar-binding':'698197d4a5dc6923c7028f02', 'dominate-person':'698197d6a5dc6923c7028f25',
    'summon-dragon':'698197dba5dc6923c7028fe2', 'conjure-elemental':'698197dda5dc6923c702901a',
    awaken:'698197dda5dc6923c702902f', passwall:'698197dfa5dc6923c7029059',
    'dispel-evil-and-good':'698197e2a5dc6923c70290bb', reincarnate:'698197e2a5dc6923c70290d0',
    'insect-plague':'698197e2a5dc6923c70290d7', 'arcane-hand':'698197e3a5dc6923c70290e5',
    'contact-other-plane':'698197e4a5dc6923c7029101', 'wall-of-force':'698197e5a5dc6923c702912b',
    cloudkill:'698197e8a5dc6923c702917f', dream:'698197e8a5dc6923c702918d',
    scrying:'698197eda5dc6923c7029227', creation:'698197eda5dc6923c7029235',
    telekinesis:'698197eda5dc6923c702923c', 'telepathic-bond':'69919ad844cae2c3e5342dd9',
    'irresistible-dance':'698197b0a5dc6923c7028a2b',eyebite:'698197b8a5dc6923c7028b35','move-earth':'698197b9a5dc6923c7028b4a',
    disintegrate:'698197b9a5dc6923c7028b51',contingency:'698197bda5dc6923c7028bd6',forbiddance:'698197bda5dc6923c7028bf2',
    heal:'698197c0a5dc6923c7028c4d','true-seeing':'698197c1a5dc6923c7028c77','magic-jar':'698197c4a5dc6923c7028cc4',
    'circle-of-death':'698197c4a5dc6923c7028cd9','mass-suggestion':'698197c8a5dc6923c7028d65','instant-summons':'698197c9a5dc6923c7028d81',
    'freezing-sphere':'698197cba5dc6923c7028db9','guards-and-wards':'698197d2a5dc6923c7028eae','transport-via-plants':'698197d3a5dc6923c7028edf',
    'heroes-feast':'698197d4a5dc6923c7028eed','planar-ally':'698197d5a5dc6923c7028f09','flesh-to-stone':'698197d5a5dc6923c7028f10',
    harm:'698197d5a5dc6923c7028f1e','find-the-path':'698197d7a5dc6923c7028f48','conjure-fey':'698197dda5dc6923c7029013',
    'programmed-illusion':'698197dea5dc6923c7029036','wind-walk':'698197dfa5dc6923c702906e','word-of-recall':'698197e7a5dc6923c7029163',
    'create-undead':'698197e9a5dc6923c70291a9',sunbeam:'698197eaa5dc6923c70291c5','blade-barrier':'698197eba5dc6923c70291f6',
    'wall-of-ice':'698197eba5dc6923c70291fd','globe-of-invulnerability':'698197eca5dc6923c7029219','wall-of-thorns':'698197eea5dc6923c7029251',
    'chain-lightning':'698197f3a5dc6923c70292eb',
    'divine-word':'698197b1a5dc6923c7028a4e','mordenkainens-magnificent-mansion':'698197b2a5dc6923c7028a71','mordenkainens-sword':'698197b5a5dc6923c7028ac5',
    'mirage-arcane':'698197b5a5dc6923c7028acc',resurrection:'698197b5a5dc6923c7028ada',etherealness:'698197b7a5dc6923c7028b04',
    sequester:'698197c1a5dc6923c7028c5b','reverse-gravity':'698197cea5dc6923c7028e30','fire-storm':'698197cea5dc6923c7028e37',
    'delayed-blast-fireball':'698197d2a5dc6923c7028ea7','finger-of-death':'698197d4a5dc6923c7028ee6','plane-shift':'698197d4a5dc6923c7028efb',
    'conjure-celestial':'698197dca5dc6923c7028ffe','project-image':'698197dea5dc6923c702903d','prismatic-spray':'698197e0a5dc6923c702908a',
    regenerate:'698197e2a5dc6923c70290c9',forcecage:'698197e5a5dc6923c7029124',symbol:'698197e5a5dc6923c7029139',
    simulacrum:'698197e6a5dc6923c7029140',teleport:'698197eea5dc6923c702924a',
    // Circle 8 (from the same snapshot, 2026-12-24).
    'antipathy-sympathy':'698197afa5dc6923c7028a08','holy-aura':'698197afa5dc6923c7028a1d',glibness:'698197b2a5dc6923c7028a55',
    'incendiary-cloud':'698197b8a5dc6923c7028b2e',demiplane:'698197b9a5dc6923c7028b58','animal-shapes':'698197bca5dc6923c7028bba',
    earthquake:'698197bfa5dc6923c7028c2a',clone:'698197c3a5dc6923c7028cbd',maze:'698197c5a5dc6923c7028ce7',
    'dominate-monster':'698197d6a5dc6923c7028f33','antimagic-field':'698197d7a5dc6923c7028f56',befuddlement:'698197dfa5dc6923c7029052',
    'power-word-stun':'698197e7a5dc6923c7029178','mind-blank':'698197e9a5dc6923c70291b7',sunburst:'698197eaa5dc6923c70291be',
    'control-weather':'698197f1a5dc6923c70292ac',tsunami:'698197f3a5dc6923c70292f2',
    // Circle 9 (from the same snapshot, 2026-12-24).
    'astral-projection':'698197afa5dc6923c7028a0f','storm-of-vengeance':'698197b2a5dc6923c7028a6a','gate':'698197b6a5dc6923c7028ae1',
    'wish':'698197bba5dc6923c7028bac','weird':'698197bca5dc6923c7028bc1','imprisonment':'698197bda5dc6923c7028bdd',
    'true-resurrection':'698197c2a5dc6923c7028c7e','true-polymorph':'698197c2a5dc6923c7028c85','mass-heal':'698197c8a5dc6923c7028d6c',
    'shapechange':'698197caa5dc6923c7028d9d','meteor-swarm':'698197caa5dc6923c7028da4','time-stop':'698197d1a5dc6923c7028ea0',
    'foresight':'698197daa5dc6923c7028fb8','prismatic-wall':'698197e0a5dc6923c7029083','power-word-heal':'698197e7a5dc6923c702916a',
    'power-word-kill':'698197e7a5dc6923c7029171'
  };
  const spellCardIds = edition => String(edition) === '2024' ? SPELL_IDS_2024 : SPELL_IDS;
  const field = (name, value = '') => ({name,value:value ?? ''});
  const list = value => Array.isArray(value) ? value : [];
  const valueLabel = value => typeof value === 'string' ? value : value?.label || value?.name || value?.id || '';
  const formatBonus = n => `${n >= 0 ? '+' : ''}${n}`;
  // Cantrips without their own spell attack roll (saving throw, weapon rider) are not LSS weapon rows: LSS would show a meaningless to-hit.
  const noRoll = a => !!(a.save || a.weaponRider);
  // Cantrip text lines (effectText/cantripLine) use the Russian «к» notation (1к8); weapon text lines keep their existing d-notation, and weaponsList.dmg keeps d because LSS parses it.
  const ruDice = text => String(text).replace(/(\d)d(\d)/g, '$1к$2');
  const effectText = a => a ? ruDice(`${a.save ? `спасбросок ${a.save.short}, Сл ${a.save.dc}` : 'атака оружием'}, ${a.damage} ${a.damageTypeText || a.type || ''}${a.riderText ? ` ${a.riderText}` : ''}${a.notes?.length ? `; ${a.notes.join('; ')}` : ''}`) : '';
  const cantripLine = a => noRoll(a) ? `${a.label}: ${effectText(a)}` : ruDice(`${a.label}: атака ${formatBonus(a.attackBonus || 0)}, урон ${a.damage} ${a.damageTypeText || a.type || ''}${a.notes?.length ? `; ${a.notes.join('; ')}` : ''}`);
  // Native LSS rich text is a TipTap document, not an HTML string or a plain textarea.
  function richText(lines) {
    return {value:{data:{type:'doc',content:[...new Set(lines.filter(Boolean).flatMap(line => String(line).split('\n')))].map(text => ({type:'paragraph',...(text ? {content:[{type:'text',text}]} : {})}))}}};
  }
  function proficiencyText(p, names = rules?.LABELS) {
    return [['Языки','languages'],['Инструменты','tools'],['Оружие','weapons'],['Доспехи','armor'],['Компетентность','expertise']]
      .map(([title,key]) => list(p[key]).length ? `${title}: ${p[key].map(id => names?.[id] || id).join(', ')}` : '');
  }
  // The creator's own mark: the choices of the hero and the level journal. LSS shows none of it; an import takes it only while the
  // mechanics of the sheet still agree with it, otherwise the sheet is read by its text. Names of the draft that are not choices stay out.
  const SNAPSHOT_SKIP = new Set(['level','advancement','pendingAdvancement','lssImport']);
  // Written as hex of the UTF-8 bytes: raw answer ids are for the import only and must not look like sheet text.
  const toHex = text => encodeURIComponent(text).replace(/%([0-9A-F]{2})|[^]/g, (char,hex) => hex ? hex.toLowerCase() : char.charCodeAt(0).toString(16).padStart(2,'0'));
  // 2014 journals of older releases are written in the current form: an upgraded hero and a new one give the same file.
  const currentLedger = (ledger, edition, startClass) => edition !== '2014' ? ledger : {version:2,
    entries:ledger.entries.map(({version,classId,...rest}) => ({version:2,classId:classId || startClass,...rest}))};
  const snapshotOf = (character, edition) => toHex(JSON.stringify({version:1, edition,
    character:Object.fromEntries(Object.entries(character).filter(([key,value]) => !SNAPSHOT_SKIP.has(key) && value !== undefined)),
    ...(character.advancement?.entries?.length ? {advancement:currentLedger(character.advancement, edition, character.class)} : {})}));
  // An ability increase of a level is part of the final scores: without a line a later import cannot tell it from the creation scores.
  // 2024 already names a plain increase among the features.
  const lazy = (name, path) => typeof module === 'object' && module.exports ? require(path) : globalThis[name];
  // Scores of the hero before any level: needed only where the limit of 20 may have cut an increase short.
  function creationScores(character, edition) {
    const is2024 = edition === '2024', R = is2024 ? lazy('CharacterRules2024','./rules-2024.js') : rules;
    const O = is2024 ? lazy('CreationOptions2024','./creation-2024.js') : lazy('CreationOptions','./creation-options.js');
    const {advancement, pendingAdvancement, ...first} = character;
    first.level = 1;
    return R.finalAbilities(first, O.derive(first, {abilities:R.finalAbilities(first, O.derive(first))}));
  }
  // A 2014 feat may raise a fixed ability: it has no feat_ability answer.
  function increaseLines(character, edition, abilities) {
    let start = null;
    const taken = {}, written = {};
    return list(character.advancement?.entries).flatMap(({choices}) => {
      const feat = choices?.asi_mode === 'feat';
      const fixed = feat && edition === '2014' ? lazy('CreationOptions','./creation-options.js').FEATS[list([choices.feat].flat())[0]]?.fixed : null;
      const nominal = choices?.asi_mode === 'plus2' ? 2 : 1;
      // An Epic Boon goes up to 30: nothing of it is cut off, and it takes no room of the increases that stop at 20.
      const boon = feat && edition === '2024' && !!lazy('Classes2024','./classes-2024.js').OPTIONS.FEATS[list([choices.feat].flat())[0]]?.boon;
      const raised = list([fixed || choices?.[feat ? 'feat_ability' : 'asi_ability']].flat()).filter(id => ABILITY_NAMES[id]).map(id => {
        // Below 20 nothing was cut off; at 20 the increases are counted from the creation score in the order they were taken.
        const amount = boon || abilities[id] < 20 ? nominal : Math.min(nominal, 20 - (start ||= creationScores(character, edition))[id] - (taken[id] || 0));
        if (amount > 0 && !boon) taken[id] = (taken[id] || 0) + amount;
        return amount > 0 ? `${ABILITY_NAMES[id]} +${amount}` : null;
      }).filter(Boolean);
      if (!raised.length) return [];
      // Equal lines would be merged into one in the text of the sheet.
      const line = `${feat ? 'Прибавка черты за уровень' : 'Увеличение характеристик'}: ${raised.join(', ')}.`, n = written[line] = (written[line] || 0) + 1;
      return [n > 1 ? `${line} Получено повторно (${n}).` : line];
    });
  }
  /** Native LSS v2 export. Inputs are deliberately separate to prevent base scores replacing final scores. */
  function buildLssExport(character, labels = {}, derived = {}, options = {}) {
    if(options.progressionErrors?.length)throw new Error(options.progressionErrors[0].message);
    const edition = options.edition === '2024' ? '2024' : '2014';
    const cardIds = spellCardIds(edition);
    const p = derived.proficiencies || {};
    const abilities = derived.abilities || character.abilities || {};
    const classes=list(options.classes);
    const multiclass=classes.length>1;
    const classText=multiclass?classes.map(c=>`${c.label || c.id} ${c.level}`).join(' / '):labels.class || character.class;
    const pools=list(derived.hitDicePools || options.hitDicePools);
    const diceText=pools.map(p=>`${p.count}к${p.die}`).join(' + ');
    const subclasses=list(options.subclasses).filter(s=>s?.label || s?.name);
    const subclassText=multiclass&&subclasses.length
      ? subclasses.map(s=>`${classes.find(c=>c.id===s.classId)?.label || s.classId}: ${s.label || s.name}`).join(' / ')
      : labels.subclass || options.subclass?.label || (edition==='2024'&&subclasses[0]?.label) || '';
    const infoValues = {charClass:classText, charSubclass:subclassText, level:derived.level || character.level || 1,
      background:labels.background || character.background,playerName:character.playerName || '',
      race:[labels.race || character.race, labels.subrace].filter(Boolean).join(' — '),alignment:labels.alignment || character.alignment || '',experience:0};
    const data = {
      jsonType:'character',template:'default',name:{value:(character.name || labels.name || 'Безымянный герой').trim()},
      info:Object.fromEntries(Object.entries(infoValues).map(([name,value]) => [name,field(name,value)])),
      subInfo:Object.fromEntries(['age','height','weight','eyes','skin','hair'].map(name => [name,field(name,character[name])])),
      proficiency:derived.proficiencyBonus || 2,
      stats:Object.fromEntries(Object.entries(ABILITIES).map(([name,short]) => [short,{name:short,score:Number.isFinite(abilities[name]) ? abilities[name] : 10}])),
      saves:Object.fromEntries(Object.entries(ABILITIES).map(([name,short]) => [short,{name:short,isProf:list(p.savingThrows).includes(name)}])),
      skills:Object.fromEntries(Object.entries(SKILLS).map(([name,baseStat]) => {
        const id=name.replaceAll(' ','_');
        return [name,{baseStat,name,isProf:list(p.expertise).includes(id) ? 2 : list(p.skills).includes(id) ? 1 : 0}];
      })),
      vitality:{'hp-dice-current':{value:edition==='2024'?infoValues.level:character.level || 1},'hp-dice-multi':{},darkvision:{value:derived.darkvision || 0},
        'hp-max':{value:derived.hp ?? derived.maxHp ?? 0},'hp-current':{value:derived.hp ?? derived.maxHp ?? 0},'hp-temp':{value:0},
        'hit-die':{value:derived.hitDie ? `d${String(derived.hitDie).replace(/^d/,'')}` : ''},ac:{value:derived.ac ?? derived.armorClass ?? 10},
        speed:{value:derived.speed ?? 30},isDying:false,deathFails:0,deathSuccesses:0},
      spellsInfo:{base:field('base'),save:field('save'),mod:field('mod')},spells:{},spellsPact:{},bonuses:[],
      weaponsList:[],attunementsList:[],text:{},coins:{},resources:{},conditions:[]
    };
    // Published LSS skill totals consume user bonuses by the exact native key,
    // including spaces. Jack applies only when the proficiency multiplier is zero.
    if(options.jackOfAllTrades) for(const [name,skill] of Object.entries(data.skills)) {
      if(skill.isProf===0&&!(options.remarkableAthlete&&['str','dex','con'].includes(skill.baseStat))) data.bonuses.push({id:`bonus-creator-jack-${name.replaceAll(' ','-')}`,label:'Мастер на все руки',target:`skill.${name}`,expr:String(Math.floor(data.proficiency/2)),source:{kind:'user'}});
    }
    // Remarkable Athlete: half proficiency, rounded up, on untrained Strength, Dexterity and Constitution skills (it replaces Jack there).
    if(options.remarkableAthlete) for(const [name,skill] of Object.entries(data.skills)) {
      if(skill.isProf===0&&['str','dex','con'].includes(skill.baseStat)) data.bonuses.push({id:`bonus-creator-athlete-${name.replaceAll(' ','-')}`,label:'Выдающийся атлет',target:`skill.${name}`,expr:String(Math.ceil(data.proficiency/2)),source:{kind:'user'}});
    }
    // Otherworldly Glamour adds to all Charisma checks, including proficient/expert skills.
    if(options.charismaCheckBonus) for(const [name,skill] of Object.entries(data.skills)) {
      if(skill.baseStat==='cha') data.bonuses.push({id:`bonus-creator-fey-${name}`,label:'Потустороннее очарование',target:`skill.${name}`,expr:String(options.charismaCheckBonus),source:{kind:'user'}});
    }
    // Aura of Protection: LSS adds a bonus with the native target save.all to all six saving throws.
    if(options.saveBonus) data.bonuses.push({id:'bonus-creator-save',label:'Аура защиты',target:'save.all',expr:String(options.saveBonus),source:{kind:'user'}});
    for(const item of list(options.skillBonuses)) {
      const name=item.skill.replaceAll('_',' ');
      if(!data.skills[name]) continue;
      // 2024 orders of two classes may add to the same skill: both bonuses stay, under distinct ids.
      let id=`bonus-creator-skill-${name.replaceAll(' ','-')}`;
      for(let n=2;edition==='2024'&&data.bonuses.some(b=>b.id===id);n++) id=`bonus-creator-skill-${name.replaceAll(' ','-')}-${n}`;
      data.bonuses.push({id,label:item.label,target:`skill.${name}`,expr:String(item.value),source:{kind:'user'}});
    }
    if(pools.length>1) {
      data.vitality['hit-die'].value='multiclass';
      data.vitality['hp-dice-multi']=Object.fromEntries(pools.map(p=>[`d${p.die}`,{max:p.count,current:p.count}]));
    }
    const perception=10+Math.floor((data.stats.wis.score-10)/2)+data.skills.perception.isProf*data.proficiency;
    if(Number.isFinite(derived.passivePerception)&&derived.passivePerception!==perception) data.skills.perception.customPassive=derived.passivePerception;
    const investigation=10+Math.floor((data.stats.int.score-10)/2)+data.skills.investigation.isProf*data.proficiency;
    if(Number.isFinite(derived.passiveInvestigation)&&derived.passiveInvestigation!==investigation) data.skills.investigation.customPassive=derived.passiveInvestigation;
    // Only override initiative when a racial/feat bonus changes the normal DEX calculation.
    const dexMod=Math.floor((data.stats.dex.score-10)/2);
    if(Number.isFinite(derived.initiative) && derived.initiative!==dexMod) data.vitality.initiative={value:derived.initiative};
    data.text.prof=richText(proficiencyText(p, options.labels));
    data.text.traits=richText([
      ...list(options.features).map(f=>typeof f==='string'?f:`${f.name || f.label}: ${f.description || ''}`),
      ...list(options.resources).map(r=>`${r.name}: ${r.max}; ${r.recovery||`восстановление после ${r.rest==='short-rest'?'короткого или долгого':'долгого'} отдыха`}.`),
      ...list(derived.notes),
      ...increaseLines(character,edition,abilities).filter(line=>edition==='2014'||line.startsWith('Прибавка черты')),
      multiclass?`Классы: ${classText}.`:null,
      pools.length>1?`Кости хитов: ${diceText}.`:null,
      derived.darkvision ? `Тёмное зрение: ${derived.darkvision} футов.` : '',
      ...['swim','climb','fly'].filter(k=>derived[k]).map(k=>`${{swim:'Плавание',climb:'Лазание',fly:'Полёт'}[k]}: ${derived[k]} футов.`),
      `Пассивное Восприятие: ${derived.passivePerception ?? 10}.`
    ]);
    data.text.equipment=richText(list(options.equipment).map(item=>typeof item==='string'?item:`${valueLabel(item)}${item.quantity ? ` × ${item.quantity}` : ''}`));
    data.text.background=richText([character.concept,character.backstory,character.personality,character.ideals,character.bonds,character.flaws]);
    data.text.appearance=richText([labels.gender || character.gender,character.appearance]);
    for(const [key,source] of Object.entries({personality:'personality',ideals:'ideals',bonds:'bonds',flaws:'flaws'})) {
      if(character[source]) data.text[key]=richText([character[source]]);
    }
    const attacks=list(options.attacks);
    data.weaponsList=attacks.filter(a=>!noRoll(a)).map((attack,index)=>{
      // Spell and cantrip attacks get their own id prefix, so the merge can tell them from the starting-kit weapons of a native sheet.
      const id=`${attack.cantrip || attack.group === 'spell' ? 'weapon-creator-spell-' : 'weapon-creator-'}${index}`, ability=ABILITIES[attack.ability] || 'str';
      const base=Math.floor((data.stats[ability].score-10)/2)+(attack.proficient?data.proficiency:0);
      const bonus=(attack.attackBonus ?? base)-base;
      if(bonus) data.bonuses.push({id:`bonus-creator-attack-${index}`,label:'Бонус атаки',target:`weapon.${id}.attack`,expr:String(bonus),source:{kind:'user'}});
      return {id,name:{value:attack.label || attack.name || attack.id},isProf:!!attack.proficient,ability,
        dmg:{value:attack.damage || ''},dmgType:{value:DAMAGE[attack.type] || (attack.group === 'spell' && SPELL_DAMAGE[attack.type]) || attack.type || ''},notes:{value:list(attack.notes).join('; ')}};
    });
    const cantripRows=new Map(attacks.filter(noRoll).map(a=>[a.cantripId+':'+a.ability,a]));
    const spellLines=list(options.spells).map(spell=>{
      const stat=ABILITIES[spell.ability],modifier=stat?Math.floor((data.stats[stat].score-10)/2):null;
      const castingText=stat?`; ${ABILITY_NAMES[spell.ability]}, Сл ${8+data.proficiency+modifier}, атака ${formatBonus(data.proficiency+modifier)}`:'';
      // 2024 only: a class spell without its own source names the class, an always prepared one says so.
      const source=spell.source || (edition==='2024'&&classes.find(c=>c.id===spell.classId)?.label) || '';
      const usage=spell.usage || (edition==='2024'&&spell.status==='prepared'&&spell.limitExempt?'Всегда подготовлено':'');
      return `${spell.label || spell.name || spell.id} (${spell.level===0?'заговор':`${spell.level}-й уровень`}; ${source}; ${{cantrip:'заговор',known:'известно',prepared:'подготовлено',spellbook:'книга заклинаний',racial:edition==='2014'?'расовое':'от вида',ritual:'ритуал',feat:'черта',...(edition==='2014'?{}:{invocation:'воззвание',feature:'умение'})}[spell.status] || spell.status || ''}${castingText}${spell.level===0&&cantripRows.has(spell.id+':'+spell.ability)?`; ${effectText(cantripRows.get(spell.id+':'+spell.ability))}`:''})${usage?` — ${usage}`:''}${cardIds[spell.id]?'':' — карточки нет в каталоге LSS, добавьте вручную'}`;
    });
    data.text.attacks=richText([...attacks.filter(a=>!noRoll(a)).map(a=>a.cantrip?cantripLine(a):`${a.label || a.name}: атака ${formatBonus(a.attackBonus || 0)}, урон ${a.damage} ${DAMAGE[a.type] || a.type || ''}${a.notes?.length?`; ${a.notes.join('; ')}`:''}`),...spellLines]);
    const casting=options.spellcasting;
    if(casting && ABILITIES[casting.ability]) {
      data.spellsInfo.base={name:'base',code:ABILITIES[casting.ability],value:ABILITY_NAMES[casting.ability]};
      const casters=list(options.spellcastingByClass).map(c=>c.classId);
      // LSS takes the kind of caster from the first class of the list and shows a spellbook only for a wizard.
      if(edition==='2024'&&multiclass) casters.sort((a,b)=>Number(b==='wizard')-Number(a==='wizard'));
      data.spellsInfo.available={classes:multiclass?casters:[character.class]};
      const tiers=casting.slotTiers|| (casting.slotRecovery!=='short-rest'?{[casting.slotLevel||1]:casting.slots}:{});
      for(const [level,count]of Object.entries(tiers))if(count)data.spells[`slots-${level}`]={value:count};
      const pact=casting.pactSlots||(casting.slotRecovery==='short-rest'?{level:casting.slotLevel||1,count:casting.slots}:null);
      if(pact?.count)data.spellsPact[`slots-${pact.level}`]={value:pact.count};
      const text=[...Object.entries(tiers).filter(([,n])=>n).map(([level,count])=>`${count} × ${level}-й круг (долгий отдых)`),pact?.count?`${pact.count} × ${pact.level}-й круг (короткий отдых)`:null].filter(Boolean).join('; ');
      if(text)data.text.attacks.value.data.content.push(...richText(['Ячейки: '+text+'.']).value.data.content);
    }
    // 2024: a hero without a casting class still casts from a feat or species. LSS computes the DC from the base ability, so it is written when all these spells share one.
    if(!casting && edition==='2024') {
      const abilities=[...new Set(list(options.spells).map(spell=>spell.ability).filter(id=>ABILITIES[id]))];
      if(abilities.length===1) data.spellsInfo.base={name:'base',code:ABILITIES[abilities[0]],value:ABILITY_NAMES[abilities[0]]};
    }
    if(multiclass) {
      for(const c of list(options.spellcastingByClass)) {
        const text=`${c.label || c.classId} ${c.level}: ${ABILITY_NAMES[c.ability] || c.ability}; Сл ${c.saveDC}, атака ${formatBonus(c.attackBonus)}${c.preparedCount?`; подготовка ${c.preparedCount}`:''}${c.knownCount!==undefined?`; известно ${c.knownCount}`:''}${c.spellbook?.length?`; в книге ${c.spellbook.length}`:''}.`;
        data.text.attacks.value.data.content.push(...richText([text]).value.data.content);
      }
    }
    data.creatorSnapshot=snapshotOf(character,edition);
    for(const coin of ['cp','sp','gp','ep','pp']) {
      if(Number.isFinite(options.money?.[coin])) data.coins[coin]={value:options.money[coin]};
    }
    const nativeSpells=list(options.spells).filter(s=>cardIds[s.id]);
    const spellIds=items=>[...new Set(items.map(s=>cardIds[s.id]))];
    if(nativeSpells.length) data.spellsInfo.available={...(data.spellsInfo.available || {}),spells:spellIds(nativeSpells)};
    // Native manual grants survive LSS's automatic wizard recalculation and do not
    // consume class cantrip/preparation limits. Keep each spell's casting ability.
    // 2024: LSS shows a grant as «always prepared», so a book spell that is not prepared is never one, unless a feature casts it for free (limitExempt).
    const exempt=s=>(multiclass&&!(edition==='2024'&&s.status==='spellbook'))||s.limitExempt||['racial','ritual','feat'].includes(s.status);
    const granted=spellIds(nativeSpells.filter(exempt)).map(id=>({id,source:'manual'}));
    const duplicateAbilities=new Map();
    for(const s of nativeSpells) {const abilities=duplicateAbilities.get(s.id)||new Set();if(s.ability)abilities.add(s.ability);duplicateAbilities.set(s.id,abilities);}
    if([...duplicateAbilities.values()].some(a=>a.size>1))data.text.attacks.value.data.content.push(...richText(['Одно заклинание известно от нескольких классов: нативная карточка LSS хранит одну характеристику; все классовые варианты, Сл и атаки перечислены выше. Для другого варианта настройте отдельную карточку вручную.']).value.data.content);
    const wizardBook=multiclass?list(options.spellcastingByClass).filter(c=>c.classId==='wizard').flatMap(c=>list(c.spellbook)):[];
    data.spellsInfo.abilities={};
    // 2024: species and feat spells may also be cast with slots. LSS forbids slots for a `slotless` card, so only spells that no source of the hero
    // can cast with a slot get there. A levelled hero lists species and feats first: the card takes the ability of the class.
    const slotless=edition==='2024'?s=>nativeSpells.every(o=>o.id!==s.id||o.slotless||o.status==='ritual'):s=>s.slotless||['racial','ritual','feat'].includes(s.status);
    for(const spell of edition==='2024'?[...nativeSpells.filter(s=>s.classId),...nativeSpells]:nativeSpells) {
      const id=cardIds[spell.id];
      if(ABILITIES[spell.ability]&&!data.spellsInfo.abilities[id]) data.spellsInfo.abilities[id]=ABILITIES[spell.ability];
    }
    return [{jsonType:'character',version:'2',edition,sheetEdition:edition,tags:[],rooms:[],linkAccess:'none',
      disabledBlocks:{'info-left':[],'info-right':[],'subinfo-left':[],'subinfo-right':[],'notes-left':[],'notes-right':[]},
      // In the card mode LSS hides the circles and the slots of a sheet without a single card; the text mode shows them.
      spells:{mode:edition==='2024'&&!nativeSpells.length&&(casting||list(options.spells).length)?'text':'cards',prepared:spellIds(nativeSpells.filter(s=>s.status!=='spellbook'||s.limitExempt)),
        book:spellIds(nativeSpells.filter(s=>s.status==='spellbook'||wizardBook.includes(s.id)||(!multiclass&&!(edition==='2024'&&s.limitExempt)&&character.class==='wizard'&&s.level>0&&['prepared','known'].includes(s.status)))),
        slotless:spellIds(nativeSpells.filter(slotless)),edition,granted},data:JSON.stringify(data)}];
  }
  // Merge of the generated sheet with the user's original LSS sheet (sanitized wrapper; data as an object or a JSON string).
  // Mechanics come from the generated export; what the user edits on the LSS site comes from the original.
  // Known limits: a generated weapon row the user deleted on the site is re-added (generated rows are always regenerated);
  // lines written before the marker are regenerated, so only the text after the marker belongs to the user.
  const MERGE_MARKER = '— Из загруженного листа LSS —';
  const MERGE_UNSAFE_KEYS = new Set(['__proto__','constructor','prototype','_id']);
  const ABILITY_CODES = new Set(Object.values(ABILITIES));
  const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const pick = (object, key) => isObject(object) && Object.hasOwn(object, key) ? object[key] : undefined;
  const filled = value => typeof value === 'string' ? value.trim() !== '' : Number.isFinite(value);
  // Depth limit: content nested deeper than MERGE_MAX_DEPTH is dropped instead of overflowing the stack.
  const MERGE_MAX_DEPTH = 200;
  const mergeClone = (value, depth = 0) => {
    if(depth > MERGE_MAX_DEPTH) return undefined;
    if(Array.isArray(value)) return value.map(item => mergeClone(item, depth + 1)).filter(item => item !== undefined);
    return isObject(value) ? Object.fromEntries(Object.keys(value).filter(key => !MERGE_UNSAFE_KEYS.has(key)).map(key => [key, mergeClone(value[key], depth + 1)])) : value;
  };
  // "12", "30 футов", "+5", "-1" -> number; dice notation ("1к12") and other text -> NaN.
  const looseNumber = value => {
    if(typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const text = typeof value === 'string' ? value.trim() : '';
    if(/^[+-]?\d+\s*[кkd]\s*\d/i.test(text) || /^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d/.test(text)) return NaN;
    const found = /^[+-]?\d+(?:[.,]\d+)?/.exec(text);
    return found ? Number(found[0].replace(',', '.')) : NaN;
  };
  const normText = value => String(value ?? '').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  const normName = value => normText(value).replace(/[^\p{L}\p{N}\s]+/gu,' ').replace(/\s+/g,' ').trim();
  const paragraphKey = text => normText(text.split(/:| \(/)[0]).replace(/^[^\p{L}\p{N}]+/u,'').trim();
  // Features renamed after sheets with the old name were written: the old line is ours when the new export has the new one.
  const RENAMED_KEYS = Object.fromEntries([['Неослабевающая ярость','Непреклонная ярость'],['Хранилище заклинаний','Хранящий заклинания предмет'],['Облик змея','Аспект вирма'],
    ['Безмятежность','Умиротворение'],['Покров теней','Плащ теней'],['Власть над смертью','Мастерство смерти'],['Тело астрального Я','Торс астрального тела'],
    ['Шквал лечения и вреда','Шквал исцеления и повреждения'],['Пьяная удача','Удача пьяницы'],['Заточка клинка','Заостренный клинок'],
    ['Палящая солнечная вспышка','Пылающий солнечный взрыв'],['Феи на подмогу','Подкрепление фей'],['Могучий рой','Могущественный рой'],
    ['Шквал преследователя','Охотничья ярость'],['Дальний удар','Далёкий удар'],['Немезида магов','Враг заклинателя'],
    // A champion of 15 gets one feature in place of the earlier one.
    ['Улучшенный критический удар','Превосходные критические попадания']].map(pair => pair.map(paragraphKey)));
  // Lines the exporter writes itself (checked on every original paragraph, so a previous export is never read back as the user's text).
  const CREATOR_LINE = [
    /^Умение \d+-го уровня:/, /^Умение домена:/, /^Покровитель: /,
    /^(?:Языки|Инструменты|Оружие|Доспехи|Компетентность):/,
    /^(?:Увеличение характеристик|Прибавка черты за уровень): /,
    /^(?:Ячейки|Пассивное Восприятие|Классы|Кости хитов|Тёмное зрение|Плавание|Лазание|Полёт):/,
    /^Проверьте (?:КД|скорость):/,
    /^Одно заклинание известно от нескольких классов/,
    /карточки нет в каталоге LSS/,
    /^.{1,200}? \((?:заговор|\d-й уровень); [^;]{0,300}; (?:заговор|известно|подготовлено|книга заклинаний|расовое|ритуал|черта|invocation|feature)/,
    /^[^:]{1,200} \d+: [^;]{1,300}; Сл \d+, атака [+-]\d+/,
    /^[^:]{1,200}: атака [+-]\d+, урон /,
    /^[^:]{1,200}: [^;]{1,200}; (?:восстановление|восстанавливается)/,
    // Second paragraphs of two multi-line 2014 features: their numbers follow the level.
    // The wild shape paragraph that Beast Spells (druid level 18) rewrites: its start changes with the level.
    /^В форме нельзя накладывать заклинания; речь и действия, требующие рук/,
    /^Длительность [^;]{1,60} \(половина уровня друида/, /^КД \d+ \(базовая \d+ \+ БМ \d+\); хиты \d+ \(/,
    /^Кость к\d+\. Ваш бонус атаки заклинанием [+-]\d+; ХАР /,
    // First paragraph of the homunculus profile: it opens with the proficiency bonus, so its key changes at level 9.
    /^Крошечный конструкт, БМ \+\d+, КД \d+ \(природный доспех\)\. Хиты \d+ \(/
  ];
  // Extra shapes of a 2024 export, applied only when the generated sheet is a 2024 one. A level-up may drop or swap these lines,
  // so they must be recognised even when the new export has no line with the same key.
  const CREATOR_LINE_2024 = [
    // Written before the 2024 cards were known.
    /— карточку добавьте вручную$/,
    /^.{1,200}? \((?:заговор|\d-й уровень); [^;]{0,300}; (?:от вида|воззвание|умение)/,
    /^(?:Боевой стиль|Воззвание|Метамагия|Приём|Черта|Божественный орден|Природный орден|Оружейное мастерство): /,
    /^Оружие договора: [^:]{1,100}: атака [+-]\d+, урон /,
    /^[^:]{1,200}: \d+; .{0,400}(?:отдых|восстан)/,
    /^(?:Сила ниже \d+: |Доспех даёт помеху на проверки Ловкости|Щит занимает руку: )/,
    // Species notes that announce a level-3 benefit are gone from level 3 on.
    /^(?:Род [^:]{1,60}|(?:Инфернальное|Хтоническое) наследие|Наследие Бездны): .{0,600}На 3-м уровне персонажа — «/,
    /^Небесное откровение станет доступно на 3-м уровне персонажа\.$/,
    // And the announcements of the level-5 gifts.
    /^(?:Драконий полёт|Большая форма) станет доступ/
  ];
  const isCreatorLine = (text, shapes2024) => CREATOR_LINE.some(shape => shape.test(text)) || (shapes2024 && CREATOR_LINE_2024.some(shape => shape.test(text)));
  // «Черта: …» and the like are common first words: a 2024 sheet compares them together with the name that follows.
  const PREFIXED_LINE = /^(?:Боевой стиль|Воззвание|Метамагия|Приём|Черта|Божественный орден|Природный орден|Оружейное мастерство|Первичный спутник|Созвездие): /;
  const lineKey = (text, is2024) => is2024 && PREFIXED_LINE.test(text) ? normText(text.split(':').slice(0,2).join(':')) : paragraphKey(text);
  // Native LSS text may be an HTML string or a TipTap document with extra ids and marks.
  const HTML_NAMED = {nbsp:' ',amp:'&',lt:'<',gt:'>',quot:'"',laquo:'«',raquo:'»',mdash:'—',ndash:'–',hellip:'…'};
  const decodeEntities = text => text.replace(/&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[a-zA-Z]{2,8});/g, (whole, body) => {
    if(body[0] !== '#') return Object.hasOwn(HTML_NAMED, body.toLowerCase()) ? HTML_NAMED[body.toLowerCase()] : whole;
    const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code === 0 || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff ? whole : String.fromCodePoint(code);
  });
  const htmlParagraphs = html => decodeEntities(String(html).replace(/<\/?p(?:\s[^<>]*)?>|<br\s*\/?>|<\/(?:h[1-6]|li|div|blockquote|pre)\s*>/gi, '\n').replace(/<\/?[a-zA-Z][^<>]*>/g, '')).split('\n').map(line => line.replace(/\s+/g,' ').trim()).filter(Boolean);
  const inlineText = (node, depth = 0) => {
    if(depth > MERGE_MAX_DEPTH) return '';
    if(typeof node?.text === 'string') return node.text;
    if(node?.type === 'hardBreak') return '\n';
    const kids = list(node?.content);
    if(kids.length) return kids.map(kid => inlineText(kid, depth + 1)).join('');
    const attrs = isObject(node?.attrs) ? node.attrs : {};
    return typeof attrs.label === 'string' ? attrs.label : typeof attrs.text === 'string' ? attrs.text : '';
  };
  const TIP_LINE_NODES = new Set(['paragraph','heading','codeBlock']);
  const tipLines = (node, depth = 0) => {
    if(!isObject(node) || depth > MERGE_MAX_DEPTH) return [];
    if(TIP_LINE_NODES.has(node.type) || node.type === 'text' || node.type === 'hardBreak' || typeof node.text === 'string') return [inlineText(node)];
    return list(node.content).flatMap(kid => tipLines(kid, depth + 1));
  };
  function blockParagraphs(block) {
    const value = isObject(block) && 'value' in block ? block.value : block;
    const data = isObject(value) && 'data' in value ? value.data : value;
    if(typeof data === 'string') return htmlParagraphs(data);
    return tipLines(data).flatMap(line => line.split('\n')).map(line => line.replace(/\s+/g,' ').trim()).filter(Boolean);
  }
  const paragraphNode = text => ({type:'paragraph',content:[{type:'text',text}]});
  // Generated paragraphs (plus extraLines) first, then the user's own paragraphs that follow the marker.
  // origin2024 (2024 sheets only) = {lines, ownExport}: the paragraphs our exporter wrote at the sheet's source level, and whether the sheet came from it.
  function mergeOwnText(generatedBlock, originalBlock, extraLines = [], origin2024 = null) {
    const block = mergeClone(generatedBlock || {value:{data:{type:'doc',content:[]}}});
    const generated = [...blockParagraphs(generatedBlock), ...extraLines];
    const is2024 = !!origin2024, before = origin2024?.lines || [], shapes2024 = is2024 && origin2024.ownExport && !origin2024.lines;
    const keys = new Set([...generated, ...(origin2024?.ownExport ? before : [])].map(text => lineKey(text, is2024))), texts = new Set(generated.map(normText)), old = new Set(before.map(normText));
    let own = blockParagraphs(originalBlock);
    // 2024: while every line we wrote under a heading is still on the sheet as written, another line with that heading is the user's
    // («Ярость: …» of their own beside our «Ярость»). So is one under a heading our export of that level did not have yet.
    const onSheet = new Set(own.map(normText)), edited = new Set(before.filter(text => !onSheet.has(normText(text))).map(text => lineKey(text, is2024)));
    const had = new Set(before.map(text => lineKey(text, is2024)));
    const theirs = key => is2024 && before.length > 0 && !edited.has(key) && (had.has(key) || !!origin2024.ownExport);
    const marker = own.lastIndexOf(MERGE_MARKER);
    if(marker >= 0) own = own.slice(marker + 1);
    // Before the marker a paragraph is the user's only if no generated shape or key claims it. After the marker it was the user's already,
    // so it stays unless it is an exact copy of generated text; this keeps lines such as «Оружие: …» the user wrote below the marker.
    own = own.filter(text => text !== MERGE_MARKER && (marker >= 0 ? !texts.has(normText(text)) : !isCreatorLine(text, shapes2024) && (!keys.has(lineKey(text, is2024)) || theirs(lineKey(text, is2024))) && !(!is2024 && keys.has(RENAMED_KEYS[paragraphKey(text)])) && !texts.has(normText(text)) && !old.has(normText(text))));
    block.value.data.content.push(...extraLines.map(paragraphNode));
    if(own.length) block.value.data.content.push(paragraphNode(MERGE_MARKER), ...own.map(paragraphNode));
    return block;
  }
  // What our exporter writes at the sheet's source level, kept with a 2024 import: only an exact copy of it may be replaced later.
  function creatorBaseline(generated) {
    const data = JSON.parse((Array.isArray(generated) ? generated[0] : generated).data);
    return {lines: Object.fromEntries(['prof','traits','attacks'].map(key => [key, blockParagraphs(data.text[key])])), rows: list(data.weaponsList).map(({id, ...row}) => row), cards: cardsOf((Array.isArray(generated) ? generated[0] : generated).spells)};
  }
  // Every card id the lists of a sheet name, each once.
  const cardsOf = spells => { const lists = isObject(spells) ? spells : {}; return [...new Set([...['prepared','book','slotless'].flatMap(key => list(pick(lists,key))), ...list(pick(lists,'granted')).map(grant => grant?.id)].filter(id => typeof id === 'string' && id))]; };
  // Cards of the original sheet that a merge into a 2024 sheet leaves behind: ids of the 2014 catalogue, and unknown ids of a sheet marked with another
  // edition. The mark is an account setting, so an id of the 2024 catalogue is good whatever the mark says.
  const cardEditions = raw => [raw?.sheetEdition, raw?.edition, pick(raw?.spells,'edition')].filter(value => value !== undefined && value !== null && value !== '');
  const sameCardEdition = (raw, edition) => { const found = cardEditions(raw); return (edition !== '2024' || found.length > 0) && found.every(value => String(value) === edition); };
  function lostCards2024(original) {
    const old = new Set(Object.values(SPELL_IDS)), own = new Set(Object.values(SPELL_IDS_2024)), same = sameCardEdition(original, '2024');
    return cardsOf(original?.spells).filter(id => !own.has(id) && (!same || old.has(id))).length;
  }
  // options.baseline = {ac, speed, weapons}: what our exporter computed for this character at the sheet's source level. ac and speed decide whether the
  // sheet value was overridden; cards (2024, optional) are the card ids our exporter had put on the sheet; weapons (the names of our weapon rows) decide whether a missing generated row was deleted on the site or is new since import.
  function mergeLssExport(generated, original, options = {}) {
    const source = Array.isArray(generated) ? generated[0] : generated;
    if(!isObject(source)) return Array.isArray(generated) ? mergeClone(generated) : [];
    const wrapper = mergeClone(source);
    const raw = Array.isArray(original) ? original[0] : original;
    let ownData = pick(raw, 'data');
    if(typeof ownData === 'string') { try { ownData = JSON.parse(ownData); } catch { return [wrapper]; } }
    if(!isObject(ownData)) return [wrapper];
    const data = mergeClone(typeof source.data === 'string' ? JSON.parse(source.data) : source.data);
    if(!isObject(data)) return [wrapper];
    const generatedKeys = new Set(Object.keys(data));
    const is2024 = source.sheetEdition === '2024';
    const ownInfo = isObject(ownData.info) ? ownData.info : {};
    if(filled(ownData.name?.value)) data.name = mergeClone(ownData.name);
    for(const key of ['race','background','alignment','playerName','experience']) if(filled(pick(ownInfo,key)?.value)) data.info[key] = mergeClone(ownInfo[key]);
    const ownSub = isObject(ownData.subInfo) ? ownData.subInfo : {}, genSub = isObject(data.subInfo) ? data.subInfo : {};
    data.subInfo = Object.fromEntries([...new Set([...Object.keys(genSub), ...Object.keys(ownSub)])].filter(key => !MERGE_UNSAFE_KEYS.has(key)).flatMap(key => {
      const own = isObject(pick(ownSub,key)) ? ownSub[key] : undefined, gen = isObject(pick(genSub,key)) ? genSub[key] : undefined;
      if(!own && !gen) return [];
      return [[key, mergeClone(own && (filled(own.value) || !gen) ? own : gen)]];
    }));
    const ownVitality = isObject(ownData.vitality) ? ownData.vitality : {};
    for(const key of ['hp-temp','isDying','deathFails','deathSuccesses']) if(pick(ownVitality,key) !== undefined && pick(ownVitality,key) !== null) data.vitality[key] = mergeClone(ownVitality[key]);
    const [currentHp, originalMax, newMax] = [pick(pick(ownVitality,'hp-current'),'value'), pick(pick(ownVitality,'hp-max'),'value'), data.vitality['hp-max']?.value].map(value => looseNumber(value));
    if([currentHp, originalMax, newMax].every(value => Number.isFinite(value))) data.vitality['hp-current'] = {...data.vitality['hp-current'], value:Math.floor(Math.min(newMax, Math.max(0, currentHp + newMax - originalMax)))};
    // Death saves belong to a dying hero: above 0 HP they are reset; at 0 HP the original state is kept.
    if(data.vitality['hp-current']?.value > 0) { data.vitality.isDying = false; data.vitality.deathFails = 0; data.vitality.deathSuccesses = 0; }
    // Armour class and speed follow the sheet; a difference from our calculation is reported in the traits (regenerated every cycle).
    const checks = [];
    // A sheet value is used only when plausible and when it differs from our baseline for the sheet's level: equal to the baseline means
    // the user did not override it, so the generated value (which follows level-ups, e.g. monk speed) stays.
    const baseline = isObject(options) && isObject(options.baseline) ? options.baseline : {};
    for(const [key, min, max] of [['ac',1,50],['speed',1,200]]) {
      const own = looseNumber(pick(pick(ownVitality,key),'value')), gen = looseNumber(data.vitality[key]?.value), base = looseNumber(pick(baseline,key));
      if(!Number.isFinite(own) || own < min || own > max) continue;
      if(Number.isFinite(base) && own === base) continue;
      data.vitality[key] = {...data.vitality[key], value:own};
      if(Number.isFinite(gen) && own !== gen) checks.push(key === 'ac' ? `Проверьте КД: в листе LSS ${own}, по расчёту мастера ${gen}.` : `Проверьте скорость: в листе LSS ${own} футов, по расчёту мастера ${gen} футов.`);
    }
    for(const key of ['coins','resources']) if(isObject(ownData[key])) data[key] = mergeClone(ownData[key]);
    for(const key of ['conditions','attunementsList']) if(Array.isArray(ownData[key])) data[key] = mergeClone(ownData[key]);
    const baseLines = pick(baseline,'lines'), fromCreator = row => typeof row?.id === 'string' && row.id.startsWith('weapon-creator-');
    const origin2024 = is2024 ? {ownExport: list(ownData.weaponsList).some(fromCreator), lines: isObject(baseLines) ? Object.fromEntries(['prof','traits','attacks'].map(key => [key, list(pick(baseLines,key)).filter(line => typeof line === 'string')])) : null} : null;
    const ownText = isObject(ownData.text) ? ownData.text : {};
    for(const key of Object.keys(ownText)) if(!MERGE_UNSAFE_KEYS.has(key) && !['prof','traits','attacks'].includes(key) && isObject(ownText[key])) data.text[key] = mergeClone(ownText[key]);
    for(const key of ['prof','traits','attacks']) data.text[key] = mergeOwnText(data.text[key], pick(ownText,key), key === 'traits' ? checks : [], origin2024 && {...origin2024, lines: origin2024.lines?.[key]});
    // Unknown user keys (hiddenName, casterClass, weapons, bonusesSkills …) survive; a legacy skill map under `abilities` is replaced by `skills`.
    for(const key of Object.keys(ownData)) if(!generatedKeys.has(key) && !MERGE_UNSAFE_KEYS.has(key) && !['createdAt','updatedAt'].includes(key) && ownData[key] !== undefined && !(key === 'abilities' && isObject(ownData[key]) && Object.hasOwn(ownData[key],'athletics'))) data[key] = mergeClone(ownData[key]);
    // Weapons: a generated row whose name the user already has is not re-added; its bonus follows the user's row when that row is ours
    // ('weapon-creator-' id) and is dropped when it is a native LSS row (that row carries its own modifier). A generated id taken by a user row is renumbered.
    const rowName = row => row?.name?.value ?? (typeof row?.name === 'string' ? row.name : '');
    let ownRows = list(ownData.weaponsList).filter(row => isObject(row));
    // Ids of all original rows stay reserved, removed ones too: a user bonus aimed at a removed attack must not land on its replacement.
    const ownById = new Set(ownRows.map(row => row.id));
    // 2024: a row of ours the user did not touch follows the level (a new damage bonus, a swapped cantrip); an edited one is kept.
    if(is2024 && Array.isArray(pick(baseline,'rows'))) {
      const written = new Map(baseline.rows.filter(isObject).map(row => [normName(rowName(row)), row])), next = new Map(list(data.weaponsList).map(row => [normName(rowName(row)), row]));
      // Sheets written before the level-19 release lack the two pact weapon notes the baseline now has: without them the row is still ours.
      const older = base => ({...base, notes:{value:String(base.notes?.value ?? '').replace(/(?:^|; )(?:Пьющий жизни: .*?\+ ТЕЛ\.|Мистическая кара: .*?сбить с ног\.)/g, '').replace(/^; /, '')}});
      const same = (row, base) => Object.entries(base).every(([key, value]) => JSON.stringify(row[key]) === JSON.stringify(value));
      const untouched = row => { const base = fromCreator(row) && written.get(normName(rowName(row))); return base && (same(row, base) || same(row, older(base))); };
      ownRows = ownRows.flatMap(row => { if(!untouched(row)) return [row]; const now = next.get(normName(rowName(row))); return now ? [{...row, ...mergeClone(now), id:row.id}] : []; });
    }
    const keptIds = new Set(ownRows.map(row => row.id)), removedTargets = [...ownById].filter(id => !keptIds.has(id)).map(id => `weapon.${id}.`);
    const ownByName = new Map();
    for(const row of ownRows) { const key = normName(rowName(row)); if(!ownByName.has(key)) ownByName.set(key, row); }
    const genRows = list(data.weaponsList);
    // Starting-kit rule. options.baseline.weapons holds the names of our weapon rows at the sheet's source level (the same export that imported the sheet).
    // A generated row the sheet lacks is skipped when the baseline has it: the user deleted it on the site, or a native sheet never had it. A row that
    // is new since the import is appended whatever its damage (Pact of the Blade, soulknife blades). Spell-attack rows are always appended when
    // unmatched: a native sheet keeps spells as text, and these rows are how LSS shows them as attacks. Without baseline.weapons the old fallback applies: a sheet with no physical weapon row of ours is native, and gets only its spell rows.
    const PHYSICAL_DAMAGE = new Set(Object.values(DAMAGE).map(normText));
    const baselineWeapons = Array.isArray(pick(baseline,'weapons')) ? new Set(baseline.weapons.map(name => normName(name))) : null;
    const ownExport = ownRows.some(row => typeof row.id === 'string' && /^weapon-creator-(?!spell-)/.test(row.id) && PHYSICAL_DAMAGE.has(normText(row.dmgType?.value)));
    const used = new Set([...ownById, ...genRows.map(row => row.id)]);
    let freshNumber = 0;
    const freshId = prefix => { while(used.has(`${prefix}${freshNumber}`)) freshNumber++; const id = `${prefix}${freshNumber}`; used.add(id); return id; };
    const weaponIds = new Map(), addedRows = [];
    for(const row of genRows) {
      const match = ownByName.get(normName(rowName(row)));
      if(match) { weaponIds.set(row.id, typeof match.id === 'string' && match.id.startsWith('weapon-creator-') ? match.id : null); continue; }
      const spell = String(row.id).startsWith('weapon-creator-spell-');
      if(baselineWeapons ? !spell && baselineWeapons.has(normName(rowName(row))) : !ownExport && !spell && PHYSICAL_DAMAGE.has(normText(row.dmgType?.value))) { weaponIds.set(row.id, null); continue; }
      const id = ownById.has(row.id) ? freshId(String(row.id).startsWith('weapon-creator-spell-') ? 'weapon-creator-spell-' : 'weapon-creator-') : row.id;
      weaponIds.set(row.id, id);
      addedRows.push({...row, id});
    }
    const isCreatorBonus = bonus => typeof bonus?.id === 'string' && bonus.id.startsWith('bonus-creator-');
    const ownBonuses = list(ownData.bonuses).filter(bonus => isObject(bonus) && !isCreatorBonus(bonus) && !removedTargets.some(target => String(bonus.target ?? '').startsWith(target))).map(bonus => mergeClone(bonus));
    // Sheets up to 3.13.0 asked the player to add the aura by hand: such a bonus stays, and ours is not added on top of it.
    const handmadeAura = bonus => /^save\./.test(String(bonus.target ?? '')) && /аур/i.test(String(bonus.label ?? ''));
    const genBonuses = list(data.bonuses).flatMap(bonus => {
      if(bonus?.id === 'bonus-creator-save' && ownBonuses.some(handmadeAura)) return [];
      const weapon = /^weapon\.(.+)\.attack$/.exec(String(bonus?.target ?? ''));
      if(!weapon) return [bonus];
      if(!weaponIds.has(weapon[1])) return [];
      const id = weaponIds.get(weapon[1]);
      return id === null ? [] : [{...bonus, target:`weapon.${id}.attack`}];
    });
    data.bonuses = [...ownBonuses, ...genBonuses];
    data.weaponsList = [...ownRows.map(row => mergeClone(row)), ...addedRows];
    // Spell cards: our lists first, then the user's own cards. On a 2014 sheet these are the ids outside the 2014 catalogue. On a 2024 sheet a card of
    // the 2024 catalogue is the user's unless our exporter had put it there (baseline.cards), and a card we generate now follows our lists.
    // Unknown ids move only between sheets of one edition.
    const nativeIds = new Set(Object.values(SPELL_IDS));
    const carriesCards = sameCardEdition(raw, is2024 ? '2024' : '2014');
    const official = new Set(is2024 ? Object.values(SPELL_IDS_2024) : []), written = new Set(is2024 ? [...cardsOf(source.spells), ...list(pick(baseline,'cards'))] : []);
    const isCustom = id => typeof id === 'string' && id !== '' && !nativeIds.has(id) && !MERGE_UNSAFE_KEYS.has(id) && !written.has(id) && (!is2024 || carriesCards || official.has(id));
    const cards = mergeClone(source.spells || {});
    const carried = new Set();
    if(carriesCards || is2024) {
      const ownSpells = isObject(raw.spells) ? raw.spells : {};
      for(const key of ['prepared','book','slotless']) {
        const ids = list(cards[key]), seen = new Set(ids);
        for(const id of list(pick(ownSpells,key))) if(isCustom(id) && !seen.has(id)) { ids.push(id); seen.add(id); carried.add(id); }
        cards[key] = ids;
      }
      const grants = list(cards.granted), grantIds = new Set(grants.map(grant => grant?.id));
      for(const grant of list(pick(ownSpells,'granted'))) if(isObject(grant) && isCustom(grant.id) && !grantIds.has(grant.id)) { grants.push({id:grant.id,source:typeof grant.source === 'string' ? grant.source : 'manual'}); grantIds.add(grant.id); carried.add(grant.id); }
      cards.granted = grants;
      // The casting ability of a carried homebrew card is copied from the original sheet.
      const ownAbilities = pick(pick(ownData,'spellsInfo'),'abilities');
      for(const id of carried) { const code = pick(ownAbilities,id); if(ABILITY_CODES.has(code)) { if(!isObject(data.spellsInfo.abilities)) data.spellsInfo.abilities = {}; data.spellsInfo.abilities[id] = code; } }
      // The carried 2024 cards the sheet had marked as available stay marked.
      if(is2024) {
        const listed = list(pick(pick(pick(ownData,'spellsInfo'),'available'),'spells')).filter(id => carried.has(id));
        if(listed.length) data.spellsInfo.available = {...data.spellsInfo.available, spells:[...new Set([...list(data.spellsInfo.available?.spells), ...listed])]};
      }
    }
    if(is2024 && cardsOf(cards).length) {
      // The card mode would hide spells the user keeps as text on the spell tab: such a sheet stays in the text mode.
      const typed = pick(raw.spells,'mode') === 'text' && Object.keys(ownText).some(key => /^spells-level-\d$/.test(key) && blockParagraphs(ownText[key]).length);
      cards.mode = typed ? 'text' : 'cards';
    }
    if(Array.isArray(raw.tags)) wrapper.tags = mergeClone(raw.tags);
    if(isObject(raw.disabledBlocks)) wrapper.disabledBlocks = {...wrapper.disabledBlocks, ...Object.fromEntries(Object.entries(raw.disabledBlocks).filter(([key,blocks]) => !MERGE_UNSAFE_KEYS.has(key) && Array.isArray(blocks)).map(([key,blocks]) => [key, mergeClone(blocks)]))};
    wrapper.spells = cards;
    wrapper.rooms = [];
    wrapper.linkAccess = 'none';
    wrapper.data = JSON.stringify(data);
    return [wrapper];
  }
  return {buildLssExport,richText,SPELL_IDS,SPELL_IDS_2024,spellCardIds,MERGE_MARKER,mergeLssExport,creatorBaseline,lostCards2024};
});
