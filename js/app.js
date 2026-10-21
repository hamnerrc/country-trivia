const DIFFICULTY_NAMES = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Expert' };
const CATEGORY_NAMES = {
    geo: 'Geography', hist: 'History', cult: 'Culture', food: 'Food & Drink',
    nature: 'Nature', econ: 'Economy', people: 'Famous People', sport: 'Sport',
    lang: 'Language', land: 'Landmarks', pol: 'Government & Symbols'
};

let questionsPool = [];
let difficulty = 0; // 0 = all
let curStreak = 0;
let bestStreak = Number(safeGet('terra_best')) || 0;

const ui = {
    loader: document.getElementById('loader'),
    container: document.getElementById('quiz-container'),
    country: document.getElementById('country-tag'),
    meta: document.getElementById('q-meta'),
    question: document.getElementById('question-text'),
    grid: document.getElementById('choices-grid'),
    next: document.getElementById('next-btn'),
    curS: document.getElementById('cur-streak'),
    bestS: document.getElementById('best-streak'),
    diffBtns: document.querySelectorAll('.diff-btn')
};

ui.bestS.innerText = bestStreak;

function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

async function init() {
    try {
        // Fetch JSON (needs a local server, e.g. `python3 -m http.server`, or GitHub Pages)
        const response = await fetch('data/questions.json');
        const data = await response.json();

        for (const id in data) {
            const country = data[id].name;
            data[id].questions.forEach(q => questionsPool.push({ country, ...q }));
        }

        ui.loader.classList.add('hidden');
        ui.container.classList.remove('hidden');
        loadQuestion();
    } catch (err) {
        ui.loader.innerText = "Error: Use a local server or upload to GitHub to view.";
        console.error("CORS Error usually: ", err);
    }
}

function loadQuestion() {
    ui.next.style.display = 'none';
    ui.grid.innerHTML = '';

    const pool = difficulty ? questionsPool.filter(q => q.difficulty === difficulty) : questionsPool;
    const q = pool[Math.floor(Math.random() * pool.length)];

    ui.country.innerText = q.country;
    ui.meta.innerText = `${CATEGORY_NAMES[q.category]} · ${DIFFICULTY_NAMES[q.difficulty]}`;
    ui.question.innerText = q.q;

    q.choices.forEach((choice, i) => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn';
        btn.innerText = choice;
        btn.onclick = () => checkAnswer(i, q.answer, btn);
        ui.grid.appendChild(btn);
    });
}

function checkAnswer(selected, correct, btn) {
    const allBtns = document.querySelectorAll('.choice-btn');
    allBtns.forEach(b => b.disabled = true);

    if (selected === correct) {
        btn.classList.add('correct');
        curStreak++;
        if (curStreak > bestStreak) {
            bestStreak = curStreak;
            safeSet('terra_best', bestStreak);
            ui.bestS.innerText = bestStreak;
        }
    } else {
        btn.classList.add('wrong');
        allBtns[correct].classList.add('correct');
        curStreak = 0;
    }

    ui.curS.innerText = curStreak;
    ui.next.style.display = 'block';
}

ui.diffBtns.forEach(btn => {
    btn.onclick = () => {
        difficulty = Number(btn.dataset.diff);
        ui.diffBtns.forEach(b => b.classList.toggle('active', b === btn));
        curStreak = 0;
        ui.curS.innerText = 0;
        loadQuestion();
    };
});

ui.next.onclick = loadQuestion;

init();
