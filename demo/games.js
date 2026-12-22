// 보카스텝 맛보기 게임: 단어 던전(게임) · 짝맞추기 · 단어 탑 쌓기(미니게임).
// 앱의 같은 게임(ui/RealGames.kt 던전, ui/GameScreens.kt 짝맞추기, ui/TowerGame.kt 탑 쌓기) 규칙을 줄여서 옮겼다.
// demo.js 가 kit(화면 도구)를 넘겨 start(kit, 학년)을 부른다. 아무것도 저장하지 않는다.
(function () {
  'use strict';
  var games = window.VOCA_GAMES = [];

  /** 보기 고르기: 같은 품사를 먼저, 답과 같은 글은 빼고 n개 */
  function others(w, pool, key, n, shuffle) {
    var seen = {}; seen[w[key]] = true;
    var same = [], rest = [];
    shuffle(pool).forEach(function (p) {
      if (seen[p[key]]) return;
      seen[p[key]] = true;
      (p.pos === w.pos ? same : rest).push(p);
    });
    return same.concat(rest).slice(0, n);
  }
  function heartsText(n, max) {
    var s = '';
    for (var i = 0; i < max; i++) s += i < n ? '❤️' : '🤍';
    return s;
  }
  function pop(parent, text, cls) {
    var el = document.createElement('div');
    el.className = 'pop ' + cls;
    el.textContent = text;
    parent.appendChild(el);
    setTimeout(function () { el.remove(); }, 950);
  }
  function restart(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // =====================================================================
  // 1) 단어 던전 (숲 1~5층): 층마다 몬스터 셋, 5층은 보스 도깨비 대장.
  //    맞히면 공격(세 번 연속마다 치명타 2), 틀리면 몬스터 공격력만큼 하트를 잃는다.
  // =====================================================================
  var FOREST = [
    { art: 'art/rat.webp', name: '쥐' },
    { art: 'art/snake.webp', name: '뱀' },
    { art: 'art/boar.webp', name: '멧돼지' }
  ];
  var BOSS = { art: 'art/boss_goblin.webp', name: '도깨비 대장' };
  var HERO_HP = 6;
  var LAST_FLOOR = 5;

  var dungeonGame = {
    id: 'dungeon', kind: '게임', title: '단어 던전', icon: 'art/boss_goblin.webp',
    desc: '숲 1~5층, 문제를 맞혀 몬스터를 무찔러요',
    start: function (kit, grade) { dungeonRun(kit, grade, 1, []); }
  };
  games.push(dungeonGame);

  function foesFor(floor) {
    if (floor === LAST_FLOOR) return [{ art: BOSS.art, name: BOSS.name, max: 5 + floor, hp: 5 + floor, atk: 2, boss: true }];
    var step = (floor - 1) % FOREST.length;
    return [0, 1, 2].map(function (i) {
      var m = FOREST[(step + i) % FOREST.length];
      var hp = 2 + Math.floor(floor / 2);
      return { art: m.art, name: m.name, max: hp, hp: hp, atk: 1, boss: false };
    });
  }

  function dungeonRun(kit, grade, floor, missed) {
    var h = kit.h;
    var pool = kit.gradeWords(grade);
    var deck = [];
    var foes = foesFor(floor);
    var fi = 0, heroHp = HERO_HP, combo = 0, qn = 0, busy = false;
    var timers = [];
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

    var floorsEl = h('div', { class: 'dg-floors', 'aria-label': '숲 ' + floor + '층' });
    for (var f = 1; f <= LAST_FLOOR; f++) floorsEl.appendChild(h('span', { class: f < floor ? 'done' : f === floor ? 'now' : '', text: f === LAST_FLOOR ? '👹' : String(f) }));
    var heartsEl = h('div', { class: 'dg-status' });
    var queueEl = h('div', { class: 'dg-queue' }, foes.map(function (m) { return h('img', { src: m.art, alt: '' }); }));
    var heroEl = h('div', { class: 'dg-hero' }, h('img', { src: 'art/dodo.webp', alt: '도도' }));
    var foeImg = h('img', { alt: '' });
    var foeName = h('span', { class: 'dg-name' });
    var foeHp = h('div');
    var foeEl = h('div', { class: 'dg-foe' }, foeName, h('div', { class: 'dg-hp' }, foeHp), foeImg);
    var scene = h('div', { class: 'dg-scene' + (floor === LAST_FLOOR ? ' boss' : '') }, heartsEl, queueEl, heroEl, foeEl);
    var log = h('div', { class: 'dg-log', role: 'status' });
    var card = h('div', { class: 'card' });

    function drawHearts() { heartsEl.textContent = heartsText(heroHp, HERO_HP); }
    function drawFoe() {
      var m = foes[fi];
      foeImg.src = m.art; foeImg.alt = m.name;
      foeName.textContent = m.name + ' ' + m.hp + '/' + m.max;
      foeHp.style.width = Math.max(0, m.hp / m.max * 100) + '%';
      foeEl.className = 'dg-foe' + (m.boss ? ' big' : '');
      Array.prototype.forEach.call(queueEl.children, function (img, i) { img.className = i < fi ? 'down' : ''; });
    }
    function nextWord() {
      if (!deck.length) deck = kit.shuffle(pool);
      return deck.pop();
    }

    function question() {
      busy = false;
      var w = nextWord();
      var toKo = qn++ % 2 === 0; // 뜻 고르기와 단어 고르기를 번갈아
      var key = toKo ? 'meaning' : 'word';
      var choices = kit.shuffle([w].concat(others(w, pool, key, 3, kit.shuffle)));
      var buttons = choices.map(function (c, i) {
        return h('button', { type: 'button', class: 'choice', lang: toKo ? 'ko' : 'en', onclick: function () { answer(i); } },
          h('span', { class: 'num', text: String(i + 1) }), c[key]);
      });
      card.replaceChildren(
        h('div', { class: 'q-kind', text: toKo ? '알맞은 뜻을 골라 공격하세요' : '알맞은 영어 단어를 골라 공격하세요' }),
        h('div', { class: 'q-main', lang: toKo ? 'en' : 'ko', text: toKo ? w.word : w.meaning }),
        h('div', { class: 'choices two' }, buttons));
      kit.setKeys(function (ev) {
        var k = parseInt(ev.key, 10);
        if (k >= 1 && k <= buttons.length) { ev.preventDefault(); answer(k - 1); }
      });

      function answer(i) {
        if (busy) return;
        busy = true;
        var ok = choices[i] === w;
        buttons.forEach(function (b, j) {
          b.disabled = true;
          if (choices[j] === w) b.classList.add('right'); else if (j === i) b.classList.add('wrong');
        });
        var m = foes[fi];
        if (ok) {
          combo++;
          var crit = combo % 3 === 0;
          var dmg = crit ? 2 : 1;
          m.hp = Math.max(0, m.hp - dmg);
          restart(foeEl, 'shake'); foeEl.classList.add('hit');
          later(function () { foeEl.classList.remove('hit'); }, 180);
          pop(foeEl, crit ? '치명타! -' + dmg : '-' + dmg, crit ? 'crit' : 'good');
          log.textContent = crit ? '세 번 연속 정답! 치명타!' : '정답! ' + m.name + '에게 공격!';
          kit.speak(w.word);
          drawFoe();
          if (m.hp <= 0) {
            foeEl.classList.add('gone');
            log.textContent = m.name + '을(를) 물리쳤어요!';
            later(function () {
              fi++;
              if (fi >= foes.length) cleared(); else { drawFoe(); question(); }
            }, 700);
          } else later(question, 650);
        } else {
          combo = 0;
          heroHp = Math.max(0, heroHp - m.atk);
          missed.push(w);
          restart(heroEl, 'shake');
          pop(heroEl, '💔 -' + m.atk, 'bad');
          log.textContent = '앗! 정답은 ' + w.word + ' = ' + w.meaning;
          drawHearts();
          if (heroHp <= 0) later(lost, 1300); else later(question, 1400);
        }
      }
    }

    function cleared() {
      if (floor === LAST_FLOOR) {
        kit.gameOver(dungeonGame, {
          art: 'art/dodo.webp', score: '숲 정복!', missed: missed,
          msg: '도깨비 대장을 물리치고 숲을 지켰어요! 동굴·사막·설원·화산·유령성은 앱에서 이어져요.',
          retryLabel: '처음부터', appTitle: '앱의 던전은 여섯 지역, 끝없는 층이 있어요'
        });
        return;
      }
      kit.setKeys(null);
      kit.show([
        h('div', { class: 'hero' },
          h('img', { src: 'art/dodo.webp', alt: '도도' }),
          h('div', { class: 'bubble' },
            h('h1', { text: floor + '층 클리어!' }),
            h('p', { class: 'muted', text: floor + 1 === LAST_FLOOR ? '다음은 보스 도깨비 대장이에요. 하트가 다시 꽉 차요.' : '다음 층은 몬스터가 조금 더 튼튼해요. 하트가 다시 꽉 차요.' }))),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', 'data-focus': true, onclick: function () { dungeonRun(kit, grade, floor + 1, missed); } }, (floor + 1) + '층으로'),
          h('button', { type: 'button', class: 'btn soft', onclick: kit.home }, '그만하기'))
      ], '단어 던전 ' + floor + '층', floor / LAST_FLOOR);
    }

    function lost() {
      kit.gameOver(dungeonGame, {
        art: 'art/dodo.webp', score: floor + '층', missed: missed,
        msg: '하트를 다 잃었어요. 틀린 단어를 보고 다시 도전해요!',
        retryLabel: floor + '층 다시 도전', retry: function () { dungeonRun(kit, grade, floor, []); }
      });
    }

    kit.show([
      h('div', { class: 'g-top' }, floorsEl, h('span', { class: 'grow' }), h('span', { class: 'g-pill', text: kit.gradeName(grade) + ' 단어' })),
      scene, log, card
    ], '단어 던전 ' + floor + '층', (floor - 1) / LAST_FLOOR);
    kit.onLeave(function () { timers.forEach(clearTimeout); });
    drawHearts(); drawFoe();
    log.textContent = floor === LAST_FLOOR ? '보스 도깨비 대장이 나타났어요! 틀리면 하트를 두 개 잃어요.' : '숲 ' + floor + '층에 들어왔어요!';
    question();
  }

  // =====================================================================
  // 2) 짝맞추기: 영어 단어와 뜻의 짝을 찾는다. 6쌍씩 두 판, 걸린 시간과 실수를 센다.
  // =====================================================================
  var matchGame = {
    id: 'match', kind: '미니게임', title: '짝맞추기', icon: 'art/match.webp',
    desc: '영어 단어와 뜻의 짝을 빨리 찾아요',
    start: function (kit, grade) { matchRun(kit, grade); }
  };
  games.push(matchGame);

  function matchRun(kit, grade) {
    var h = kit.h;
    var PER = 6, ROUNDS = 2;
    // 뜻이 같은 단어가 한 판에 둘 있으면 짝이 헷갈리므로 뜻이 겹치지 않게 고른다
    var meanings = {};
    var all = kit.shuffle(kit.gradeWords(grade)).filter(function (w) {
      if (meanings[w.meaning]) return false;
      meanings[w.meaning] = true;
      return true;
    }).slice(0, PER * ROUNDS);
    var round = 0, seconds = 0, mistakes = 0, matched = 0, color = 0;
    var missed = [];
    var selW = null, selM = null, busy = false;
    var info = h('span', { class: 'g-pill' });
    var roundEl = h('span', { class: 'g-pill' });
    var grid = h('div', { class: 'mt-grid' });
    var timer = setInterval(function () { seconds++; drawInfo(); }, 1000);
    var timers = [];

    function drawInfo() { info.textContent = '⏱ ' + seconds + '초 · 실수 ' + mistakes; }

    function startRound() {
      var words = all.slice(round * PER, round * PER + PER);
      roundEl.textContent = (round + 1) + '/' + ROUNDS + '판';
      matched = 0; selW = null; selM = null;
      var left = kit.shuffle(words).map(function (w) {
        var b = h('button', { type: 'button', class: 'mt-tile', lang: 'en', text: w.word });
        b.addEventListener('click', function () { pick(b, w, true); });
        return b;
      });
      var right = kit.shuffle(words).map(function (w) {
        var b = h('button', { type: 'button', class: 'mt-tile ko', text: w.meaning });
        b.addEventListener('click', function () { pick(b, w, false); });
        return b;
      });
      grid.replaceChildren(h('div', { class: 'mt-col' }, left), h('div', { class: 'mt-col' }, right));

      function pick(b, w, isWord) {
        if (busy || b.disabled) return;
        if (isWord) {
          if (selW) selW.b.classList.remove('sel');
          selW = { b: b, w: w };
          kit.speak(w.word);
        } else {
          if (selM) selM.b.classList.remove('sel');
          selM = { b: b, w: w };
        }
        b.classList.add('sel');
        if (!selW || !selM) return;
        var a = selW, c = selM;
        selW = null; selM = null;
        a.b.classList.remove('sel'); c.b.classList.remove('sel');
        if (a.w === c.w) {
          var cls = 'c' + (color++ % 6);
          a.b.classList.add(cls); c.b.classList.add(cls);
          a.b.disabled = true; c.b.disabled = true;
          matched++;
          if (matched === words.length) {
            busy = true;
            timers.push(setTimeout(function () {
              busy = false;
              round++;
              if (round < ROUNDS) startRound(); else finish();
            }, 600));
          }
        } else {
          mistakes++;
          missed.push(a.w);
          drawInfo();
          [a.b, c.b].forEach(function (x) { x.classList.add('bad'); restart(x, 'shake'); });
          busy = true;
          timers.push(setTimeout(function () {
            busy = false;
            [a.b, c.b].forEach(function (x) { x.classList.remove('bad'); });
          }, 500));
        }
      }
    }

    function finish() {
      clearInterval(timer);
      kit.gameOver(matchGame, {
        art: 'art/match.webp', score: seconds + '초', missed: missed,
        msg: mistakes === 0 ? '실수 없이 열두 쌍을 다 찾았어요!' : '열두 쌍을 다 찾았어요. 실수 ' + mistakes + '번!'
      });
    }

    kit.show([
      h('div', { class: 'g-top' }, h('span', { text: '단어와 뜻의 짝을 골라요' }), h('span', { class: 'grow' }), roundEl, info),
      grid
    ], '짝맞추기', null);
    kit.onLeave(function () { clearInterval(timer); timers.forEach(clearTimeout); });
    drawInfo();
    startRound();
  }

  // =====================================================================
  // 3) 단어 탑 쌓기: 크레인이 단어 블록을 매달고 좌우로 오간다. 끝에 닿을 때마다 블록 단어가 바뀐다.
  //    위에 나온 뜻과 맞는 단어일 때, 탑 바로 위에서 떨어뜨려 높이 쌓는다.
  //    틀린 단어는 부서지고, 너무 비껴 떨어뜨리면 미끄러져 떨어진다 (둘 다 하트 하나).
  // =====================================================================
  var towerGame = {
    id: 'tower', kind: '미니게임', title: '단어 탑 쌓기', icon: 'art/tower.webp',
    desc: '뜻에 맞는 단어 블록을 높이 쌓아요',
    start: function (kit, grade) { towerRun(kit, grade); }
  };
  games.push(towerGame);

  var BW = 0.4;            // 블록 너비 (판 너비에 대한 비율)
  var BH_RATIO = 0.36;     // 블록 높이 / 너비
  var HALF_SWING = 1350;   // 크레인이 한쪽 끝에서 다른 쪽 끝까지 가는 시간 (ms)
  var MIN_OVERLAP = 0.35;  // 탑에 걸치는 폭이 이보다 적으면 미끄러진다
  var COLORS = ['#4D96FF', '#FFA41B', '#38B36B', '#FF5C8A', '#8E6BFF', '#2EC4B6'];
  var FONT = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

  function towerRun(kit, grade) {
    var h = kit.h;
    var pool = kit.gradeWords(grade).filter(function (w) { return w.word.length <= 14; });
    var rounds = kit.shuffle(pool).slice(0, 10).map(function (w) {
      var wrong = kit.shuffle(pool.filter(function (p) { return p !== w && p.meaning !== w.meaning; })).slice(0, 3);
      return { w: w, cycle: kit.shuffle(wrong.concat([w])) };
    });
    var MAX_HEARTS = 3;
    var round = 0, hearts = MAX_HEARTS, score = 0, combo = 0;
    var missed = [];
    var floors = [];                 // { word, x, color }
    var phase = 'intro';             // intro → play → over
    var hook = 'lower';              // lower → hang → fall → (land | broken | slip) → wait
    var hookT = 0, swing = 0, fallX = 0.5, fallY = 0, fallV = 0, fallWord = null, slipDir = 1;
    var cam = 0, shards = [], pops = [], clock = 0;
    var W = 0, H = 0, dpr = 1, raf = 0, last = 0;

    var heartsEl = h('span', { class: 'g-hearts' });
    var scoreEl = h('span', { class: 'g-pill' });
    var label = h('div', { class: 'label', text: '이렇게 놀아요' });
    var mean = h('div', { class: 'mean', text: '뜻에 맞는 단어가 보일 때 탑 위에서 떨어뜨려요' });
    var canvas = h('canvas', { 'aria-label': '단어 탑 쌓기 판. 누르면 블록을 떨어뜨려요' });
    var wrap = h('div', { class: 'tw-wrap' }, canvas);
    var btn = h('button', { type: 'button', class: 'btn primary', onclick: press }, '시작하기');
    var ctx = canvas.getContext('2d');

    function drawTop() {
      heartsEl.textContent = heartsText(hearts, MAX_HEARTS);
      scoreEl.textContent = floors.length + '층 · ' + score + '점';
    }
    function cur() { return rounds[round]; }
    function bw() { return W * BW; }
    function bh() { return bw() * BH_RATIO; }
    function groundY() { return H - 26; }
    function hangY() { return H * 0.14 + bh() / 2 + 18; }
    function topX() { return floors.length ? floors[floors.length - 1].x : 0.5; }
    function topH() { return bh() * 0.5 + floors.length * bh(); }
    function swingX() { return 0.5 + (0.5 - BW / 2 - 0.03) * Math.sin(swing); }
    function shownWord() {
      var r = cur(), n = r.cycle.length;
      return r.cycle[((Math.floor((swing + Math.PI / 2) / Math.PI) % n) + n) % n];
    }
    function towerTopScreen() { return groundY() - topH() + cam; }

    function resize() {
      dpr = window.devicePixelRatio || 1;
      W = wrap.clientWidth;
      H = Math.round(Math.min(460, Math.max(320, window.innerHeight * 0.55)));
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function press() {
      if (phase === 'intro') { phase = 'play'; btn.textContent = '떨어뜨리기'; startRound(); return; }
      if (phase === 'play' && hook === 'hang') {
        fallWord = shownWord(); fallX = swingX();
        hook = 'fall'; hookT = 0; fallY = 0; fallV = 0;
      }
    }

    function startRound() {
      hook = 'lower'; hookT = 0; fallY = 0; fallV = 0; fallWord = null;
      swing = Math.random() * Math.PI * 2; // 어느 단어부터 보일지 모르게
      label.textContent = '이 뜻의 영어 단어를 쌓아요 (' + (round + 1) + '/' + rounds.length + ')';
      mean.textContent = cur().w.meaning;
      drawTop();
    }

    function addPop(text, good) { pops.push({ text: text, good: good, t: 0 }); }

    function land() {
      var r = cur(), w = fallWord;
      if (w !== r.w) {
        // 뜻이 다른 단어: 부서진다
        hearts--; combo = 0; missed.push(r.w);
        hook = 'broken'; hookT = 0;
        var y = towerTopScreen() - bh() / 2;
        for (var i = 0; i < 8; i++) shards.push({ x: fallX * W + (Math.random() - 0.5) * bw() * 0.8, y: y, vx: (Math.random() - 0.5) * 360, vy: -160 - Math.random() * 260, rot: 0, vr: (Math.random() - 0.5) * 10, color: COLORS[floors.length % COLORS.length], t: 0 });
        addPop(w.word + '는 ' + w.meaning + '예요', false);
        kit.speak(r.w.word);
      } else {
        var dx = fallX - topX();
        var overlap = 1 - Math.abs(dx) / BW;
        if (overlap < MIN_OVERLAP) {
          hearts--; combo = 0;
          hook = 'slip'; hookT = 0; slipDir = dx >= 0 ? 1 : -1;
          addPop('미끄러졌어요!', false);
        } else {
          var perfect = Math.abs(dx) < 0.03;
          combo++;
          var gain = 10 + (perfect ? 5 : 0) + Math.min(combo - 1, 5) * 2;
          score += gain;
          floors.push({ word: w.word, x: perfect ? topX() : fallX, color: COLORS[floors.length % COLORS.length] });
          hook = 'wait'; hookT = 0;
          addPop((perfect ? '딱 맞게! ' : '') + '+' + gain, true);
          kit.speak(w.word);
        }
      }
      drawTop();
    }

    function afterRound() {
      if (hearts <= 0 || round + 1 >= rounds.length) { finish(); return; }
      round++; startRound();
    }

    function finish() {
      phase = 'over';
      cancelAnimationFrame(raf);
      var n = floors.length;
      kit.gameOver(towerGame, {
        art: 'art/tower.webp', score: n + '층 · ' + score + '점', missed: missed,
        msg: n === rounds.length ? '열 층을 하나도 놓치지 않고 쌓았어요!' : hearts <= 0 ? '하트를 다 썼어요. ' + n + '층까지 쌓았어요!' : n + '층을 쌓았어요!'
      });
    }

    function update(dt) {
      clock += dt;
      if (phase === 'play') {
        swing += dt / HALF_SWING * Math.PI;
        hookT += dt;
        if (hook === 'lower' && hookT > 350) { hook = 'hang'; hookT = 0; }
        else if (hook === 'fall') {
          fallV += 2400 * dt / 1000;
          fallY += fallV * dt / 1000;
          if (hangY() + fallY + bh() / 2 >= towerTopScreen()) { fallY = towerTopScreen() - bh() / 2 - hangY(); land(); }
        } else if ((hook === 'broken' && hookT > 700) || (hook === 'slip' && hookT > 750) || (hook === 'wait' && hookT > 450)) {
          hook = 'next';
          afterRound();
        }
      }
      // 탑 꼭대기가 판 가운데쯤 오도록 화면을 내린다
      var want = Math.max(0, topH() - groundY() + H * 0.6);
      cam += (want - cam) * Math.min(1, dt / 180);
      shards.forEach(function (s) { s.t += dt; s.vy += 1400 * dt / 1000; s.x += s.vx * dt / 1000; s.y += s.vy * dt / 1000; s.rot += s.vr * dt / 1000; });
      shards = shards.filter(function (s) { return s.t < 900; });
      pops.forEach(function (p) { p.t += dt; });
      pops = pops.filter(function (p) { return p.t < 1100; });
    }

    function roundRect(x, y, w, hh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + hh - r); ctx.quadraticCurveTo(x + w, y + hh, x + w - r, y + hh);
      ctx.lineTo(x + r, y + hh); ctx.quadraticCurveTo(x, y + hh, x, y + hh - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    function block(cx, cy, color, word, rot) {
      var w = bw(), hh = bh();
      ctx.save();
      ctx.translate(cx, cy);
      if (rot) ctx.rotate(rot);
      ctx.fillStyle = color; roundRect(-w / 2, -hh / 2, w, hh, 8); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.16)'; roundRect(-w / 2, hh / 2 - 7, w, 7, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.25)'; roundRect(-w / 2 + 6, -hh / 2 + 4, w - 12, 5, 3); ctx.fill();
      if (word) {
        var size = Math.min(hh * 0.46, (w * 0.88) / (word.length * 0.6));
        ctx.font = '800 ' + size + 'px ' + FONT;
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(word, 0, 1);
      }
      ctx.restore();
    }
    function mix(a, b, t) {
      var pa = [1, 3, 5].map(function (i) { return parseInt(a.substr(i, 2), 16); });
      var pb = [1, 3, 5].map(function (i) { return parseInt(b.substr(i, 2), 16); });
      return 'rgb(' + pa.map(function (v, i) { return Math.round(v + (pb[i] - v) * t); }).join(',') + ')';
    }

    function draw() {
      var t = Math.min(1, cam / (H * 2.2)); // 높이 올라갈수록 노을빛 하늘
      var sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, mix('#8ED0FF', '#6A5BC9', t));
      sky.addColorStop(1, mix('#E8F6FF', '#FFB38A', t));
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // 구름
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      [[0.18, 0.3], [0.72, 0.5], [0.4, 0.78]].forEach(function (c, i) {
        var x = ((c[0] * W + clock * 0.01 * (i + 1)) % (W + 120)) - 60, y = c[1] * H + (cam * 0.3) % H;
        ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.arc(x + 20, y - 8, 22, 0, 7); ctx.arc(x + 42, y, 16, 0, 7); ctx.fill();
      });
      // 땅과 받침대
      var gy = groundY() + cam;
      if (gy < H + 10) {
        ctx.fillStyle = '#6DBB5C'; ctx.fillRect(0, gy, W, H - gy + 40);
        ctx.fillStyle = '#5AA64C'; ctx.fillRect(0, gy, W, 6);
        ctx.fillStyle = '#9AA1B5'; roundRect(W / 2 - bw() * 0.55, gy - bh() * 0.5, bw() * 1.1, bh() * 0.5, 6); ctx.fill();
      }
      // 쌓은 블록
      floors.forEach(function (f, i) {
        var cy = groundY() - bh() * 0.5 - i * bh() - bh() / 2 + cam;
        if (cy > -bh() && cy < H + bh()) block(f.x * W, cy, f.color, f.word, 0);
      });
      // 크레인
      ctx.fillStyle = '#5E6378'; ctx.fillRect(0, 10, W, 6);
      var hx = (hook === 'fall' || hook === 'broken' || hook === 'slip' || hook === 'wait' || hook === 'next') ? fallX * W : swingX() * W;
      if (phase !== 'intro') {
        ctx.fillStyle = '#F2643D'; roundRect(hx - 14, 6, 28, 16, 4); ctx.fill();
        var color = COLORS[floors.length % COLORS.length];
        if (hook === 'lower' || hook === 'hang') {
          var dy = hook === 'lower' ? -120 * (1 - hookT / 350) : 0;
          var cy = hangY() + dy;
          ctx.strokeStyle = '#5E6378'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(hx, 22); ctx.lineTo(hx, cy - bh() / 2); ctx.stroke();
          block(hx, cy, color, shownWord().word, 0);
        } else if (hook === 'fall') {
          block(fallX * W, hangY() + fallY, color, fallWord.word, 0);
        } else if (hook === 'slip') {
          var k = hookT / 750;
          block(fallX * W + slipDir * k * bw() * 0.9, hangY() + fallY + k * k * H * 0.8, color, fallWord.word, slipDir * k * 1.4);
        }
      } else {
        var fs = Math.min(18, W / 19);
        ctx.font = '700 ' + fs + 'px ' + FONT; ctx.fillStyle = '#1C1470'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('블록 단어는 크레인이 끝에 닿을 때마다 바뀌어요', W / 2, H * 0.35);
        ctx.fillText('틀린 단어나 비껴 떨어진 블록은 하트 하나', W / 2, H * 0.35 + fs * 1.6);
      }
      // 부서진 조각
      shards.forEach(function (s) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        ctx.globalAlpha = Math.max(0, 1 - s.t / 900);
        ctx.fillStyle = s.color; ctx.fillRect(-9, -6, 18, 12);
        ctx.restore();
      });
      // 점수·알림 글자
      pops.forEach(function (p) {
        var k = p.t / 1100;
        ctx.globalAlpha = Math.max(0, 1 - k * k);
        ctx.font = '800 22px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 5; ctx.strokeStyle = '#fff';
        var y = towerTopScreen() - bh() - 10 - k * 40;
        ctx.strokeText(p.text, W / 2, y);
        ctx.fillStyle = p.good ? '#16A36A' : '#E5484D'; ctx.fillText(p.text, W / 2, y);
        ctx.globalAlpha = 1;
      });
    }

    function loop(ts) {
      var dt = last ? Math.min(50, ts - last) : 16;
      last = ts;
      update(dt);
      if (phase !== 'over') { draw(); raf = requestAnimationFrame(loop); }
    }

    canvas.addEventListener('pointerdown', function (ev) { ev.preventDefault(); press(); });
    kit.show([
      h('div', { class: 'g-top' }, heartsEl, h('span', { class: 'grow' }), scoreEl),
      h('div', { class: 'tw-card', 'aria-live': 'polite' }, label, mean),
      wrap,
      h('div', { class: 'row' }, btn),
      h('p', { class: 'note keys', text: '키보드: 스페이스로 떨어뜨려요' })
    ], '단어 탑 쌓기', null);
    kit.setKeys(function (ev) {
      if (ev.target.tagName === 'BUTTON') return; // 버튼에 포커스가 있으면 버튼이 누른다
      if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); press(); }
    });
    resize();
    window.addEventListener('resize', resize);
    kit.onLeave(function () { phase = 'over'; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); });
    drawTop();
    raf = requestAnimationFrame(loop);
  }
})();
