<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Flashcards</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 600px; margin: 40px auto; padding: 0 16px; background: #f6f7f9; color: #1a1a1a; }
    .deck-bar { display: flex; justify-content: center; align-items: center; gap: 10px; margin-bottom: 14px; }
    select { padding: 8px 12px; border-radius: 8px; border: 1px solid #d1d5db; font-size: 0.95rem; background: #fff; cursor: pointer; }
    .card { background: #fff; border-radius: 12px; padding: 36px 24px; min-height: 180px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 1.5rem; box-shadow: 0 4px 14px rgba(0,0,0,0.08); cursor: pointer; user-select: none; margin-bottom: 16px; white-space: pre-wrap; }
    .controls { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-bottom: 16px; }
    button { padding: 10px 18px; border: none; border-radius: 8px; background: #e5e7eb; color: #111827; font-size: 0.95rem; cursor: pointer; }
    .meta { text-align: center; color: #555; font-size: 0.9rem; margin-bottom: 12px; }
    .status { text-align: center; font-size: 0.8rem; color: #6b7280; margin-top: 12px; min-height: 1.2em; }
    .status.error { color: #dc2626; }
  </style>
</head>
<body>
  <h1 style="text-align:center;">Flashcards</h1>

  <div class="deck-bar">
    <label for="deckSelect"><strong>Deck:</strong></label>
    <select id="deckSelect" onchange="changeDeck()">
      <option value="ALL">All Cards</option>
    </select>
  </div>

  <div class="meta" id="meta">Loading...</div>
  <div class="card" id="card" onclick="flipCard()">Loading flashcards...</div>

  <div class="controls">
    <button onclick="prevCard()">Previous</button>
    <button onclick="flipCard()">Flip</button>
    <button onclick="nextCard()">Next</button>
    <button onclick="shuffleCards()">Shuffle</button>
  </div>

  <div class="status" id="status"></div>

  <script>
    const SHEET_URL = 'https://google.com';

    let allCards = JSON.parse(localStorage.getItem('cachedFlashcards') || '[]');
    let activeCards = [];
    let selectedDeck = localStorage.getItem('selectedDeck') || 'ALL';
    let index = 0;
    let showBack = false;

    function setStatus(msg, isError = false) {
      const el = document.getElementById('status');
      el.textContent = msg;
      el.className = isError ? 'status error' : 'status';
    }

    function updateDeckDropdown() {
      const select = document.getElementById('deckSelect');
      const decks = [...new Set(allCards.map(c => c.deck || 'General'))];

      select.innerHTML = `<option value="ALL">All Cards (${allCards.length})</option>`;
      decks.forEach(deck => {
        const count = allCards.filter(c => (c.deck || 'General') === deck).length;
        const opt = document.createElement('option');
        opt.value = deck;
        opt.textContent = `${deck} (${count})`;
        select.appendChild(opt);
      });

      if (selectedDeck === 'ALL' || decks.includes(selectedDeck)) {
        select.value = selectedDeck;
      } else {
        selectedDeck = 'ALL';
        select.value = 'ALL';
      }
      filterDeck(false);
    }

    function filterDeck(resetIndex = true) {
      if (selectedDeck === 'ALL') {
        activeCards = [...allCards];
      } else {
        activeCards = allCards.filter(c => (c.deck || 'General') === selectedDeck);
      }
      if (resetIndex) {
        index = 0;
        showBack = false;
      }
      render();
    }

    function changeDeck() {
      selectedDeck = document.getElementById('deckSelect').value;
      localStorage.setItem('selectedDeck', selectedDeck);
      filterDeck(true);
    }

    function render() {
      const cardEl = document.getElementById('card');
      const metaEl = document.getElementById('meta');
      if (!activeCards.length) {
        metaEl.textContent = '0 cards loaded';
        cardEl.textContent = 'No cards in this deck';
        return;
      }
      if (index >= activeCards.length) index = 0;
      if (index < 0) index = activeCards.length - 1;
      const current = activeCards[index];
      cardEl.textContent = showBack ? current.back : current.front;
      metaEl.textContent = `Card ${index + 1} of ${activeCards.length} • ${current.deck || 'General'} (${showBack ? 'Back' : 'Front'})`;
    }

    function parseCSV(text) {
      const rows = [];
      let row = [];
      let cell = '';
      let inQuotes = false;

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];

        if (inQuotes) {
          if (ch === '"' && next === '"') {
            cell += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            cell += ch;
          }
        } else {
          if (ch === '"') {
            inQuotes = true;
          } else if (ch === ',') {
            row.push(cell.trim());
            cell = '';
          } else if (ch === '\r' && next === '\n') {
            row.push(cell.trim());
            rows.push(row);
            row = [];
            cell = '';
            i++;
          } else if (ch === '\n' || ch === '\r') {
            row.push(cell.trim());
            rows.push(row);
            row = [];
            cell = '';
          } else {
            cell += ch;
          }
        }
      }
      if (cell.length > 0 || row.length > 0) {
        row.push(cell.trim());
        rows.push(row);
      }

      const parsed = [];
      rows.forEach((cols, i) => {
        const front = (cols[0] || '').trim();
        const back = (cols[1] || '').trim();
        const deck = (cols[2] || '').trim() || 'General';

        if (front && back) {
          if (i === 0 && front.toLowerCase() === 'front' && back.toLowerCase() === 'back') return;
          parsed.push({ front, back, deck });
        }
      });
      return parsed;
    }

    async function syncFromSheet() {
      setStatus('Syncing...');
      const targetUrl = SHEET_URL + (SHEET_URL.includes('?') ? '&' : '?') + 't=' + Date.now();

      try {
        let res = await fetch(targetUrl).catch(() => null);
        if (!res || !res.ok) {
          res = await fetch('https://allorigins.win' + encodeURIComponent(targetUrl));
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);

        const csvText = await res.text();
        if (csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
          setStatus('Sync error: received webpage instead of CSV.', true);
          return;
        }

        const freshCards = parseCSV(csvText);
        if (!freshCards.length) {
          setStatus('No valid cards found in sheet.', true);
          return;
        }

        allCards = freshCards;
        localStorage.setItem('cachedFlashcards', JSON.stringify(allCards));
        updateDeckDropdown();
        setStatus(`Synced ${allCards.length} cards • ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
      } catch (err) {
        setStatus('Offline mode: ' + err.message);
        updateDeckDropdown();
      }
    }

    function shuffleCards() {
      if (activeCards.length < 2) return;
      for (let i = activeCards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [activeCards[i], activeCards[j]] = [activeCards[j], activeCards[i]];
      }
      index = 0;
      showBack = false;
      render();
    }

    function flipCard() { if (activeCards.length) { showBack = !showBack; render(); } }
    function nextCard() { if (activeCards.length) { index++; showBack = false; render(); } }
    function prevCard() { if (activeCards.length) { index--; showBack = false; render(); } }

    updateDeckDropdown();
    syncFromSheet();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js');
    }
  </script>
</body>
</html>
