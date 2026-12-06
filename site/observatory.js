// The Observatory Suite (v32):
// 1. Zero-Cold-Start Omnibox: Movies/Shows/Games -> Books, Bookshelf Camera Vision Scan, Goodreads/StoryGraph CSV Unwrapped
// 2. Two-Reader "DNA Splice" (live double-helix blend, overlap %, shared rare genes, and 3 Bridge Books)
// 3. High-Res 1080x1350 Collector Card Poster PNG export, mobile velocity swipe-down, touch/gyro holo, viral deep-links
(function () {
  if (window.Observatory) return;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/\([^)]*\)/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Curated instant screen- & game-to-book Story DNA atlas (instant 0ms response + live /api/media-dna fallback for any title)
  const MEDIA_ATLAS = [
    { k: ['severance'], title: 'Severance (TV)', tags: ['mind_hack', 'consciousness_transfer', 'dystopia_caste', 'urban_weird'], bridge: 'Split selves, eerie corporate control, and puzzle-box dread where your own memory is locked behind a door.' },
    { k: ['interstellar'], title: 'Interstellar (Film)', tags: ['deep_time', 'first_contact', 'space_opera', 'megastructure'], bridge: 'Relativistic time ache, hard orbital survival, and human love stretched across light-years.' },
    { k: ['arrival'], title: 'Arrival (Film)', tags: ['first_contact', 'literary', 'time_loop_or_travel', 'alien_pov'], bridge: 'Linguistic first contact where understanding a truly alien mind rewires how you experience time.' },
    { k: ['dune', 'dune part two'], title: 'Dune (Film)', tags: ['space_opera', 'mythic', 'dystopia_caste', 'weird_bio'], bridge: 'Desert ecology, messianic prophecy, and feudal houses scheming across an unforgiving planet.' },
    { k: ['blade runner', 'blade runner 2049'], title: 'Blade Runner 2049 (Film)', tags: ['cyberpunk', 'noir_detective', 'literary', 'body_mod'], bridge: 'Rain-soaked neon noir asking what makes a manufactured life real.' },
    { k: ['cyberpunk 2077', 'edgerunners'], title: 'Cyberpunk 2077 (Game)', tags: ['cyberpunk', 'body_mod', 'consciousness_transfer', 'heist_or_caper'], bridge: 'Chrome implants, street mercs on a doomed job, and a ghost riding inside your neuralware.' },
    { k: ['outer wilds'], title: 'Outer Wilds (Game)', tags: ['time_loop_or_travel', 'ancient_alien', 'lost_tech', 'deep_time'], bridge: 'Cozy-cosmic wonder: piecing together a vanished civilization across a twenty-two-minute supernova loop.' },
    { k: ['mass effect'], title: 'Mass Effect (Game)', tags: ['space_opera', 'crew_ensemble', 'ancient_alien', 'first_contact'], bridge: 'A loyal multi-species ship crew racing to unite a galaxy before an ancient machine cycle wakes.' },
    { k: ['disco elysium'], title: 'Disco Elysium (Game)', tags: ['noir_detective', 'urban_weird', 'literary', 'humor'], bridge: 'Shattered-mind detective work in a haunted city, equal parts heartbreaking, philosophical, and hilarious.' },
    { k: ['andor', 'rogue one'], title: 'Andor (TV)', tags: ['dystopia_caste', 'heist_or_caper', 'military_sf', 'literary'], bridge: 'Ground-level espionage and ordinary people paying the real price to build a rebellion.' },
    { k: ['the expanse', 'expanse'], title: 'The Expanse (TV)', tags: ['space_opera', 'crew_ensemble', 'ancient_alien', 'military_sf'], bridge: 'Hard-burn solar system politics, a found-family freighter crew, and an alien relic that changes the rules.' },
    { k: ['dark'], title: 'Dark (TV)', tags: ['time_loop_or_travel', 'mind_hack', 'cosmic_horror', 'literary'], bridge: 'Intricate generational time knots where every attempt to prevent fate completes it.' },
    { k: ['scavengers reign'], title: 'Scavengers Reign (TV)', tags: ['weird_bio', 'alien_pov', 'first_contact', 'literary'], bridge: 'Castaways surviving inside a breathtaking, hypnotic alien ecosystem with its own alien logic.' },
    { k: ['silo'], title: 'Silo (TV)', tags: ['dystopia_caste', 'lost_tech', 'noir_detective', 'megastructure'], bridge: 'Ten thousand people sealed underground with forbidden relics and a lie about the sky outside.' },
    { k: ['foundation'], title: 'Foundation (TV)', tags: ['space_opera', 'deep_time', 'mythic', 'consciousness_transfer'], bridge: 'Centuries-spanning imperial collapse, mathematical prophecy, and cloned emperors.' },
    { k: ['3 body problem', 'three body'], title: '3 Body Problem (TV)', tags: ['first_contact', 'deep_time', 'cosmic_horror', 'megastructure'], bridge: 'Civilization-scale physics mind-games under the gaze of a hostile cosmos.' },
    { k: ['black mirror'], title: 'Black Mirror (TV)', tags: ['mind_hack', 'consciousness_transfer', 'cyberpunk', 'dystopia_caste'], bridge: 'Five-minutes-from-now technology twisting human intimacy and identity until they snap.' },
    { k: ['alien', 'aliens', 'romulus'], title: 'Alien (Film)', tags: ['cosmic_horror', 'weird_bio', 'military_sf', 'crew_ensemble'], bridge: 'Blue-collar spacers trapped in industrial corridors with a merciless biological nightmare.' },
    { k: ['the matrix', 'matrix'], title: 'The Matrix (Film)', tags: ['cyberpunk', 'mind_hack', 'combat_heavy', 'mythic'], bridge: 'Waking up inside a simulated reality and bending its code in kinetic, high-stakes combat.' },
    { k: ['ex machina', 'devs'], title: 'Ex Machina / Devs', tags: ['mind_hack', 'consciousness_transfer', 'literary', 'noir_detective'], bridge: 'Chamber-piece tension with a secretive tech founder and an artificial mind outthinking its creator.' },
    { k: ['arcane'], title: 'Arcane (TV)', tags: ['science_fantasy', 'dystopia_caste', 'revenge', 'body_mod'], bridge: 'Undercity vs. gilded towers, volatile arcane tech, and family tragedy fueling a war.' },
    { k: ['halo'], title: 'Halo (Game)', tags: ['military_sf', 'power_armor', 'megastructure', 'ancient_alien'], bridge: 'Armored supersoldiers fighting across a colossal precursor ringworld.' },
    { k: ['subnautica'], title: 'Subnautica (Game)', tags: ['weird_bio', 'ancient_alien', 'lost_tech', 'first_contact'], bridge: 'Solo survival diving deeper into a bioluminescent ocean planet hiding an ancient quarantine.' },
    { k: ['returnal', 'signalis', 'soma'], title: 'Returnal / SOMA (Game)', tags: ['time_loop_or_travel', 'cosmic_horror', 'consciousness_transfer', 'ancient_alien'], bridge: 'Looping psychological sci-fi horror where identity and memory fracture in the dark.' },
    { k: ['portal', 'half life', 'bioshock', 'prey', 'control'], title: 'Control / Prey / Portal (Game)', tags: ['lost_tech', 'urban_weird', 'mind_hack', 'humor'], bridge: 'Exploring a vast, surreal research facility after an anomaly breaks containment.' },
    { k: ['her', 'eternal sunshine'], title: 'Her / Eternal Sunshine (Film)', tags: ['romance', 'literary', 'mind_hack', 'consciousness_transfer'], bridge: 'Tender, melancholy near-future love shaped by memory tech and non-human intimacy.' },
    { k: ['everything everywhere', 'eeaao'], title: 'Everything Everywhere All at Once (Film)', tags: ['time_loop_or_travel', 'humor', 'combat_heavy', 'literary'], bridge: 'Maximalist multiverse chaos anchored by fierce, funny family heart.' },
    { k: ['starfield', 'no mans sky', 'elite dangerous'], title: 'No Man\'s Sky / Starfield (Game)', tags: ['space_opera', 'ancient_alien', 'lost_tech', 'first_contact'], bridge: 'Charting lonely frontiers, strange worlds, and artifacts left at the center of the galaxy.' },
    { k: ['warhammer', '40k', 'helldivers'], title: 'Warhammer 40K / Helldivers', tags: ['military_sf', 'power_armor', 'combat_heavy', 'cosmic_horror'], bridge: 'Relentless drop-pod warfare, power armor, and galactic-scale fanaticism.' },
    { k: ['true detective', 'mindhunter', 'zodiac', 'seven'], title: 'True Detective / Seven', tags: ['noir_detective', 'psychological', 'folk_horror', 'literary'], bridge: 'Obsessive investigators pulled into small-town secrets, occult rot, and bleak philosophical weight.' },
    { k: ['knives out', 'glass onion', 'only murders', 'poker face', 'sherlock'], title: 'Knives Out / Whodunit', tags: ['mystery_puzzle', 'humor', 'satire', 'family_saga'], bridge: 'Razor-sharp clue boxes, eccentric suspects, inheritance schemes, and a detective one step ahead.' },
    { k: ['silence of the lambs', 'hannibal', 'prisoners'], title: 'The Silence of the Lambs', tags: ['psychological', 'noir_detective', 'crime_underworld', 'gothic'], bridge: 'Cat-and-mouse psychological tension where catching a monster requires letting another inside your head.' },
    { k: ['succession', 'industry', 'billion'], title: 'Succession (TV)', tags: ['family_saga', 'court_intrigue', 'satire', 'psychological'], bridge: 'Dynastic knives out in gilded rooms, dark comedy, and damaged heirs fighting for the crown.' },
    { k: ['elden ring', 'dark souls', 'bloodborne'], title: 'Elden Ring / Bloodborne (Game)', tags: ['grimdark', 'mythic', 'dark_magic', 'cosmic_horror'], bridge: 'Shattered gods, decaying kingdoms, cryptic deep lore, and towering mythic bosses.' },
    { k: ['baldurs gate', 'bg3', 'critical role', 'dungeons and dragons', 'witcher'], title: "Baldur's Gate 3 / The Witcher", tags: ['epic_fantasy', 'crew_ensemble', 'dark_magic', 'humor'], bridge: 'A sharp-tongued found-family party, moral grey zones, ancient bargains, and monster-hunting quests.' },
    { k: ['game of thrones', 'house of the dragon'], title: 'Game of Thrones / House of the Dragon', tags: ['epic_fantasy', 'court_intrigue', 'dragons', 'grimdark'], bridge: 'Rival noble houses, ruthless political chess, dragons, and nobody safe from the consequences.' },
    { k: ['hereditary', 'midsommar', 'the witch', 'nosferatu'], title: 'Hereditary / Midsommar (Film)', tags: ['folk_horror', 'gothic', 'psychological', 'family_saga'], bridge: 'Grief curdling into dread through family curses, sun-drenched or candlelit rituals, and uncanny terror.' },
    { k: ['shogun', 'last kingdom', 'gladiator'], title: 'Shogun (TV)', tags: ['historical_epic', 'court_intrigue', 'combat_heavy', 'philosophical'], bridge: 'Immersive historical statecraft, clash of empires, honor codes, and high-stakes survival.' },
    { k: ['tinker tailor', 'slow horses', 'bourne', 'homeland', 'americans'], title: 'Slow Horses / Tinker Tailor', tags: ['espionage', 'mystery_puzzle', 'noir_detective', 'humor'], bridge: 'Cold-eyed tradecraft, burnt-out spies, double agents, and labyrinthine intelligence betrayals.' },
    { k: ['red dead', 'rdr2', 'deadwood', 'no country', 'sicario'], title: 'Red Dead Redemption 2 / No Country', tags: ['crime_underworld', 'historical_epic', 'survival', 'revenge'], bridge: 'Outlaws at the end of an era, frontier violence, loyalty fracturing, and fate closing in.' },
    { k: ['twin peaks', 'alan wake', 'mulholland drive'], title: 'Twin Peaks / Alan Wake', tags: ['urban_weird', 'mystery_puzzle', 'folk_horror', 'psychological'], bridge: 'Small-town coffee and pines hiding surreal dream logic and a dark presence in the woods.' },
    { k: ['parasite', 'white lotus', 'saltburn'], title: 'Parasite / Saltburn (Film)', tags: ['satire', 'psychological', 'dystopia_caste', 'crime_underworld'], bridge: 'Razor-edged class infiltration, dark social satire, and a house full of secrets.' },
    { k: ['oppenheimer', 'chernobyl'], title: 'Oppenheimer / Chernobyl', tags: ['historical_epic', 'philosophical', 'psychological', 'survival'], bridge: 'Brilliant minds racing history, institutional cover-ups, and the moral cost of world-altering power.' },
  ];

  // Sample Splice Archetypes so anyone can test DNA Splice in 1 tap before inviting a real friend
  const SPLICE_PRESETS = [
    { name: 'Maya', cls: 'Void Seer', books: ['blindsight', 'annihilation', 'solar-is', 'sphere'], genes: ['cosmic_horror', 'weird_bio', 'first_contact', 'literary'] },
    { name: 'Kaito', cls: 'Neon Netrunner', books: ['neuromancer', 'snow-crash', 'altered-carbon'], genes: ['cyberpunk', 'mind_hack', 'consciousness_transfer', 'noir_detective'] },
    { name: 'Elena', cls: 'Aeon Chronicler', books: ['hyperion', 'dune', 'children-of-time'], genes: ['deep_time', 'megastructure', 'ancient_alien', 'space_opera'] },
  ];

  const css = `
#sdna-lib .lb-fab{bottom:max(16px,env(safe-area-inset-bottom,0px))!important;height:44px!important;padding:0 16px 0 11px!important;font-size:11px!important;background:#070A1Ce8!important;border-color:#ffffff24!important;box-shadow:0 12px 34px #000b!important;transition:opacity .18s,transform .2s!important}
body[data-step=land] #sdna-lib .lb-fab{bottom:max(62px,calc(env(safe-area-inset-bottom,0px) + 56px))!important}
body.card-open #sdna-lib .lb-fab,body.panel-open #sdna-lib .lb-fab,body.ik-on #sdna-lib .lb-fab,body.gw-on #sdna-lib .lb-fab,html.lo-on #sdna-lib .lb-fab{opacity:0!important;pointer-events:none!important}
@media (max-width:760px){body[data-step=play] #sdna-lib .lb-fab{bottom:calc(max(14px,env(safe-area-inset-bottom,0px)) + 52px)!important}}
@media (max-width:680px){#sdna-lib .lb-fab{width:46px!important;height:46px!important;padding:0!important;border-radius:50%!important;justify-content:center!important;font-size:0!important;gap:0!important;right:max(12px,env(safe-area-inset-right,0px))!important}}

.l2-quick{margin:12px auto 0;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;max-width:600px}
.l2-qbtn{font:700 12.5px/1 Manrope,sans-serif;color:#D5DEF6;background:#0A0E22cc;border:1px solid #9FB4FF40;border-radius:999px;height:38px;padding:0 14px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;transition:border-color .18s,background .18s,color .18s}
@media (max-width:560px){.l2-quick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-width:400px}.l2-qbtn{height:42px;justify-content:center;padding:0 10px;font-size:12.5px}}
.l2-qbtn:hover{border-color:#5CE1FF;color:#fff;background:#5CE1FF1c}
.l2-qbtn i{width:7px;height:7px;border-radius:50%;background:#5CE1FF;display:inline-block;flex:none}
.l2-qbtn.pk i{background:#FF7AC6}.l2-qbtn.ok i{background:#7CE6B8}.l2-qbtn.vb i{background:#FFC857}.l2-qbtn.bd{border-color:#B79CFF66;background:linear-gradient(120deg,#171136d9,#0A0E22d9)}.l2-qbtn.bd i{background:#B79CFF;box-shadow:0 0 8px #B79CFF}
@media (max-width:560px){.l2-qbtn.bd{grid-column:1/-1}}

.bd-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}
@media (max-width:680px){.bd-grid{grid-template-columns:minmax(0,1fr);gap:10px}}
.bd-card{position:relative;border-radius:16px;border:1.5px dashed #B79CFF66;background:radial-gradient(120% 90% at 50% 0%,#261B5299,#070A1Cf2 72%);padding:14px;display:flex;flex-direction:column;gap:9px;transition:border-color .22s,transform .2s}
.bd-card:hover{border-color:#5CE1FFaa}
.bd-card.open{border-style:solid;border-color:#5CE1FF88;background:radial-gradient(120% 90% at 30% 0%,#122B4699,#070A1Cf5 74%);animation:bdOpen .34s cubic-bezier(.2,1,.3,1)}
@keyframes bdOpen{from{transform:scale(.97);filter:brightness(1.35)}to{transform:none;filter:none}}
.bd-seal{display:flex;align-items:center;justify-content:space-between;gap:8px;font:800 10.5px/1 Manrope,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#D4C2FF}
.bd-seal span{color:#AEB9DA;letter-spacing:.06em;font-weight:700;text-transform:none;font-size:11.5px}
.bd-clue{margin:0;font:500 13.5px/1.42 Manrope,sans-serif;color:#EEF3FF;font-style:italic;border-left:2.5px solid #B79CFF;padding-left:10px}
.bd-tags{display:flex;flex-wrap:wrap;gap:5px}
.bd-tags i{font-style:normal;font:700 11px/1.1 Manrope,sans-serif;padding:4px 8px;border-radius:999px;background:#ffffff0d;border:1px solid var(--g,#5CE1FF);color:#fff}
.bd-bars{display:grid;gap:5px;margin-top:2px}
.bd-bar{display:grid;grid-template-columns:56px 1fr 68px;gap:7px;align-items:center;font:600 11px/1 Manrope,sans-serif;color:#AEB9DA}
.bd-bar span:last-child{text-align:right}
.bd-bar u{text-decoration:none;height:5px;border-radius:99px;background:#ffffff1a;display:block;overflow:hidden}
.bd-bar b{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#B79CFF,#5CE1FF)}
.bd-unwrap{margin-top:auto;min-height:42px;border-radius:11px;border:1px solid #B79CFF88;background:linear-gradient(120deg,#B79CFF28,#5CE1FF22);color:#fff;font:800 12.5px/1 Unbounded,sans-serif;cursor:pointer;transition:background .18s,border-color .18s}
.bd-unwrap:hover{background:#5CE1FF;color:#040610;border-color:#5CE1FF}
.bd-rev{display:grid;grid-template-columns:72px minmax(0,1fr);gap:12px;align-items:start}
.bd-rev .cv{width:72px;height:108px;border-radius:6px;cursor:pointer;box-shadow:0 10px 24px #000b}
.bd-rev .cv-t,.bd-rev .cv-a{display:none}
.bd-rev h4{margin:0;font:800 15px/1.18 Unbounded,sans-serif;color:#fff}
.bd-rev em{display:block;font-style:normal;font-size:12.5px;color:#AEB9DA;margin-top:3px}
.bd-rev p{margin:6px 0 0;font-size:12.5px;line-height:1.38;color:#DCE5FF}
.bd-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:4px}
.bd-acts button{flex:1 1 auto;min-height:38px;padding:0 10px;border-radius:9px;border:1px solid #ffffff26;background:#ffffff0c;color:#fff;font:800 12px/1 Manrope,sans-serif;cursor:pointer}
.bd-acts button.pri{background:#5CE1FF;border-color:#5CE1FF;color:#040610}
.bd-acts button.pri.in{background:#7CE6B8;border-color:#7CE6B8}

.obv-back{position:fixed;inset:0;z-index:1100;background:#03050ef2;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);display:grid;place-items:center;padding:max(14px,env(safe-area-inset-top,0px)) 14px max(14px,env(safe-area-inset-bottom,0px));overflow:auto;animation:obvIn .2s cubic-bezier(.22,1,.36,1) both}
@keyframes obvIn{from{opacity:0;transform:scale(.985)}}
.obv-box{width:min(760px,100%);max-height:calc(100dvh - 32px);overflow:auto;-webkit-overflow-scrolling:touch;background:#080C1F;border:1px solid #ffffff28;border-radius:22px;padding:clamp(18px,3vw,30px);box-shadow:0 30px 90px #000e;color:#F2F6FF;font:15px/1.5 Manrope,system-ui,sans-serif;position:relative}
.obv-grab{display:none;width:40px;height:4px;border-radius:99px;background:#ffffff38;margin:-4px auto 10px}
.obv-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.obv-kick{font:800 11px/1 Manrope,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#5CE1FF;margin:0}
.obv-box h2{font:800 clamp(21px,2.5vw,30px)/1.12 Unbounded,sans-serif;margin:4px 0 0;color:#fff}
.obv-x{width:42px;height:42px;border-radius:999px;border:1px solid #ffffff26;background:#ffffff0c;color:#fff;font:700 18px/1 Manrope,sans-serif;cursor:pointer;display:grid;place-items:center;flex:none}
.obv-x:hover{border-color:#5CE1FF}
.obv-tabs{display:flex;gap:6px;background:#ffffff08;border:1px solid #ffffff18;border-radius:14px;padding:4px;margin-bottom:18px;overflow-x:auto;scrollbar-width:none}.obv-tabs::-webkit-scrollbar{display:none}
.obv-tab{flex:1;min-width:max-content;height:38px;padding:0 14px;border-radius:10px;border:0;background:none;color:#AEB9DA;font:700 13.5px Manrope,sans-serif;cursor:pointer;transition:background .16s,color .16s}
.obv-tab.on{background:#5CE1FF;color:#040610;font-weight:800}
.obv-inp{display:flex;gap:8px;flex-wrap:wrap}
.obv-inp input{flex:1 1 200px;height:48px;border-radius:12px;border:1.5px solid #ffffff28;background:#040610;color:#fff;padding:0 16px;font:600 16px Manrope,sans-serif;outline:none}
.obv-inp input:focus{border-color:#5CE1FF}
.obv-pri{height:48px;padding:0 22px;border-radius:12px;border:0;background:#5CE1FF;color:#040610;font:800 14.5px Unbounded,sans-serif;cursor:pointer;white-space:nowrap}
.obv-pri:hover{background:#fff}
.obv-pri:disabled{opacity:.45;cursor:default}
.obv-chips{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.obv-chip{font:700 12.5px Manrope,sans-serif;color:#D5DEF6;background:#ffffff0a;border:1px solid #ffffff1f;border-radius:999px;min-height:36px;padding:7px 13px;cursor:pointer;display:inline-flex;align-items:center;transition:border-color .15s,background .15s,color .15s}
.obv-chip:hover,.obv-chip.on{border-color:#5CE1FF;color:#fff;background:#5CE1FF24}
.obv-drop{border:2px dashed #5CE1FF66;border-radius:16px;padding:26px 18px;text-align:center;background:#5CE1FF08;cursor:pointer;transition:border-color .18s,background .18s;display:block}
.obv-drop:hover{border-color:#5CE1FF;background:#5CE1FF12}
.obv-drop input{position:absolute;opacity:0;width:1px;height:1px}
.obv-drop b{display:block;font:800 17px Unbounded,sans-serif;color:#fff;margin-bottom:4px}
.obv-drop span{font-size:14px;color:#AEB9DA}
.obv-res{margin-top:18px;border-top:1px solid #ffffff1a;padding-top:16px}
.obv-bridge{background:#5CE1FF12;border:1px solid #5CE1FF44;border-radius:14px;padding:12px 15px;margin-bottom:14px}
.obv-bridge b{display:block;font:800 14px Unbounded,sans-serif;color:#5CE1FF;margin-bottom:3px}
.obv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,215px),1fr));gap:12px}
.obv-bk{display:grid;grid-template-columns:56px minmax(0,1fr);gap:11px;align-items:center;padding:10px;border-radius:12px;background:#ffffff08;border:1px solid #ffffff18}
.obv-bk .cv{width:56px;height:84px;cursor:pointer}
.obv-bk .cv-t,.obv-bk .cv-a{display:none}
.obv-bk b{display:block;font:800 14px/1.22 Manrope,sans-serif;color:#fff;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.obv-bk em{display:block;font-style:normal;font-size:12px;line-height:1.28;color:#AEB9DA;margin-top:2px}
.obv-bk button{margin-top:6px;min-height:36px;height:36px;padding:0 12px;border-radius:9px;border:1px solid #5CE1FF66;background:#5CE1FF18;color:#5CE1FF;font:800 12px Manrope,sans-serif;cursor:pointer}
.obv-bk button:hover{background:#5CE1FF;color:#040610}
@media (max-width:680px){
  .obv-back{align-items:end;padding:0}
  .obv-box{width:100%;max-height:90dvh;border-radius:22px 22px 0 0;border-inline:0;border-bottom:0;padding:14px 16px max(18px,env(safe-area-inset-bottom,0px))}
  .obv-grab{display:block}
  .obv-head{margin-bottom:10px}
  .obv-box h2{font-size:20px}
  .obv-tabs{margin-bottom:12px}
  .obv-tab{height:38px;padding:0 12px;font-size:13px}
  .obv-chips{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;margin-inline:-16px;padding:2px 16px 4px;scroll-padding-inline:16px}
  .obv-chips::-webkit-scrollbar{display:none}
  .obv-chip{flex:none;white-space:nowrap}
  .obv-res{margin-top:12px;padding-top:12px}
  .obv-grid{gap:9px}
  .obv-pri{width:100%;justify-content:center}
  .obv-inp .obv-pri{width:auto;padding:0 18px}
}
.obv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:14px}
.obv-stat{background:#ffffff08;border:1px solid #ffffff1a;border-radius:12px;padding:12px}
.obv-stat b{display:block;font:800 24px/1.1 Unbounded,sans-serif;color:#5CE1FF}
.obv-stat span{font-size:12.5px;color:#AEB9DA}
.sp-stage{display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:center;background:#040610;border:1px solid #ffffff18;border-radius:16px;padding:14px;margin-bottom:16px}
.sp-stage canvas{width:150px;height:190px;display:block}
@media (max-width:580px){.sp-stage{grid-template-columns:1fr;justify-items:center}.sp-stage canvas{height:140px}}
`;

  function injectStyles() {
    if (document.getElementById('sdna-obv-css')) return;
    const st = document.createElement('style'); st.id = 'sdna-obv-css'; st.textContent = css;
    document.head.appendChild(st);
  }

  function matchMediaLocal(q) {
    const nq = norm(q); if (nq.length < 2) return [];
    const tokens = nq.split(/[,+/&]|\band\b/).map(s => s.trim()).filter(s => s.length >= 2);
    const hits = [];
    for (const item of MEDIA_ATLAS) {
      if (item.k.some(k => nq.includes(k) || tokens.some(t => k === t || (t.length >= 4 && k.startsWith(t))))) hits.push(item);
    }
    return hits.slice(0, 3);
  }

  function rankBooksForTags(app, tags, excludeIds = new Set(), limit = 6) {
    const valid = tags.filter(t => app.TAGS[t]);
    if (!valid.length) return [];
    return app.B.filter(b => !excludeIds.has(b.id) && !(app.S.nope || []).includes(b.id))
      .map(b => {
        const shared = valid.filter(t => b.tags.includes(t));
        return { b, shared, sc: shared.length * 10 + Math.log10(1 + (b.oln || 0)) };
      })
      .filter(o => o.shared.length > 0)
      .sort((a, c) => c.sc - a.sc)
      .slice(0, limit);
  }

  // ---------- Goodreads & StoryGraph CSV Parser (100% private in-browser) ----------
  function parseCSVRows(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let cur = [], field = '', inQ = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQ) {
        if (ch === '"' && clean[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') inQ = false;
        else field += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { cur.push(field); field = ''; }
        else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && clean[i + 1] === '\n') i++;
          cur.push(field); field = '';
          if (cur.some(x => x.trim())) rows.push(cur);
          cur = [];
        } else field += ch;
      }
    }
    if (field || cur.length) { cur.push(field); if (cur.some(x => x.trim())) rows.push(cur); }
    if (rows.length < 2) return null;
    const hdr = rows[0].map(h => h.trim());
    const idx = name => hdr.findIndex(h => h.toLowerCase() === name.toLowerCase());
    const isGR = idx('Exclusive Shelf') >= 0 || idx('My Rating') >= 0;
    const isSG = idx('Read Status') >= 0 || idx('Star Rating') >= 0;
    if (!isGR && !isSG) return null;

    const iTitle = idx('Title'), iAuthor = isGR ? idx('Author') : idx('Authors');
    const iShelf = isGR ? idx('Exclusive Shelf') : idx('Read Status');
    const iRate = isGR ? idx('My Rating') : idx('Star Rating');
    if (iTitle < 0) return null;

    return rows.slice(1).map(r => ({
      title: (r[iTitle] || '').trim(),
      author: iAuthor >= 0 ? (r[iAuthor] || '').trim() : '',
      shelf: iShelf >= 0 ? (r[iShelf] || '').trim().toLowerCase() : 'read',
      rating: iRate >= 0 ? parseFloat(r[iRate] || '0') || 0 : 0,
      source: isGR ? 'Goodreads' : 'StoryGraph',
    })).filter(r => r.title);
  }

  function matchCSVToCatalog(app, parsed) {
    const byNorm = new Map();
    for (const b of app.B) {
      const k = norm(b.t.split(':')[0]);
      if (!byNorm.has(k)) byNorm.set(k, []);
      byNorm.get(k).push(b);
    }
    const readMatches = [], queueMatches = [], seen = new Set();
    for (const r of parsed) {
      const k = norm(r.title.split(':')[0]);
      const cands = byNorm.get(k) || [];
      const aLast = norm((r.author.split(',')[0] || '').split(/\s+/).pop() || '');
      const hit = cands.find(b => !aLast || norm(b.a).includes(aLast)) || cands[0];
      if (!hit || seen.has(hit.id)) continue;
      seen.add(hit.id);
      if (r.shelf.includes('to-read') || r.shelf.includes('to read')) queueMatches.push(hit);
      else readMatches.push({ b: hit, rating: r.rating });
    }
    return { readMatches, queueMatches, source: parsed[0]?.source || 'CSV', totalRows: parsed.length };
  }

  // ---------- Image downscaler for Bookshelf Camera Scan ----------
  function downscaleImageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image'));
      reader.onload = () => {
        const im = new Image();
        im.onerror = () => reject(new Error('Invalid image'));
        im.onload = () => {
          const maxDim = 1280, scale = Math.min(1, maxDim / Math.max(im.naturalWidth, im.naturalHeight));
          const w = Math.max(1, Math.round(im.naturalWidth * scale)), h = Math.max(1, Math.round(im.naturalHeight * scale));
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(im, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.82));
        };
        im.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function wireSheetSwipe(box, close) {
    if (!box) return;
    let drag = null;
    box.addEventListener('pointerdown', e => {
      if (innerWidth > 680 || box.scrollTop > 4 || e.target.closest('button,a,input,label')) return;
      drag = { id: e.pointerId, y0: e.clientY, t0: performance.now(), dy: 0 };
    });
    box.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dy = Math.max(0, e.clientY - drag.y0);
      if (drag.dy > 6) box.style.transform = `translateY(${drag.dy * .85}px)`;
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const vel = drag.dy / Math.max(1, performance.now() - drag.t0);
      box.style.transform = '';
      if (drag.dy > 96 || (drag.dy > 24 && vel > .35)) close();
      drag = null;
    };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
  }

  // ---------- Unified Omnibox Modal (+ Sequence / Movies / Shelf Scan / Goodreads) ----------
  function openOmnibox(initialTab = 'media', initialQuery = '') {
    const app = window.SDNA; if (!app) return;
    injectStyles();
    document.querySelectorAll('.obv-back,#cardpop,.lvl').forEach(e => e.remove());
    let tab = initialTab;
    const wrap = document.createElement('div'); wrap.className = 'obv-back';
    wrap.innerHTML = `<div class="obv-box" role="dialog" aria-modal="true" aria-label="Sequence into your Story DNA">
      <i class="obv-grab" aria-hidden="true"></i>
      <div class="obv-head"><div><p class="obv-kick">Zero-Cold-Start Sequencer</p><h2>Add to your Story DNA</h2></div><button class="obv-x" type="button" aria-label="Close">&times;</button></div>
      <div class="obv-tabs" role="tablist">
        <button class="obv-tab" data-tab="vibe" type="button">Pick by Vibe</button>
        <button class="obv-tab" data-tab="blind" type="button">Blind Date</button>
        <button class="obv-tab" data-tab="media" type="button">Film, Show or Game</button>
        <button class="obv-tab" data-tab="csv" type="button">Goodreads / StoryGraph</button>
        <button class="obv-tab" data-tab="shelf" type="button">Snap Bookshelf</button>
        <button class="obv-tab" data-tab="book" type="button">Book Title</button>
      </div>
      <div id="obvBody"></div>
    </div>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('.obv-x')) close(); });
    wireSheetSwipe(wrap.querySelector('.obv-box'), close);

    function paintTab() {
      wrap.querySelectorAll('.obv-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
      const body = wrap.querySelector('#obvBody');
      if (tab === 'vibe') {
        let curV = ['vibe_eerie', 'vibe_mysterious'], curG = '';
        const vibes = app.VIBES_LIST || [], vmap = app.VIBE_MAP || {}, combos = app.VIBE_COMBOS || [];
        const renderVibeTab = () => {
          const matches = app.B.filter(b => !app.S.books.includes(b.id) && !(app.S.nope || []).includes(b.id) && (!curG || b.genre === curG))
            .map(b => { const hits = curV.filter(v => app.hasVibe(b, v)); return { b, hits, sc: hits.length * 14 + Math.log10(1 + (b.oln || 0)) }; })
            .filter(o => curV.length ? o.hits.length > 0 : true)
            .sort((a, c) => c.sc - a.sc)
            .slice(0, 6);
          body.innerHTML = `<p style="margin:0 0 10px;color:#AEB9DA">Tap a mood combo or blend up to 3 vibes you are in the mood for tonight.</p>
            <div class="obv-chips" style="margin:0 0 10px">${combos.map(([lbl, vs]) => { const on = vs.length === curV.length && vs.every(x => curV.includes(x)); return `<button type="button" class="obv-chip${on ? ' on' : ''}" data-vc="${esc(vs.join(','))}">${esc(lbl)}</button>`; }).join('')}</div>
            <div class="obv-chips" style="margin:0 0 10px">${vibes.map(g => `<button type="button" class="obv-chip${curV.includes(g[0]) ? ' on' : ''}" data-vt="${esc(g[0])}" title="${esc(g[2])}"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${app.vcol(g[0])};margin-right:6px"></span>${esc(g[1])}</button>`).join('')}</div>
            <div class="obv-chips" style="margin:0 0 12px"><button type="button" class="obv-chip${!curG ? ' on' : ''}" data-vg="">All genres</button>${Object.entries(app.GENRES || {}).map(([k, lbl]) => `<button type="button" class="obv-chip${curG === k ? ' on' : ''}" data-vg="${k}">${esc(lbl)}</button>`).join('')}</div>
            <div class="obv-res" style="margin-top:8px;padding-top:14px">
              <div class="obv-grid">${matches.map(({ b, hits }) => `<div class="obv-bk" data-bid="${esc(b.id)}"><span class="cv-slot"></span><div><b>${esc(b.t)}</b><em>${esc(b.a)} · ${esc((app.GENRES && app.GENRES[b.genre]) || 'Fiction')}</em><em style="color:#FFC857">${esc((hits.length ? hits : curV).slice(0, 2).map(v => (vmap[v] && vmap[v].name) || v).join(' · '))}</em><button type="button" data-seed="${esc(b.id)}">${app.S.books.includes(b.id) ? 'In DNA' : '+ Start from this'}</button></div></div>`).join('')}</div>
              <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="obv-pri" id="obvFullVibes">Open Full Vibe Tuner &rarr;</button></div>
            </div>`;
          body.querySelectorAll('[data-vc]').forEach(b => { b.onclick = () => { curV = b.dataset.vc.split(',').filter(Boolean); renderVibeTab(); }; });
          body.querySelectorAll('[data-vt]').forEach(b => { b.onclick = () => { const v = b.dataset.vt; if (curV.includes(v)) curV = curV.filter(x => x !== v); else if (curV.length >= 3) curV = [...curV.slice(1), v]; else curV = [...curV, v]; renderVibeTab(); }; });
          body.querySelectorAll('[data-vg]').forEach(b => { b.onclick = () => { curG = b.dataset.vg; renderVibeTab(); }; });
          body.querySelectorAll('.obv-bk').forEach(row => { const bk = app.byId[row.dataset.bid]; if (bk) { const c = app.cover(bk, 'div', true); c.onclick = () => { close(); app.openBook(bk); }; row.querySelector('.cv-slot').replaceWith(c); } });
          body.querySelectorAll('[data-seed]').forEach(btn => {
            btn.onclick = () => {
              const id = btn.dataset.seed;
              if (!app.S.books.includes(id)) { app.S.books.push(id); app.tagsOf(app.byId[id]).slice(0, 2).forEach(t => { app.S.love[id + '|' + t] = 1; }); app.S.seen[id] = 1; app.S.save(); }
              close(); app.go('play'); app.toast(`Added ${app.byId[id].t} to your Story DNA.`);
            };
          });
          const fv = body.querySelector('#obvFullVibes');
          if (fv) fv.onclick = () => { close(); app.openVibes(curV); };
        };
        renderVibeTab();
      } else if (tab === 'blind') {
        let curCombo = '', curG = '', seenDeals = new Set(), opened = new Set(), dealt = [];
        const combos = app.VIBE_COMBOS || [], vmap = app.VIBE_MAP || {};
        const redactClue = bk => {
          const rawQ = (bk.says || []).find(s => s && s.k !== 'lost' && s.q && s.q.length > 28 && s.q.length < 185);
          let txt = rawQ ? rawQ.q : (bk.about || '');
          const banned = [bk.t, bk.t.split(':')[0], bk.series || '', (bk.a || '').split(/\s+/).pop() || ''].map(s => s.trim()).filter(s => s.length >= 3);
          for (const w of banned) {
            const rx = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            txt = txt.replace(rx, 'this story');
          }
          txt = txt.replace(/\s*\u2014\s*/g, ', ').replace(/\s+/g, ' ').trim();
          if (!txt || txt.length < 24 || /^this story is a \d/i.test(txt)) {
            const gNames = app.tagsOf(bk).slice(0, 3).map(t => app.tl(t).toLowerCase());
            const [ac, we, de, pa, sc] = bk.ax || [3, 3, 3, 3, 3];
            const pace = pa >= 4 ? 'relentless page-turning momentum' : pa <= 2 ? 'a patient, atmospheric slow burn' : 'steady narrative pull';
            const feel = we >= 4 ? 'deeply strange imagination' : sc >= 4 ? 'sweeping, high-stakes scale' : de >= 4 ? 'rich, layered depth' : 'sharp character focus';
            txt = `Built around ${app.list(gNames)}, combining ${pace} with ${feel}.`;
          }
          return txt.length > 165 ? txt.slice(0, 162).replace(/\s+\S*$/, '') + '...' : txt;
        };
        const dealThree = () => {
          const w = app.weights ? app.weights() : {}, a = app.avg ? app.avg() : null;
          const wantV = curCombo ? curCombo.split(',').filter(Boolean) : [];
          let pool = app.B.filter(b => !app.S.books.includes(b.id) && !app.S.q.includes(b.id) && !(app.S.nope || []).includes(b.id) && (!curG || b.genre === curG) && (!wantV.length || wantV.some(v => app.hasVibe(b, v))));
          if (pool.length > 6) {
            const fresh = pool.filter(b => !seenDeals.has(b.id));
            if (fresh.length >= 3) pool = fresh; else seenDeals.clear();
          }
          const ranked = pool.map(b => {
            let dna = 0; app.tagsOf(b).forEach(t => { dna += w[t] || 0; });
            let axFit = 0; if (a && b.ax) { let d = 0; for (let i = 0; i < 5; i++) d += Math.abs(b.ax[i] - a[i]); axFit = (1 - d / 20) * 3; }
            const vHit = wantV.filter(v => app.hasVibe(b, v)).length * 8;
            const gem = Math.min(2.2, Math.log10(2 + (b.oln || 4)));
            return { b, sc: dna * 3 + axFit + vHit + gem + Math.random() * 2.6 };
          }).sort((p, q) => q.sc - p.sc);
          const picks = [], usedAuthors = new Set();
          for (const item of ranked.slice(0, 28)) {
            if (picks.length >= 3) break;
            if (usedAuthors.has(item.b.a) && ranked.length > 8) continue;
            usedAuthors.add(item.b.a);
            picks.push(item.b);
            seenDeals.add(item.b.id);
          }
          opened = new Set();
          dealt = picks;
        };
        const paintBlind = () => {
          const combosHtml = `<button type="button" class="obv-chip${!curCombo ? ' on' : ''}" data-bdc="">Any mood</button>` + combos.map(([lbl, vs]) => `<button type="button" class="obv-chip${curCombo === vs.join(',') ? ' on' : ''}" data-bdc="${esc(vs.join(','))}">${esc(lbl)}</button>`).join('');
          const genresHtml = `<button type="button" class="obv-chip${!curG ? ' on' : ''}" data-bdg="">All genres</button>` + Object.entries(app.GENRES || {}).map(([k, lbl]) => `<button type="button" class="obv-chip${curG === k ? ' on' : ''}" data-bdg="${k}">${esc(lbl)}</button>`).join('');
          body.innerHTML = `<p style="margin:0 0 8px;color:#AEB9DA">No cover bias. No bestseller hype. Three sealed books matched to your Story DNA by genes and feel alone. Tap any specimen to unwrap it.</p>
            <div class="obv-chips" style="margin:0 0 8px">${combosHtml}</div>
            <div class="obv-chips" style="margin:0 0 10px">${genresHtml}</div>
            <div class="bd-grid">${dealt.map((b, idx) => {
              const isOpen = opened.has(b.id), qOn = app.S.q.includes(b.id);
              const gPills = app.tagsOf(b).slice(0, 3).map(t => `<i style="--g:${app.gcol(t)}">${esc(app.tl(t))}</i>`).join('');
              const vPills = ((b.gn || []).filter(v => vmap[v]).slice(0, 2)).map(v => `<i style="--g:${app.vcol(v)}">${esc(vmap[v].name)}</i>`).join('');
              if (isOpen) {
                return `<div class="bd-card open" data-bid="${esc(b.id)}">
                  <div class="bd-seal"><b>Specimen 0${idx + 1} · Unwrapped</b><span>${esc((app.GENRES && app.GENRES[b.genre]) || 'Fiction')}</span></div>
                  <div class="bd-rev"><span class="cv-slot"></span><div><h4>${esc(b.t)}</h4><em>${esc(b.a)}${b.y ? ' · ' + b.y : ''}</em><p>${esc(app.S.books.length ? 'Matched your Story DNA genes: ' + app.tagsOf(b).slice(0, 3).map(t => app.tl(t)).join(', ') + '.' : redactClue(b))}</p></div></div>
                  <div class="bd-tags">${vPills}${gPills}</div>
                  <div class="bd-acts"><button type="button" class="pri${qOn ? ' in' : ''}" data-bdq="${esc(b.id)}">${qOn ? 'In queue' : '+ Add to queue'}</button><button type="button" data-bdopen="${esc(b.id)}">Open book</button></div>
                </div>`;
              }
              const era = b.y ? `${Math.floor(b.y / 10) * 10}s` : 'Modern';
              const form = b.series && b.no === 1 ? 'Series #1' : b.series ? 'Series entry' : 'Standalone';
              const meta = [app.GENRES && app.GENRES[b.genre], b.pg ? b.pg + 'p' : era, form].filter(Boolean).join(' · ');
              const [ac, we, , pa, sc] = b.ax || [3, 3, 3, 3, 3];
              return `<div class="bd-card" data-bid="${esc(b.id)}">
                <div class="bd-seal"><b>Specimen 0${idx + 1} · Sealed</b><span>${esc(meta)}</span></div>
                <p class="bd-clue">"${esc(redactClue(b))}"</p>
                <div class="bd-tags">${vPills}${gPills}</div>
                <div class="bd-bars">
                  <div class="bd-bar"><span>Slow burn</span><u><b style="width:${pa * 20}%"></b></u><span>Can't stop</span></div>
                  <div class="bd-bar"><span>Familiar</span><u><b style="width:${we * 20}%"></b></u><span>Strange</span></div>
                  <div class="bd-bar"><span>Close-in</span><u><b style="width:${sc * 20}%"></b></u><span>Galactic</span></div>
                </div>
                <button type="button" class="bd-unwrap" data-bdunwrap="${esc(b.id)}">Unwrap Specimen 0${idx + 1}</button>
              </div>`;
            }).join('')}</div>
            <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button type="button" class="obv-pri" id="bdRedeal">Deal 3 new mystery books</button></div>`;
          body.querySelectorAll('[data-bdc]').forEach(btn => { btn.onclick = () => { curCombo = btn.dataset.bdc; dealThree(); paintBlind(); }; });
          body.querySelectorAll('[data-bdg]').forEach(btn => { btn.onclick = () => { curG = btn.dataset.bdg; dealThree(); paintBlind(); }; });
          body.querySelectorAll('[data-bdunwrap]').forEach(btn => { btn.onclick = () => { opened.add(btn.dataset.bdunwrap); paintBlind(); }; });
          body.querySelectorAll('.bd-card.open').forEach(cardEl => {
            const bk = app.byId[cardEl.dataset.bid];
            if (bk) { const c = app.cover(bk, 'div', true); c.onclick = () => { close(); app.openBook(bk); }; const sl = cardEl.querySelector('.cv-slot'); if (sl) sl.replaceWith(c); }
          });
          body.querySelectorAll('[data-bdq]').forEach(btn => {
            btn.onclick = () => {
              const id = btn.dataset.bdq, has = app.S.q.includes(id);
              app.S.q = has ? app.S.q.filter(k => k !== id) : [...app.S.q, id];
              app.S.save(); app.remodel && app.remodel(); app.head && app.head();
              btn.classList.toggle('in', !has);
              btn.textContent = !has ? 'In queue' : '+ Add to queue';
              if (!has) app.toast(`Unwrapped and added ${app.byId[id].t} to your queue.`);
            };
          });
          body.querySelectorAll('[data-bdopen]').forEach(btn => {
            btn.onclick = () => { const bk = app.byId[btn.dataset.bdopen]; if (bk) { close(); app.openBook(bk); } };
          });
          const rd = body.querySelector('#bdRedeal');
          if (rd) rd.onclick = () => { dealThree(); paintBlind(); };
        };
        dealThree();
        paintBlind();
      } else if (tab === 'media') {
        body.innerHTML = `<p style="margin:0 0 12px;color:#AEB9DA">Name 1 to 3 movies, TV shows, anime, or games you loved. We map their story genes and find the books built from the same DNA.</p>
          <form class="obv-inp" id="obvMediaForm"><input id="obvMediaQ" type="text" placeholder="e.g. Severance, Interstellar, Outer Wilds" value="${esc(initialQuery)}" autocomplete="off"><button class="obv-pri" type="submit">Sequence</button></form>
          <div class="obv-chips">${['Severance + Dark', 'True Detective + Knives Out', 'Elden Ring + Witcher', 'Shogun + Succession', 'Interstellar + Arrival', 'Hereditary + Twin Peaks'].map(s => `<button type="button" class="obv-chip" data-preset="${esc(s)}">${esc(s)}</button>`).join('')}</div>
          <div id="obvOut"></div>`;
        const inp = body.querySelector('#obvMediaQ'), out = body.querySelector('#obvOut');
        const runMedia = async q => {
          q = String(q || '').trim(); if (q.length < 2) return;
          const localHits = matchMediaLocal(q);
          let tags = [...new Set(localHits.flatMap(h => h.tags))], works = localHits.map(h => h.title), bridge = localHits.map(h => h.bridge).join(' ');
          if (!localHits.length) {
            out.innerHTML = `<div class="obv-res"><p style="color:#5CE1FF;font-weight:700">Sequencing "${esc(q)}" into Story DNA...</p></div>`;
            try {
              const r = await fetch('/api/media-dna', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }) });
              const j = await r.json();
              if (r.ok && j && j.found && Array.isArray(j.tags) && j.tags.length) {
                tags = j.tags; works = j.works || [q]; bridge = j.bridge || '';
              }
            } catch {}
          }
          if (!tags.length) {
            // Smart keyword fallback across TAGS & GENES so it always gives useful results even offline
            const nq = norm(q);
            tags = Object.keys(app.TAGS).filter(t => nq.split(' ').some(w => w.length >= 3 && norm(app.tl(t) + ' ' + app.TAGS[t][1]).includes(w))).slice(0, 4);
            if (!tags.length) tags = ['first_contact', 'deep_time', 'mind_hack', 'literary'];
            works = [q];
            bridge = `Mapped "${q}" onto closest speculative Story DNA ingredients: ${tags.map(t => app.tl(t)).join(', ')}.`;
          }
          const matches = rankBooksForTags(app, tags, new Set(app.S.books), 6);
          out.innerHTML = `<div class="obv-res">
            <div class="obv-bridge"><b>${esc(works.join(' + '))}</b><span>${esc(bridge)}</span>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${tags.map(t => `<span style="font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;border:1px solid ${app.gcol(t)};color:#fff">${esc(app.tl(t))}</span>`).join('')}</div>
            </div>
            <div class="obv-grid">${matches.map(({ b, shared }) => `<div class="obv-bk" data-bid="${esc(b.id)}"><span class="cv-slot"></span><div><b>${esc(b.t)}</b><em>${esc(b.a)}</em><em style="color:#5CE1FF">${esc(shared.slice(0, 2).map(t => app.tl(t)).join(' · '))}</em><button type="button" data-seed="${esc(b.id)}">${app.S.books.includes(b.id) ? 'In DNA' : '+ Start from this'}</button></div></div>`).join('')}</div>
            <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="obv-pri" id="obvApplyMix">Open these genes in DNA Mixer</button></div>
          </div>`;
          out.querySelectorAll('.obv-bk').forEach(row => {
            const bk = app.byId[row.dataset.bid];
            if (bk) { const c = app.cover(bk, 'div', true); c.onclick = () => { close(); app.openBook(bk); }; row.querySelector('.cv-slot').replaceWith(c); }
          });
          out.querySelectorAll('[data-seed]').forEach(btn => {
            btn.onclick = () => {
              const id = btn.dataset.seed;
              if (!app.S.books.includes(id)) {
                app.S.books.push(id);
                tags.filter(t => app.tagsOf(app.byId[id]).includes(t)).forEach(t => { app.S.love[id + '|' + t] = 1; });
                app.S.seen[id] = 1; app.S.save();
              }
              close(); app.go('play'); app.toast(`Added ${app.byId[id].t} to your Story DNA.`);
            };
          });
          const mixBtn = out.querySelector('#obvApplyMix');
          if (mixBtn) mixBtn.onclick = () => { app.S.mix = tags.slice(0, 6); app.S.save(); close(); app.go('mix'); };
        };
        body.querySelector('#obvMediaForm').onsubmit = e => { e.preventDefault(); body.querySelectorAll('[data-preset]').forEach(c => c.classList.toggle('on', c.dataset.preset === inp.value.trim())); runMedia(inp.value); };
        body.querySelectorAll('[data-preset]').forEach(b => { b.onclick = () => { body.querySelectorAll('[data-preset]').forEach(c => c.classList.toggle('on', c === b)); inp.value = b.dataset.preset; runMedia(inp.value); }; });
        if (initialQuery) runMedia(initialQuery); else setTimeout(() => inp.focus(), 30);
      } else if (tab === 'csv') {
        body.innerHTML = `<p style="margin:0 0 12px;color:#AEB9DA">Drop your Goodreads (<i>My Books &rarr; Import and export</i>) or StoryGraph CSV export. Runs privately in your browser in milliseconds.</p>
          <label class="obv-drop"><input type="file" accept=".csv,text/csv" id="obvCsvFile"><b>Drop Goodreads or StoryGraph CSV</b><span>Matches every book you have read across 2,700+ sci-fi, fantasy, thriller, horror, literary &amp; historical titles</span></label>
          <div id="obvCsvOut"></div>`;
        body.querySelector('#obvCsvFile').onchange = async e => {
          const f = e.target.files && e.target.files[0]; if (!f) return;
          const out = body.querySelector('#obvCsvOut');
          const text = await f.text();
          const parsed = parseCSVRows(text);
          if (!parsed) { out.innerHTML = `<div class="obv-res"><p style="color:#FF86B8;font-weight:700">That file did not look like a Goodreads or StoryGraph export. Check the CSV headers and try again.</p></div>`; return; }
          const res = matchCSVToCatalog(app, parsed);
          // Tally top genes across matched reads
          const gCounts = {};
          res.readMatches.forEach(({ b, rating }) => {
            const w = rating >= 4 ? 2 : 1;
            app.tagsOf(b).forEach(t => { gCounts[t] = (gCounts[t] || 0) + w; });
          });
          const topG = Object.entries(gCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
          out.innerHTML = `<div class="obv-res">
            <div class="obv-stats">
              <div class="obv-stat"><b>${res.totalRows}</b><span>rows in ${esc(res.source)} CSV</span></div>
              <div class="obv-stat"><b>${res.readMatches.length}</b><span>matched reads</span></div>
              <div class="obv-stat"><b>${res.queueMatches.length}</b><span>matched To-Read queue</span></div>
            </div>
            ${topG.length ? `<div class="obv-bridge"><b>Your Lifetime Dominant Genes</b><span>${topG.map(e => app.tl(e[0])).join(' · ')}</span></div>` : ''}
            ${res.readMatches.length || res.queueMatches.length ? `<button type="button" class="obv-pri" id="obvCommitCsv">Import all into my Story DNA</button>` : `<p style="color:#AEB9DA">None of those titles matched the catalog yet.</p>`}
          </div>`;
          const commit = out.querySelector('#obvCommitCsv');
          if (commit) commit.onclick = () => {
            const sorted = res.readMatches.slice().sort((a, b) => (b.rating || 3) - (a.rating || 3));
            sorted.forEach(({ b, rating }, idx) => {
              if (!app.S.books.includes(b.id)) {
                app.S.books.push(b.id);
                if (idx >= 8) app.S.off.push(b.id);
              }
              app.S.seen[b.id] = 1;
              if (rating >= 4 || idx < 5) app.tagsOf(b).slice(0, 3).forEach(t => { app.S.love[b.id + '|' + t] = 1; });
            });
            res.queueMatches.forEach(b => { if (!app.S.books.includes(b.id) && !app.S.q.includes(b.id)) app.S.q.push(b.id); });
            app.S.step = 'play'; app.S.save(); close(); app.go('play');
            app.toast(`Sequenced ${res.readMatches.length} read books and ${res.queueMatches.length} queued books.`);
          };
        };
      } else if (tab === 'shelf') {
        body.innerHTML = `<p style="margin:0 0 12px;color:#AEB9DA">Take a photo of your physical bookshelf, bedside stack, or Kindle library screenshot. Vision reads the spines and sequences every match.</p>
          <label class="obv-drop"><input type="file" accept="image/*" capture="environment" id="obvShelfImg"><b>Snap or Upload Bookshelf Photo</b><span>JPEG, PNG, or WebP, resized automatically on your device before scanning</span></label>
          <div id="obvShelfOut"></div>`;
        body.querySelector('#obvShelfImg').onchange = async e => {
          const f = e.target.files && e.target.files[0]; if (!f) return;
          const out = body.querySelector('#obvShelfOut');
          out.innerHTML = `<div class="obv-res"><p style="color:#5CE1FF;font-weight:700">Reading book spines from your photo...</p></div>`;
          try {
            const dataUrl = await downscaleImageToDataUrl(f);
            const r = await fetch('/api/scan-shelf', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: dataUrl }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) {
              const msg = j && j.error === 'nokey' ? 'Shelf Vision wakes up as soon as the Anthropic key is saved in /admin/. Until then, try Goodreads CSV or Film/Game sequencing!' : 'Could not scan that photo right now. Try clearer lighting or another angle.';
              out.innerHTML = `<div class="obv-res"><p style="color:#FF86B8;font-weight:700">${esc(msg)}</p></div>`; return;
            }
            const matched = j.matched || [];
            out.innerHTML = `<div class="obv-res">
              <div class="obv-bridge"><b>Read ${j.totalRead || 0} spines · ${matched.length} matched in The Library</b><span>${matched.length ? 'Tap below to absorb them straight into your Story DNA.' : 'No sci-fi matches spotted on this shelf.'}</span></div>
              <div class="obv-grid">${matched.map(m => `<div class="obv-bk" data-bid="${esc(m.id)}"><span class="cv-slot"></span><div><b>${esc(m.t)}</b><em>${esc(m.a || '')}</em></div></div>`).join('')}</div>
              ${matched.length ? `<div style="margin-top:14px"><button type="button" class="obv-pri" id="obvAddScanned">Add all ${matched.length} books to my DNA</button></div>` : ''}
            </div>`;
            out.querySelectorAll('.obv-bk').forEach(row => { const bk = app.byId[row.dataset.bid]; if (bk) row.querySelector('.cv-slot').replaceWith(app.cover(bk, 'div', true)); });
            const addBtn = out.querySelector('#obvAddScanned');
            if (addBtn) addBtn.onclick = () => {
              matched.forEach((m, idx) => {
                if (!app.byId[m.id]) return;
                if (!app.S.books.includes(m.id)) { app.S.books.push(m.id); if (idx >= 6) app.S.off.push(m.id); }
                app.S.seen[m.id] = 1;
                app.tagsOf(app.byId[m.id]).slice(0, 2).forEach(t => { app.S.love[m.id + '|' + t] = 1; });
              });
              app.S.step = 'play'; app.S.save(); close(); app.go('play');
              app.toast(`Added ${matched.length} scanned books to your Story DNA.`);
            };
          } catch {
            out.innerHTML = `<div class="obv-res"><p style="color:#FF86B8;font-weight:700">Could not process that image. Try another photo.</p></div>`;
          }
        };
      } else {
        close();
        app.go('pick');
      }
    }

    wrap.querySelectorAll('.obv-tab').forEach(b => { b.onclick = () => { tab = b.dataset.tab; initialQuery = ''; paintTab(); }; });
    paintTab();
  }

  // ---------- Two-Reader "DNA Splice" Observatory ----------
  function encodeMySplice(app) {
    const meName = (app.S.me && app.S.me.name) || (app.S.user && app.S.user.name) || 'Reader';
    const cls = app.klass();
    const g = app.topGenes().filter(e => e[1] >= 1).slice(0, 6).map(e => e[0]);
    const fallbackG = g.length ? g : ['literary', 'cyberpunk', 'weird_bio'];
    const bks = app.S.books.slice(0, 8);
    return [meName.slice(0, 22), cls.slice(0, 26), bks.join(','), fallbackG.join(',')].join('~');
  }

  function parseSpliceToken(raw, app) {
    const parts = String(raw || '').split('~');
    if (parts.length < 4) return null;
    const name = String(parts[0] || 'Friend').slice(0, 24);
    const cls = String(parts[1] || 'Voyager').slice(0, 28);
    const books = String(parts[2] || '').split(',').filter(id => app.byId[id]).slice(0, 12);
    const genes = String(parts[3] || '').split(',').filter(t => app.TAGS[t]).slice(0, 8);
    if (!genes.length) return null;
    return { name, cls, books, genes };
  }

  function drawSpliceHelix(cv, colA, colB) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = 150, H = 190;
    cv.width = W * dpr; cv.height = H * dpr;
    const x = cv.getContext('2d'); x.scale(dpr, dpr);
    x.clearRect(0, 0, W, H);
    x.lineCap = 'round';
    for (let y = 14; y <= H - 14; y += 16) {
      const a = y * 0.055;
      const x1 = W / 2 + Math.cos(a) * 38, x2 = W / 2 - Math.cos(a) * 38;
      const g = x.createLinearGradient(x1, 0, x2, 0);
      g.addColorStop(0, colA); g.addColorStop(1, colB);
      x.strokeStyle = g; x.globalAlpha = 0.42; x.lineWidth = 2;
      x.beginPath(); x.moveTo(x1, y); x.lineTo(x2, y); x.stroke();
    }
    [[1, colA], [-1, colB]].forEach(([sd, col]) => {
      x.beginPath();
      for (let y = 10; y <= H - 10; y += 4) {
        const px = W / 2 + Math.cos(y * 0.055) * 38 * sd;
        y === 10 ? x.moveTo(px, y) : x.lineTo(px, y);
      }
      x.strokeStyle = col; x.globalAlpha = 0.22; x.lineWidth = 7; x.stroke();
      x.globalAlpha = 0.92; x.lineWidth = 2.2; x.stroke();
    });
  }

  function openSpliceModal(incomingPartner = null) {
    const app = window.SDNA; if (!app) return;
    injectStyles();
    document.querySelectorAll('.obv-back,#cardpop,.lvl').forEach(e => e.remove());
    let partner = incomingPartner || SPLICE_PRESETS[0];

    const wrap = document.createElement('div'); wrap.className = 'obv-back';
    wrap.innerHTML = `<div class="obv-box" role="dialog" aria-modal="true" aria-label="Two-Reader DNA Splice">
      <i class="obv-grab" aria-hidden="true"></i>
      <div class="obv-head"><div><p class="obv-kick">Multiplayer Story Blend</p><h2>Cross-Breed Story DNA</h2></div><button class="obv-x" type="button" aria-label="Close">&times;</button></div>
      <div id="spContent"></div>
    </div>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('.obv-x')) close(); });
    wireSheetSwipe(wrap.querySelector('.obv-box'), close);

    function paint() {
      const myG = app.topGenes().filter(e => e[1] >= 1).slice(0, 6).map(e => e[0]);
      const mineGenes = myG.length ? myG : ['literary', 'cyberpunk', 'weird_bio'];
      const meName = (app.S.me && app.S.me.name) || (app.S.user && app.S.user.name) || 'You';
      const shared = mineGenes.filter(g => partner.genes.includes(g));
      const union = [...new Set([...mineGenes, ...partner.genes])];
      const pct = Math.min(98, Math.max(38, Math.round((shared.length / Math.max(1, Math.min(mineGenes.length, partner.genes.length))) * 62 + 34)));
      const readBoth = new Set([...app.S.books, ...(partner.books || [])]);

      // Bridge books: unread by BOTH readers, carrying genes from BOTH genomes!
      const bridgeBooks = app.B.filter(b => !readBoth.has(b.id) && !(app.S.nope || []).includes(b.id))
        .map(b => {
          const hitA = mineGenes.filter(t => b.tags.includes(t));
          const hitB = partner.genes.filter(t => b.tags.includes(t));
          const both = (hitA.length ? 1 : 0) + (hitB.length ? 1 : 0);
          return { b, hitA, hitB, sc: both * 25 + (hitA.length + hitB.length) * 8 + Math.log10(1 + (b.oln || 0)) };
        })
        .filter(o => o.hitA.length && o.hitB.length)
        .sort((a, c) => c.sc - a.sc)
        .slice(0, 3);

      const colA = app.gcol(mineGenes[0], 68), colB = app.gcol(partner.genes[0], 68);
      const myUrl = `https://yourstorydna.com/?splice=${encodeURIComponent(encodeMySplice(app))}`;

      const host = wrap.querySelector('#spContent');
      host.innerHTML = `
        <div class="obv-chips" style="margin:0 0 14px;align-items:center">
          <span style="font-size:13px;color:#AEB9DA;flex:none">Compare with:</span>
          ${SPLICE_PRESETS.map((p, idx) => `<button type="button" class="obv-chip" data-sp="${idx}" style="${partner.name === p.name ? 'border-color:#5CE1FF;color:#fff;background:#5CE1FF22' : ''}">${esc(p.name)} (${esc(p.cls)})</button>`).join('')}
          <button type="button" class="obv-pri" id="spShareBtn" style="margin-left:auto;height:38px;width:auto;padding:0 14px;font-size:12px;flex:none">Copy My Splice Link</button>
        </div>
        <div class="sp-stage">
          <canvas id="spHelix" aria-hidden="true"></canvas>
          <div>
            <p class="obv-kick" style="color:#7CE6B8">${pct}% Genetic Resonance</p>
            <h3 style="font:800 22px/1.15 Unbounded,sans-serif;margin:6px 0;color:#fff">${esc(meName)} &times; ${esc(partner.name)}</h3>
            <p style="margin:0 0 10px;font-size:14px;color:#cfd7f2">${shared.length ? `You share <b>${esc(shared.map(t => app.tl(t)).join(', '))}</b>.` : `Complementary strands: your <b>${esc(app.tl(mineGenes[0]))}</b> meets ${esc(partner.name)}'s <b>${esc(app.tl(partner.genes[0]))}</b>.`}</p>
            <div style="display:flex;flex-wrap:wrap;gap:6px">${union.slice(0, 6).map(t => `<span style="font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;border:1px solid ${app.gcol(t)};color:#fff">${esc(app.tl(t))}</span>`).join('')}</div>
          </div>
        </div>
        <p class="obv-kick" style="margin-bottom:10px">3 Bridge Books Neither of You Has Read</p>
        <div class="obv-grid">${bridgeBooks.map(({ b, hitA, hitB }) => `<div class="obv-bk" data-bid="${esc(b.id)}"><span class="cv-slot"></span><div><b>${esc(b.t)}</b><em>${esc(b.a)}</em><em style="color:#7CE6B8">${esc(app.tl(hitA[0]))} + ${esc(app.tl(hitB[0]))}</em><button type="button" data-qadd="${esc(b.id)}">${app.S.q.includes(b.id) ? 'In queue' : '+ Queue together'}</button></div></div>`).join('')}</div>
      `;
      drawSpliceHelix(host.querySelector('#spHelix'), colA, colB);
      host.querySelectorAll('[data-sp]').forEach(b => { b.onclick = () => { partner = SPLICE_PRESETS[+b.dataset.sp]; paint(); }; });
      host.querySelector('#spShareBtn').onclick = () => app.copy(myUrl, 'Your DNA Splice link is copied. Send it to a friend to cross-breed your shelves!');
      host.querySelectorAll('.obv-bk').forEach(row => {
        const bk = app.byId[row.dataset.bid];
        if (bk) { const c = app.cover(bk, 'div'); c.onclick = () => { close(); app.openBook(bk); }; row.querySelector('.cv-slot').replaceWith(c); }
      });
      host.querySelectorAll('[data-qadd]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.qadd;
          if (!app.S.q.includes(id)) { app.S.q.push(id); app.S.save(); btn.textContent = 'In queue'; app.head(); app.toast(`Added ${app.byId[id].t} to your queue.`); }
        };
      });
    }
    paint();
  }

  // ---------- High-Res Collector Card Poster PNG Export ----------
  function drawCardPoster(cv, app, c, portraitImg) {
    const W = cv.width = 1080, H = cv.height = 1350, x = cv.getContext('2d'), me = app.S.me || {}, hue = me.hue != null ? me.hue : 190, rh = c.rar ? c.rar[2] : 190;
    const F = (w, s, fam = 'Manrope, system-ui, sans-serif') => `${w} ${s}px ${fam}`;
    x.fillStyle = '#04050d'; x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(W * .5, H * .32, 40, W * .5, H * .4, 760);
    g.addColorStop(0, `hsl(${hue} 90% 42% / .46)`); g.addColorStop(.55, `hsl(${rh} 85% 32% / .22)`); g.addColorStop(1, '#04050d');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (portraitImg && portraitImg.naturalWidth) {
      x.save(); x.beginPath(); x.roundRect ? x.roundRect(72, 72, W - 144, H - 144, 42) : x.rect(72, 72, W - 144, H - 144); x.clip();
      const ir = Math.max((W - 144) / portraitImg.naturalWidth, (H * .68) / portraitImg.naturalHeight);
      const iw = portraitImg.naturalWidth * ir, ih = portraitImg.naturalHeight * ir;
      x.drawImage(portraitImg, (W - iw) / 2, 72, iw, ih);
      const fade = x.createLinearGradient(0, H * .36, 0, H * .78); fade.addColorStop(0, '#04050d00'); fade.addColorStop(1, '#04050df8');
      x.fillStyle = fade; x.fillRect(72, 72, W - 144, H - 144);
      x.restore();
    }
    x.strokeStyle = `hsl(${rh} 92% 66%)`; x.lineWidth = 6;
    x.beginPath(); x.roundRect ? x.roundRect(72, 72, W - 144, H - 144, 42) : x.rect(72, 72, W - 144, H - 144); x.stroke();
    x.fillStyle = '#03040Cd9'; x.beginPath(); x.arc(166, 166, 54, 0, 7); x.fill();
    x.strokeStyle = `hsl(${hue} 92% 62%)`; x.lineWidth = 5; x.stroke();
    x.textAlign = 'center'; x.fillStyle = `hsl(${hue} 92% 70%)`; x.font = F(800, 18); x.fillText('LV', 166, 150);
    x.fillStyle = '#fff'; x.font = F(900, 42, 'Unbounded, sans-serif'); x.fillText(String(c.lv), 166, 192);
    const rarName = c.rar ? c.rar[1] : 'Common';
    x.textAlign = 'right'; x.fillStyle = `hsl(${rh} 95% 74%)`; x.font = F(800, 24); x.fillText(rarName.toUpperCase() + ' CARD', W - 118, 172);
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = F(900, 72, 'Unbounded, sans-serif');
    x.fillText(String(me.name || 'Reader').slice(0, 18), 118, H - 420);
    x.fillStyle = `hsl(${hue} 92% 68%)`; x.font = F(800, 34); x.fillText(c.title, 118, H - 368);
    const stats = c.stats || [50, 60, 60, 60, 60], statNames = (app.CD && app.CD.STAT) || ['Action', 'Weird', 'Depth', 'Pace', 'Scale'];
    const bw = (W - 236 - 48) / 5;
    stats.forEach((v, i) => {
      const sx = 118 + i * (bw + 12), sy = H - 320;
      x.fillStyle = '#ffffff14'; x.fillRect(sx, sy, bw, 94);
      x.fillStyle = '#aeb9da'; x.font = F(800, 17); x.textAlign = 'center'; x.fillText(statNames[i].toUpperCase(), sx + bw / 2, sy + 30);
      x.fillStyle = '#fff'; x.font = F(900, 34, 'Unbounded, sans-serif'); x.fillText(String(v), sx + bw / 2, sy + 72);
      x.fillStyle = `hsl(${hue} 92% 62%)`; x.fillRect(sx + 12, sy + 82, (bw - 24) * (v / 100), 5);
    });
    x.textAlign = 'left';
    const genes = ((c.owned && c.owned.length ? c.owned : c.role && c.role.g) || ['literary', 'cyberpunk']).slice(0, 5);
    genes.forEach((t, i) => { x.fillStyle = app.gcol(t, 66); x.beginPath(); x.arc(134 + i * 32, H - 172, 10.5, 0, 7); x.fill(); });
    const gx = 134 + genes.length * 32 + 8, maxGw = W - 118 - gx;
    let gTxt = genes.map(t => app.tl(t)).join(' · '), gFs = 22;
    x.font = F(700, gFs);
    while (gFs > 16 && x.measureText(gTxt).width > maxGw) { gFs -= 1; x.font = F(700, gFs); }
    while (gTxt.length > 12 && x.measureText(gTxt).width > maxGw) gTxt = gTxt.replace(/\s*·\s*[^·]+$/, '');
    x.fillStyle = '#ffffffd9'; x.fillText(gTxt, gx, H - 165);
    x.fillStyle = '#fff'; x.font = F(900, 28, 'Unbounded, sans-serif'); x.fillText('THE LIBRARY', 118, H - 108);
    x.textAlign = 'right'; x.fillStyle = `hsl(${hue} 92% 72%)`; x.font = F(700, 22); x.fillText('yourstorydna.com', W - 118, H - 108);
  }

  function openHeroPosterModal(app) {
    if (!app.S.me) return false;
    const c = app.cdModel(), who = app.S.me.name || 'Reader', rarName = c.rar ? c.rar[1] : 'Reader';
    const text = `My reader card on The Library: ${who}, ${c.title} (LV ${c.lv} ${rarName}). https://yourstorydna.com/?splice=${encodeURIComponent(encodeMySplice(app))}`;
    const last = document.activeElement, im = new Image();
    const show = img => {
      document.querySelectorAll('#shr').forEach(e => e.remove());
      const el = document.createElement('div'); el.id = 'shr'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Share your reader card');
      el.innerHTML = `<div class="shw"><canvas role="img" aria-label="${esc(who)}, ${esc(c.title)} collector card"></canvas></div>
<div class="shb"><p><b>${esc(who)}, ${esc(c.title)}.</b> Level ${c.lv} ${esc(rarName)} collector card.</p><div><button class="go" data-s="share">Share it</button><button class="glass" data-s="save">Save image</button><button class="glass" data-s="text">Copy splice link</button><button class="glass" data-s="x">Close</button></div></div>`;
      document.body.append(el);
      const cv = el.querySelector('canvas'); drawCardPoster(cv, app, c, img);
      const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); if (last && last.focus) last.focus({ preventScroll: true }); };
      const blob = () => new Promise(r => cv.toBlob(r, 'image/png'));
      const save = async () => { const b = await blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'my-reader-card.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); app.toast('Saved your collector card image.'); };
      el.addEventListener('click', async ev => {
        const s = ev.target.closest('[data-s]'); if (!s) { if (ev.target === el) close(); return; }
        const k = s.dataset.s;
        if (k === 'x') return close();
        if (k === 'text') return app.copy(text, 'Your card & DNA splice link is copied.');
        if (k === 'save') return save();
        try {
          const b = await blob(), f = new File([b], 'my-reader-card.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f], text });
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); app.toast('Card image copied. Paste it anywhere.');
        } catch (err) { if (err && err.name === 'AbortError') return; save(); }
      });
    };
    im.onload = () => show(im); im.onerror = () => show(null);
    im.src = app.cdArt(app.S.me, c.stage || 1);
    return true;
  }

  // ---------- Boot & Wire into Hero Search, Stage 1 Picker, Mobile Card, and Deep-Links ----------
  function boot() {
    const app = window.SDNA;
    if (!app) return setTimeout(boot, 60);
    injectStyles();

    // 1. Add calm zero-cold-start quick pills right under the Hero search box (#l2search)
    const l2search = document.querySelector('.l2-search');
    if (l2search && !document.querySelector('.l2-quick')) {
      const row = document.createElement('div'); row.className = 'l2-quick';
      row.innerHTML = `<button type="button" class="l2-qbtn vb" data-obv="vibe"><i></i>Pick by Vibe</button>
        <button type="button" class="l2-qbtn" data-obv="media"><i></i>Film or Game &rarr; Books</button>
        <button type="button" class="l2-qbtn ok" data-obv="csv"><i></i>Import Goodreads</button>
        <button type="button" class="l2-qbtn pk" data-obv="shelf"><i></i>Snap Bookshelf</button>
        <button type="button" class="l2-qbtn bd" data-obv="blind"><i></i>Blind Date with a Book</button>`;
      l2search.insertAdjacentElement('afterend', row);
    }

    // Global [data-obv] trigger so any drawer or hero button can open a specific Omnibox tab
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-obv]');
      if (b) { e.preventDefault(); e.stopPropagation(); openOmnibox(b.dataset.obv); }
    });

    // 2. Enhance Hero Search (#l2q) dropdown with instant Film / Show / Game matches
    const l2q = document.getElementById('l2q'), l2out = document.getElementById('l2out');
    if (l2q && l2out) {
      l2q.addEventListener('input', () => {
        const v = l2q.value.trim(); if (v.length < 2) return;
        const mHits = matchMediaLocal(v);
        l2out.querySelectorAll('.l2-media-sec').forEach(e => e.remove());
        const box = document.createElement('div'); box.className = 'l2-media-sec';
        if (mHits.length) {
          box.innerHTML = `<h4>Film, Show &amp; Game DNA</h4>` + mHits.map(m => `<button type="button" class="l2-r" data-media="${esc(m.title)}"><i class="dot" style="background:#FF7AC6"></i><span><b>${esc(m.title)} &rarr; Books</b><em>${esc(m.tags.slice(0, 3).map(t => app.tl(t)).join(' · '))}</em></span><u>Sequence</u></button>`).join('');
          l2out.prepend(box);
        } else if (!l2out.querySelector('[data-open]')) {
          box.innerHTML = `<button type="button" class="l2-r" data-media="${esc(v)}"><i class="dot" style="background:#7CE6B8"></i><span><b>Translate "${esc(v)}" from Film, Show, or Game</b><em>Map its story genes to books in The Library</em></span><u>Sequence</u></button>`;
          l2out.append(box);
        }
        l2out.hidden = false;
      });
      l2out.addEventListener('click', e => {
        const m = e.target.closest('[data-media]');
        if (m) { e.preventDefault(); e.stopPropagation(); l2out.hidden = true; openOmnibox('media', m.dataset.media); }
      });
    }

    // 3. Global action hooks: data-act="omni", data-act="splice", data-act="sharehero"
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'omni') { e.preventDefault(); e.stopPropagation(); openOmnibox('media'); }
      else if (act === 'splice') { e.preventDefault(); e.stopPropagation(); openSpliceModal(); }
      else if (act === 'sharehero' && app.S.me) { e.preventDefault(); e.stopImmediatePropagation(); openHeroPosterModal(app); }
    }, true);

    // 4. Mobile swipe-down to dismiss #card bottom sheet + touch/gyro holo foil
    const cardEl = document.getElementById('card');
    if (cardEl) {
      let drag = null;
      cardEl.addEventListener('pointerdown', e => {
        if (innerWidth > 940 || cardEl.scrollTop > 4 || e.target.closest('button,a')) return;
        drag = { id: e.pointerId, y0: e.clientY, t0: performance.now(), dy: 0 };
      });
      cardEl.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        drag.dy = Math.max(0, e.clientY - drag.y0);
        if (drag.dy > 6) cardEl.style.transform = `translateY(${drag.dy * .85}px)`;
      });
      const endDrag = e => {
        if (!drag || e.pointerId !== drag.id) return;
        const vel = drag.dy / Math.max(1, performance.now() - drag.t0);
        cardEl.style.transform = '';
        if (drag.dy > 96 || (drag.dy > 24 && vel > .35)) app.select('');
        drag = null;
      };
      cardEl.addEventListener('pointerup', endDrag); cardEl.addEventListener('pointercancel', endDrag);
    }

    if (!calm) {
      document.addEventListener('touchmove', e => {
        const el = e.target.closest && e.target.closest('[data-tilt],.fc'); if (!el || !e.touches[0]) return;
        const r = el.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.touches[0].clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.touches[0].clientY - r.top) / r.height));
        el.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        el.style.setProperty('--ry', ((x - .5) * 16).toFixed(1) + 'deg'); el.style.setProperty('--rx', ((.5 - y) * 12).toFixed(1) + 'deg');
      }, { passive: true });
    }

    // 5. Handle incoming ?splice= / ?dna= / ?book= / ?gene= viral URLs
    try {
      const p = new URLSearchParams(location.search);
      const sp = p.get('splice'), bk = p.get('book'), gn = p.get('gene');
      if (sp) {
        const partner = parseSpliceToken(sp, app);
        if (partner) setTimeout(() => openSpliceModal(partner), 240);
      } else if (bk && app.byId[bk]) {
        setTimeout(() => app.openBook(app.byId[bk]), 220);
      } else if (gn && app.TAGS[gn]) {
        setTimeout(() => { if (window.FRAG && window.FRAG.has(gn)) window.FRAG.frag(gn); else if (window.L3 && window.L3.toGene) window.L3.toGene(gn); }, 220);
      }
    } catch {}
  }

  window.Observatory = { openOmnibox, openSpliceModal, openBlindDate: () => openOmnibox('blind') };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
