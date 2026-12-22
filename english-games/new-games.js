(() => {
  'use strict';

  function startClock(duration, onTick, onEnd) {
    const start = performance.now();
    const deadline = start + duration;
    const update = () => {
      const remaining = Math.max(0, deadline - performance.now());
      onTick(remaining, Math.min(duration, performance.now() - start));
      if (remaining === 0) {
        window.clearInterval(timer);
        onEnd();
      }
    };
    const timer = window.setInterval(update, 100);
    update();
    return () => window.clearInterval(timer);
  }

  const normalize = (value) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const seconds = (value) => Math.ceil(value / 1000);

  function startFiveLetters(api) {
    const { data, panel, content, finishGame, markAnswer, celebrate, shuffle, reducedMotion } = api;
    const target = shuffle(data.fiveLetterWords)[0].toUpperCase();
    const guesses = [];
    let done = false;
    function evaluateGuess(guess) {
      const result = Array(5).fill('absent');
      const remaining = target.split('');
      for (let i = 0; i < 5; i++) {
        if (guess[i] === remaining[i]) { result[i] = 'exact'; remaining[i] = null; }
      }
      for (let i = 0; i < 5; i++) {
        if (result[i] === 'exact') continue;
        const found = remaining.indexOf(guess[i]);
        if (found !== -1) { result[i] = 'present'; remaining[found] = null; }
      }
      return result;
    }
    function render() {
      const rows = Array.from({ length: 6 }, (_, index) => {
        const row = guesses[index];
        const descriptions = { exact: 'posição correta', present: 'outra posição', absent: 'não encontrada' };
        return `<div class="wordle-row">${Array.from({ length: 5 }, (_, i) =>
          `<span class="tile ${row ? row.result[i] : ''}"${row ? ` aria-label="${row.word[i]}: ${descriptions[row.result[i]]}"` : ''}>${row ? row.word[i] : ''}</span>`).join('')}</div>`;
      }).join('');
      panel('5 Letters', 'Descubra a palavra de cinco letras em até seis tentativas.', 0, guesses.length, 6, `
        <div class="wordle-board" aria-label="Tentativas">${rows}</div>
        <div class="legend"><span class="l-exact">Letra no lugar</span><span class="l-present">Letra fora do lugar</span><span class="l-absent">Não está na palavra</span></div>
        <p class="prompt-hint" style="text-align:center">Use cinco letras de A a Z. Não há validação por dicionário.</p>
        <form class="wordle-form" id="guess-form"><label class="sr-only" for="guess">Sua palavra de cinco letras</label>
        <input id="guess" type="text" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Sua palavra de cinco letras" placeholder="SUA PALAVRA">
        <button class="action" type="submit">Enviar →</button></form>`);
      if (guesses.length && window.gsap && !reducedMotion) {
        const lastRow = content.querySelectorAll('.wordle-row')[guesses.length - 1];
        window.gsap.fromTo(lastRow.querySelectorAll('.tile'), { scaleY: 0.6 }, { scaleY: 1, duration: 0.2, stagger: 0.03 });
      }
      content.querySelector('.progress-label span:first-child').textContent = 'TENTATIVAS USADAS';
      content.querySelector('#guess-form').addEventListener('submit', (event) => {
        event.preventDefault();
        if (done) return;
        const guess = content.querySelector('#guess').value.trim().toUpperCase();
        if (!/^[A-Z]{5}$/.test(guess)) {
          api.setStatus('Digite exatamente cinco letras de A a Z.', true);
          return;
        }
        guesses.push({ word: guess, result: evaluateGuess(guess) });
        const won = guess === target;
        if (won || guesses.length === 6) {
          done = true;
          markAnswer(won);
          if (won) celebrate();
          const entry = data.vocabulary.find((item) => item.english.toUpperCase() === target);
          finishGame('five-letters', won ? 50 : 0, won ? 'Você acertou!' : 'Fim das tentativas', `A palavra era ${target.toLowerCase()}${entry ? `: ${entry.portuguese}` : ''}.`);
        } else {
          render();
          api.setStatus('Verde: lugar certo. Amarelo: letra em outro lugar.');
          content.querySelector('#guess').focus();
        }
      });
    }
    render();
    return () => { done = true; };
  }

  function startTyping(api) {
    const { data, panel, content, finishGame, markAnswer, celebrate, escapeHtml, shuffle } = api;
    const phrases = shuffle(data.typingPhrases).slice(0, 5);
    let index = 0;
    let score = 0;
    let correctCharacters = 0;
    let partialCharacters = 0;
    let elapsed = 0;
    let startedAt = 0;
    let deadline = 0;
    let remaining = 60000;
    let running = false;
    let stopped = false;
    let stopClock = () => {};
    const wpm = () => {
      const duration = running ? Math.min(60000, performance.now() - startedAt) : elapsed;
      return duration > 0 ? Math.round(((correctCharacters + partialCharacters) / 5) / (duration / 60000)) : 0;
    };

    function finish(timedOut) {
      if (stopped) return;
      stopped = true;
      stopClock();
      if (timedOut && index < phrases.length) markAnswer(false);
      if (index === phrases.length) celebrate();
      finishGame('speed-typing', score, timedOut ? 'Tempo encerrado!' : 'Excelente digitação!',
        `Você completou ${index} de ${phrases.length} frases · ${wpm()} palavras por minuto (WPM).`);
    }

    function render() {
      panel('Speed Typing Quotes', 'Digite frases em inglês em até 60 segundos.', score, index, phrases.length, `
        <div class="game-metrics"><span>⏱ <strong id="typing-time">${seconds(remaining)}</strong>s</span>
        <span>⚡ <strong id="typing-wpm">${wpm()}</strong> WPM</span></div>
        <div class="prompt-box"><div class="prompt-label">DIGITE A FRASE EXATAMENTE COMO ESTÁ</div>
        <p class="typing-quote">${escapeHtml(phrases[index])}</p></div>
        <label class="sr-only" for="typing-input">Digite a frase em inglês</label>
        <textarea id="typing-input" class="typing-input" rows="3" placeholder="Sua frase aparece aqui..." ${running ? '' : 'disabled'}></textarea>
        <div class="action-row"><button type="button" class="action" id="typing-start" ${running ? 'hidden' : ''}>Começar desafio →</button></div>`);
      const input = content.querySelector('#typing-input');
      input.addEventListener('input', (event) => {
        if (!running || stopped || event.isComposing) return;
        if (performance.now() >= deadline) { finish(true); return; }
        partialCharacters = 0;
        while (partialCharacters < input.value.length &&
          input.value[partialCharacters] === phrases[index][partialCharacters]) partialCharacters++;
        input.classList.toggle('typing-error', !phrases[index].startsWith(input.value));
        if (input.value !== phrases[index]) return;
        correctCharacters += phrases[index].length;
        partialCharacters = 0;
        score += 10;
        index++;
        markAnswer(true);
        if (index === phrases.length) finish(false);
        else {
          render();
          content.querySelector('#typing-input').focus();
          api.setStatus('Frase concluída! +10 pontos ✨');
        }
      });
      content.querySelector('#typing-start').addEventListener('click', () => {
        if (running) return;
        running = true;
        startedAt = performance.now();
        deadline = startedAt + 60000;
        render();
        content.querySelector('#typing-input').focus();
        stopClock = startClock(60000, (left, spent) => {
          remaining = left;
          elapsed = spent;
          const time = content.querySelector('#typing-time');
          const speed = content.querySelector('#typing-wpm');
          if (time) time.textContent = String(seconds(left));
          if (speed) speed.textContent = String(wpm());
        }, () => finish(true));
      });
    }
    render();
    return () => { stopped = true; stopClock(); };
  }

  function startFalling(api) {
    const { data, panel, content, finishGame, markAnswer, celebrate, escapeHtml, shuffle, reducedMotion } = api;
    const words = shuffle(data.vocabulary).slice(0, 8);
    let index = 0;
    let score = 0;
    let misses = 0;
    let running = false;
    let stopped = false;
    let deadline = 0;
    let stopClock = () => {};

    function finish() {
      if (stopped) return;
      stopped = true;
      stopClock();
      if (score > 0) celebrate();
      finishGame('falling-words', score, 'Rodada encerrada!',
        `Você acertou ${score / 10} de ${words.length} palavras e perdeu ${misses} de 3 vidas.`);
    }

    function next(correct) {
      if (stopped) return;
      stopClock();
      const previous = words[index];
      if (correct) score += 10;
      else misses++;
      markAnswer(correct);
      index++;
      if (index === words.length || misses === 3) { finish(); return; }
      render();
      api.setStatus(correct ? 'Boa! +10 pontos ✨' : `Tempo esgotado: ${previous.english} significa ${previous.portuguese}.`, !correct);
      content.querySelector('#falling-input').focus();
      clockWord();
    }

    function clockWord() {
      deadline = performance.now() + 8000;
      stopClock = startClock(8000, (remaining) => {
        const timer = content.querySelector('#falling-time');
        const word = content.querySelector('#falling-word');
        if (timer) timer.textContent = String(seconds(remaining));
        if (word && !reducedMotion) word.style.top = `${5 + (1 - remaining / 8000) * 70}%`;
      }, () => next(false));
    }

    function render() {
      panel('Falling Words', 'Digite a palavra em inglês ou sua tradução antes que ela caia.', score, index, words.length, `
        <div class="game-metrics"><span>♥ <strong>${3 - misses}</strong> vidas</span>
        <span>⏱ <strong id="falling-time">8</strong>s por palavra</span></div>
        <div class="falling-stage" aria-label="Palavra para digitar">
          <div class="falling-word" id="falling-word">${escapeHtml(words[index].english)}</div>
          <div class="falling-ground"></div>
        </div>
        <form class="wordle-form" id="falling-form">
          <label class="sr-only" for="falling-input">Palavra em inglês ou tradução em português</label>
          <input id="falling-input" autocomplete="off" placeholder="Digite aqui..." ${running ? '' : 'disabled'}>
          <button type="submit" class="action" ${running ? '' : 'disabled'}>Enviar →</button>
        </form>
        <div class="action-row"><button type="button" class="action" id="falling-start" ${running ? 'hidden' : ''}>Começar desafio →</button></div>`);
      content.querySelector('#falling-form').addEventListener('submit', (event) => {
        event.preventDefault();
        if (!running || stopped) return;
        if (performance.now() >= deadline) { next(false); return; }
        const input = normalize(content.querySelector('#falling-input').value);
        if (input === normalize(words[index].english) || input === normalize(words[index].portuguese)) next(true);
        else api.setStatus('Ainda não! Digite a palavra ou sua tradução.', true);
      });
      content.querySelector('#falling-start').addEventListener('click', () => {
        if (running) return;
        running = true;
        render();
        content.querySelector('#falling-input').focus();
        clockWord();
      });
    }
    render();
    return () => { stopped = true; stopClock(); };
  }

  function startPairs(api) {
    const { data, panel, content, finishGame, markAnswer, celebrate, escapeHtml, shuffle } = api;
    const groups = [
      { title: 'SINÔNIMOS', pairs: shuffle(data.wordPairs.filter((pair) => pair.type === 'synonym')).slice(0, 4) },
      { title: 'ANTÔNIMOS', pairs: shuffle(data.wordPairs.filter((pair) => pair.type === 'antonym')).slice(0, 4) }
    ];
    const rightOrder = groups.map((group) => shuffle(group.pairs.map((_, index) => index)));
    let groupIndex = 0;
    let selected = null;
    let matched = new Set();
    let score = 0;
    let completed = 0;
    let remaining = 60000;
    let running = false;
    let stopped = false;
    let deadline = 0;
    let stopClock = () => {};

    function finish(timedOut) {
      if (stopped) return;
      stopped = true;
      stopClock();
      if (timedOut) markAnswer(false);
      else celebrate();
      finishGame('word-pairs', score, timedOut ? 'Tempo encerrado!' : 'Pares completos!',
        `Você conectou ${completed} de 8 pares de sinônimos e antônimos.`);
    }

    function render() {
      const group = groups[groupIndex];
      const button = (index, side) => {
        const word = group.pairs[index][side];
        const isSelected = side === 'left' && selected === index;
        return `<button type="button" class="pair-button${isSelected ? ' pair-selected' : ''}${matched.has(index) ? ' pair-matched' : ''}"
          data-side="${side}" data-index="${index}" aria-pressed="${isSelected}" ${matched.has(index) || !running ? 'disabled' : ''}>${escapeHtml(word)}</button>`;
      };
      panel('Synonyms & Antonyms', 'Conecte palavras com sentidos iguais ou opostos em 60 segundos.', score, completed, 8, `
        <div class="game-metrics"><span>✦ ${group.title}</span><span>⏱ <strong id="pairs-time">${seconds(remaining)}</strong>s</span></div>
        <p class="prompt-hint">Escolha uma palavra da esquerda e seu par da direita.</p>
        <div class="pair-grid">
          <div class="pair-column" aria-label="Palavras">${group.pairs.map((_, i) => button(i, 'left')).join('')}</div>
          <div class="pair-column" aria-label="Pares">${rightOrder[groupIndex].map((i) => button(i, 'right')).join('')}</div>
        </div>
        <div class="action-row"><button type="button" class="action" id="pairs-start" ${running ? 'hidden' : ''}>Começar desafio →</button></div>`);
      content.querySelector('#pairs-start').addEventListener('click', () => {
        if (running) return;
        running = true;
        deadline = performance.now() + 60000;
        render();
        stopClock = startClock(60000, (left) => {
          remaining = left;
          const time = content.querySelector('#pairs-time');
          if (time) time.textContent = String(seconds(left));
        }, () => finish(true));
      });
      content.querySelectorAll('[data-side]').forEach((item) => item.addEventListener('click', () => {
        if (!running || stopped) return;
        if (performance.now() >= deadline) { finish(true); return; }
        const index = Number(item.dataset.index);
        if (item.dataset.side === 'left') {
          selected = index;
          render();
          const firstRight = content.querySelector('[data-side="right"]:not(:disabled)');
          if (firstRight) firstRight.focus();
          return;
        }
        if (selected === null) { api.setStatus('Escolha primeiro uma palavra da esquerda.', true); return; }
        const correct = selected === index;
        markAnswer(correct);
        if (correct) { matched.add(index); completed++; score += 10; }
        selected = null;
        if (completed === 8) { finish(false); return; }
        if (matched.size === group.pairs.length) { groupIndex++; matched = new Set(); }
        render();
        api.setStatus(correct ? 'Par correto! +10 pontos ✨' : 'Essas palavras não formam um par. Tente novamente.', !correct);
      }));
    }
    render();
    return () => { stopped = true; stopClock(); };
  }

  window.EnglishArcadeExtraGames = {
    start(id, api) {
      const data = api.data;
      if (!data || !Array.isArray(data.vocabulary) || data.vocabulary.length < (id === 'falling-words' ? 8 : 1) ||
          data.vocabulary.some((item) => !item || typeof item.english !== 'string' || typeof item.portuguese !== 'string') ||
          !Array.isArray(data.fiveLetterWords) || data.fiveLetterWords.length === 0 ||
          data.fiveLetterWords.some((word) => typeof word !== 'string' || !/^[a-z]{5}$/i.test(word)) ||
          !Array.isArray(data.typingPhrases) || data.typingPhrases.length < 5 ||
          data.typingPhrases.some((phrase) => typeof phrase !== 'string' || !phrase.trim()) ||
          !Array.isArray(data.wordPairs) ||
          data.wordPairs.some((pair) => !pair || !['synonym', 'antonym'].includes(pair.type) ||
            typeof pair.left !== 'string' || !pair.left.trim() ||
            typeof pair.right !== 'string' || !pair.right.trim()) ||
          ['synonym', 'antonym'].some((type) => {
            const pairs = data.wordPairs.filter((pair) => pair.type === type);
            return pairs.length < 4 || new Set(pairs.map((pair) => normalize(pair.left))).size !== pairs.length ||
              new Set(pairs.map((pair) => normalize(pair.right))).size !== pairs.length;
          })) {
        api.panel('Dados indisponíveis', 'Confira o arquivo vocabulary-data.js.', 0, 0, 1, '');
        api.setStatus('Os dados dos novos jogos estão ausentes ou inválidos.', true);
        console.error('English Arcade: dados dos novos jogos inválidos.');
        return () => {};
      }
      if (id === 'five-letters') return startFiveLetters(api);
      if (id === 'speed-typing') return startTyping(api);
      if (id === 'falling-words') return startFalling(api);
      if (id === 'word-pairs') return startPairs(api);
      throw new Error(`Jogo desconhecido: ${id}`);
    }
  };
})();
