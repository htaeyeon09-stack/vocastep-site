// 보카스텝 웹 맛보기 (docs/store/WEB.md).
// 학년 고르기 → 단어 10개 학습 → 퀴즈 10문제 → 결과·앱 안내. 아무것도 저장하거나 보내지 않는다.
(function () {
  'use strict';

  var PLAY_URL = 'https://play.google.com/store/apps/details?id=com.vocastep.words';
  var ROUND = 10;
  var DATA = window.VOCA_DEMO;
  var app = document.getElementById('app');
  var stepEl = document.getElementById('step');
  var bar = document.getElementById('bar');
  var GRADE_NAMES = { 1: '초1', 2: '초2', 3: '초3', 4: '초4', 5: '초5', 6: '초6', 7: '중1', 8: '중2', 9: '중3', 10: '고1', 11: '고2', 12: '고3' };

  // ---- 화면 만들기 도우미 ----
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  var cleanup = null;
  function show(nodes, step, progress) {
    if (cleanup) { var c = cleanup; cleanup = null; c(); }
    app.replaceChildren.apply(app, nodes.filter(Boolean));
    stepEl.textContent = step || '';
    bar.hidden = progress == null;
    if (progress != null) bar.firstElementChild.style.width = Math.round(progress * 100) + '%';
    window.scrollTo(0, 0);
    var first = app.querySelector('[data-focus]');
    if (first) first.focus({ preventScroll: true });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---- 단어 ----
  function toWord(r) { return { word: r[0], pos: r[1], meaning: r[2], ipa: r[3], ex: r[4], exKo: r[5], s: r[6], e: r[7] }; }
  function gradeWords(g) { return DATA.grades[String(g)].map(toWord); }

  // ---- 발음 (브라우저 읽기 기능, 기기 안의 영어 목소리를 먼저) ----
  var synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  var voice = null;
  function pickVoice() {
    if (!synth) return;
    var en = synth.getVoices().filter(function (v) { return /^en([-_]|$)/i.test(v.lang); });
    function find(f) { for (var i = 0; i < en.length; i++) if (f(en[i])) return en[i]; return null; }
    voice = find(function (v) { return v.localService && /en[-_]US/i.test(v.lang); })
      || find(function (v) { return v.localService; })
      || find(function (v) { return /en[-_]US/i.test(v.lang); })
      || en[0] || null;
  }
  // 목소리 목록은 늦게 올 때가 있어서, 처음 화면이면 다시 그린다 (듣기 안내 문구)
  if (synth) { pickVoice(); synth.addEventListener('voiceschanged', function () { pickVoice(); if (state.screen === 'home') home(); }); }
  function canSpeak() { return !!(synth && voice); }
  function speak(text, slow) {
    if (!canSpeak()) return;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = slow ? 0.75 : 0.9;
    synth.speak(u);
  }
  function speakButton(text, label) {
    if (!canSpeak()) return null;
    return h('button', { type: 'button', class: 'speak', 'aria-label': label || '듣기', title: '듣기', onclick: function () { speak(text); } }, '🔊');
  }

  // ---- 상태 (이 탭 안에서만, 새로 고치면 처음부터) ----
  var state = { screen: '', grade: 0, round: 0, words: [], index: 0, quiz: [], qi: 0, answered: false, missed: [], right: 0 };
  var keyHandler = null;
  document.addEventListener('keydown', function (ev) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (keyHandler) keyHandler(ev);
  });

  // ---- 1. 처음 화면 ----
  function home() {
    state.screen = 'home';
    keyHandler = null;
    function gradeButtons(from, to) {
      var out = [];
      for (var g = from; g <= to; g++) (function (g) {
        out.push(h('button', { type: 'button', class: 'btn soft', onclick: function () { startGrade(g, 0); } }, GRADE_NAMES[g]));
      })(g);
      return h('div', { class: 'grid' }, out);
    }
    show([
      h('div', { class: 'hero' },
        h('img', { src: 'paf.webp', alt: '강아지 파프' }),
        h('div', { class: 'bubble' },
          h('h1', { text: '파프랑 영단어 배워 볼까요?' }),
          h('p', { class: 'muted', text: '학년을 고르면 단어 10개를 배우고 퀴즈 10문제를 풀어요. 게임으로 놀 수도 있어요. 회원 가입 없이 바로 시작해요.' }))),
      h('h2', { text: '단어 배우기' }),
      h('div', { class: 'grid-label', text: '초등학교' }), gradeButtons(1, 6),
      h('div', { class: 'grid-label', text: '중학교' }), gradeButtons(7, 9),
      h('div', { class: 'grid-label', text: '고등학교' }), gradeButtons(10, 12),
      gameSection(),
      !canSpeak() && h('p', { class: 'note', text: '이 브라우저에는 영어 읽기 목소리가 없어서 발음 듣기와 듣기 문제는 빠져요. 크롬이나 엣지에서는 대부분 들려요.' }),
      appCard('맛보기는 학년마다 ' + DATA.perGrade + '단어까지예요')
    ]);
  }

  // ---- 게임 (games.js 가 window.VOCA_GAMES 에 넣는다) ----
  function gameSection() {
    var games = window.VOCA_GAMES || [];
    if (!games.length) return null;
    return h('section', null,
      h('h2', { text: '게임으로 놀기' }),
      h('div', { class: 'games' }, games.map(function (g) {
        return h('button', { type: 'button', class: 'game-card', onclick: function () { openGame(g); } },
          h('img', { src: g.icon, alt: '' }),
          h('span', { class: 'game-kind', text: g.kind }),
          h('b', { text: g.title }),
          h('span', { class: 'muted', text: g.desc }));
      })),
      state.grade > 0 && h('p', { class: 'note', text: '게임은 ' + GRADE_NAMES[state.grade] + ' 단어로 해요. 결과 화면에서 학년을 바꿀 수 있어요.' }));
  }

  function openGame(game) {
    if (state.grade > 0) startGame(game); else pickGrade(game);
  }

  function pickGrade(game) {
    state.screen = 'pick';
    keyHandler = null;
    function row(from, to) {
      var out = [];
      for (var g = from; g <= to; g++) (function (g) {
        out.push(h('button', { type: 'button', class: 'btn soft' + (g === state.grade ? ' on' : ''), onclick: function () { state.grade = g; startGame(game); } }, GRADE_NAMES[g]));
      })(g);
      return h('div', { class: 'grid' }, out);
    }
    show([
      h('h1', { text: game.title }),
      h('p', { class: 'muted', text: '어느 학년 단어로 할까요?' }),
      h('div', { class: 'grid-label', text: '초등학교' }), row(1, 6),
      h('div', { class: 'grid-label', text: '중학교' }), row(7, 9),
      h('div', { class: 'grid-label', text: '고등학교' }), row(10, 12)
    ], game.title);
  }

  function startGame(game) {
    state.screen = 'game';
    keyHandler = null;
    game.start(kit, state.grade);
  }

  /** 게임 결과: 점수, 한 줄 말, 틀린 단어, 다시 하기·다른 게임·학년 바꾸기 + 앱 안내 */
  function gameOver(game, o) {
    state.screen = 'result';
    keyHandler = null;
    var missed = [];
    (o.missed || []).forEach(function (w) { if (missed.indexOf(w) < 0) missed.push(w); });
    show([
      h('div', { class: 'hero' },
        h('img', { src: o.art || 'paf.webp', alt: '' }),
        h('div', { class: 'bubble' },
          h('p', { class: 'muted', text: game.title, style: 'margin:0;font-weight:700' }),
          h('p', { class: 'score', text: o.score }),
          h('p', { text: o.msg, style: 'margin:0' }))),
      missed.length > 0 && h('h2', { text: '틀린 단어' }),
      missed.length > 0 && h('ul', { class: 'missed' }, missed.map(function (w) {
        return h('li', null, h('b', { lang: 'en', text: w.word }), h('span', { class: 'muted', text: w.meaning }));
      })),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', 'data-focus': true, onclick: o.retry || function () { startGame(game); } }, o.retryLabel || '다시 하기'),
        h('button', { type: 'button', class: 'btn soft', onclick: home }, '다른 게임')),
      h('button', { type: 'button', class: 'btn ghost', onclick: function () { pickGrade(game); } }, '학년 바꾸기 (지금 ' + GRADE_NAMES[state.grade] + ')'),
      appCard(o.appTitle || '앱에는 게임 3개와 미니게임 7개가 있어요')
    ], game.title + ' 결과', null);
  }

  function appCard(title) {
    return h('section', { class: 'app' },
      h('h2', { text: title, style: 'margin-top:0' }),
      h('p', { class: 'muted', text: '보카스텝 앱에서는' }),
      h('ul', null,
        h('li', { text: '초1부터 고3까지 학년별 영단어 전부' }),
        h('li', { text: '레벨 테스트로 내 수준에서 시작' }),
        h('li', { text: '잊을 때쯤 다시 나오는 복습과 오답노트' }),
        h('li', { text: '게임·이야기 듣기·말하기 연습, 파프 키우기' })),
      h('a', { class: 'btn primary', href: PLAY_URL, target: '_blank', rel: 'noopener' }, 'Google Play에서 앱 받기'));
  }

  // ---- 2. 학습 카드 ----
  function startGrade(g, round) {
    state.grade = g; state.round = round;
    state.words = gradeWords(g).slice(round * ROUND, round * ROUND + ROUND);
    state.index = 0;
    study();
  }

  function study() {
    state.screen = 'study';
    var w = state.words[state.index];
    var n = state.words.length;
    var last = state.index === n - 1;
    function next() { if (last) startQuiz(); else { state.index++; study(); } }
    function prev() { if (state.index > 0) { state.index--; study(); } }
    keyHandler = function (ev) {
      if (ev.key === 'ArrowRight' || (ev.key === 'Enter' && ev.target === document.body)) { ev.preventDefault(); next(); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); prev(); }
      else if (ev.key === ' ' && ev.target === document.body) { ev.preventDefault(); speak(w.word); }
    };
    show([
      h('div', { class: 'card' },
        h('div', { class: 'word-line' },
          h('div', null,
            h('p', { class: 'word', lang: 'en', text: w.word }),
            w.ipa && h('div', { class: 'ipa', text: '[' + w.ipa + ']' })),
          speakButton(w.word, w.word + ' 듣기')),
        h('div', { class: 'meaning' }, h('span', { class: 'pos', text: w.pos }), w.meaning),
        h('div', { class: 'example' },
          h('div', { class: 'word-line' },
            h('p', { class: 'en', lang: 'en' }, w.ex.slice(0, w.s), h('mark', { text: w.ex.slice(w.s, w.e) }), w.ex.slice(w.e)),
            speakButton(w.ex, '예문 듣기')),
          h('p', { class: 'ko', text: w.exKo }))),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn soft', onclick: prev, disabled: state.index === 0 }, '이전'),
        h('button', { type: 'button', class: 'btn primary', onclick: next, 'data-focus': true }, last ? '퀴즈 풀기' : '다음')),
      h('p', { class: 'note keys', text: '키보드: ← → 로 넘기고, 스페이스로 듣기' })
    ], GRADE_NAMES[state.grade] + ' 학습 ' + (state.index + 1) + '/' + n, (state.index + 1) / n);
    setTimeout(function () { speak(w.word); }, 150);
  }

  // ---- 3. 퀴즈 ----
  // 문제 종류: 영→한, 한→영, 예문 빈칸, 듣고 고르기 (읽기 목소리가 없으면 듣기 대신 영→한)
  function startQuiz() {
    var kinds = ['EN_KO', 'KO_EN', 'BLANK', canSpeak() ? 'LISTEN' : 'EN_KO'];
    var pool = gradeWords(state.grade);
    state.quiz = shuffle(state.words).map(function (w, i) { return makeQuestion(kinds[i % kinds.length], w, pool); });
    state.qi = 0; state.missed = []; state.right = 0;
    question();
  }

  function distractors(w, pool, key) {
    // 같은 품사를 먼저, 답과 같은 글은 빼고
    var seen = {}; seen[w[key]] = true;
    var same = [], other = [];
    shuffle(pool).forEach(function (p) {
      if (seen[p[key]]) return;
      seen[p[key]] = true;
      (p.pos === w.pos ? same : other).push(p[key]);
    });
    return same.concat(other).slice(0, 3);
  }

  function makeQuestion(kind, w, pool) {
    var key = kind === 'EN_KO' ? 'meaning' : 'word';
    var choices = shuffle([w[key]].concat(distractors(w, pool, key)));
    return { kind: kind, w: w, answer: w[key], choices: choices };
  }

  function question() {
    state.screen = 'quiz';
    var q = state.quiz[state.qi];
    var w = q.w;
    var n = state.quiz.length;
    state.answered = false;
    var prompt;
    if (q.kind === 'EN_KO') prompt = [
      h('div', { class: 'q-kind', text: '알맞은 뜻을 고르세요' }),
      h('div', { class: 'word-line' }, h('div', { class: 'q-main', lang: 'en', text: w.word }), speakButton(w.word))];
    else if (q.kind === 'KO_EN') prompt = [
      h('div', { class: 'q-kind', text: '알맞은 영어 단어를 고르세요' }),
      h('div', { class: 'q-main', text: w.meaning })];
    else if (q.kind === 'BLANK') prompt = [
      h('div', { class: 'q-kind', text: '빈칸에 들어갈 단어를 고르세요' }),
      h('div', { class: 'q-sentence', lang: 'en', text: w.ex.slice(0, w.s) + '_____' + w.ex.slice(w.e) }),
      h('div', { class: 'q-hint', text: w.exKo })];
    else prompt = [
      h('div', { class: 'q-kind', text: '잘 듣고 들린 단어를 고르세요' }),
      h('div', { class: 'row', style: 'margin-top:4px' },
        h('button', { type: 'button', class: 'btn soft', onclick: function () { speak(w.word); } }, '🔊 다시 듣기'),
        h('button', { type: 'button', class: 'btn soft', onclick: function () { speak(w.word, true); } }, '🐢 천천히'))];

    var buttons = q.choices.map(function (c, i) {
      return h('button', { type: 'button', class: 'choice', lang: q.kind === 'EN_KO' ? 'ko' : 'en', 'data-focus': i === 0 || null, onclick: function () { choose(i); } },
        h('span', { class: 'num', text: String(i + 1) }), c);
    });
    var feedback = h('div', { class: 'feedback', role: 'status' });
    var nextBtn = h('button', { type: 'button', class: 'btn primary', hidden: true, onclick: next }, state.qi === n - 1 ? '결과 보기' : '다음 문제');

    function choose(i) {
      if (state.answered) return;
      state.answered = true;
      var ok = q.choices[i] === q.answer;
      buttons.forEach(function (b, j) {
        b.disabled = true;
        if (q.choices[j] === q.answer) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
      });
      if (ok) { state.right++; feedback.className = 'feedback good'; feedback.textContent = '정답이에요!'; }
      else {
        state.missed.push(w);
        feedback.className = 'feedback bad';
        feedback.textContent = '정답은 ' + q.answer + (q.kind === 'EN_KO' ? '' : ' (' + w.meaning + ')');
      }
      if (q.kind !== 'EN_KO' || !ok) speak(w.word);
      nextBtn.hidden = false;
      nextBtn.focus({ preventScroll: true });
    }
    function next() {
      if (state.qi === n - 1) result(); else { state.qi++; question(); }
    }
    keyHandler = function (ev) {
      var k = parseInt(ev.key, 10);
      if (!state.answered && k >= 1 && k <= q.choices.length) { ev.preventDefault(); choose(k - 1); }
      else if (state.answered && ev.key === 'Enter' && ev.target === document.body) { ev.preventDefault(); next(); }
    };
    show([h('div', { class: 'card' }, prompt, h('div', { class: 'choices' }, buttons), feedback), h('div', { class: 'row' }, nextBtn)],
      GRADE_NAMES[state.grade] + ' 퀴즈 ' + (state.qi + 1) + '/' + n, state.qi / n);
    if (q.kind === 'LISTEN') setTimeout(function () { speak(w.word); }, 200);
  }

  // ---- 4. 결과 ----
  function result() {
    state.screen = 'result';
    keyHandler = null;
    var n = state.quiz.length;
    var rounds = Math.ceil(DATA.perGrade / ROUND);
    var more = state.round + 1 < rounds;
    var msg = state.right === n ? '완벽해요! 단어 10개를 다 맞혔어요.'
      : state.right >= 7 ? '잘했어요! 틀린 단어만 한 번 더 보면 돼요.'
      : '괜찮아요. 앱에서는 틀린 단어가 잊을 때쯤 다시 나와서 금방 외워져요.';
    show([
      h('div', { class: 'hero' },
        h('img', { src: 'paf.webp', alt: '강아지 파프' }),
        h('div', { class: 'bubble' },
          h('p', { class: 'score', text: state.right + ' / ' + n }),
          h('p', { text: msg, style: 'margin:0' }))),
      state.missed.length > 0 && h('h2', { text: '틀린 단어' }),
      state.missed.length > 0 && h('ul', { class: 'missed' }, state.missed.map(function (w) {
        return h('li', null, h('b', { lang: 'en', text: w.word }), h('span', { class: 'muted', text: w.meaning }));
      })),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn soft', onclick: function () { startGrade(state.grade, state.round); } }, '다시 배우기'),
        more
          ? h('button', { type: 'button', class: 'btn primary', 'data-focus': true, onclick: function () { startGrade(state.grade, state.round + 1); } }, '다음 단어 10개')
          : h('button', { type: 'button', class: 'btn primary', 'data-focus': true, onclick: home }, '다른 학년')),
      appCard(more
        ? '맛보기 ' + GRADE_NAMES[state.grade] + ' 단어 ' + (state.round + 1) * ROUND + '/' + DATA.perGrade + '개를 했어요'
        : GRADE_NAMES[state.grade] + ' 맛보기 단어를 다 배웠어요! 나머지는 앱에서 이어 하세요')
    ], GRADE_NAMES[state.grade] + ' 결과', 1);
  }

  // games.js 가 쓰는 도구
  var kit = {
    h: h, shuffle: shuffle, speak: speak, canSpeak: canSpeak, speakButton: speakButton,
    gradeWords: gradeWords, gradeName: function (g) { return GRADE_NAMES[g]; },
    show: show, home: home, appCard: appCard,
    setKeys: function (fn) { keyHandler = fn; },
    onLeave: function (fn) { cleanup = fn; },
    gameOver: gameOver,
    again: startGame
  };

  document.getElementById('home').addEventListener('click', function () { if (synth) synth.cancel(); home(); });
  home();
})();
