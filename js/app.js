import { db } from './db.js';

// Tab router
const tabs = document.querySelectorAll('nav button');
const sections = document.querySelectorAll('main section');
tabs.forEach(btn => btn.addEventListener('click', () => {
  tabs.forEach(b => b.classList.remove('active'));
  sections.forEach(s => s.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(btn.dataset.tab).classList.add('active');
}));

// Install prompt
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const installBtn = document.getElementById('installBtn');
  installBtn.hidden = false;
  installBtn.onclick = async () => {
    installBtn.hidden = true;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
  };
});

// Notifications permission
document.getElementById('notifyBtn').addEventListener('click', async () => {
  if (!('Notification' in window)) return alert('Benachrichtigungen werden nicht unterstützt.');
  const res = await Notification.requestPermission();
  alert('Status: ' + res + (res === 'granted' ? '\nHinweis: Geplante Erinnerungen benötigen Web-Push mit Server.' : ''));
});

// Utility: maintain per-prefix index arrays (habit:index etc.)
const prefixes = ['habit','todo','workout','meal','item'];
const origSet = db.set;
db.set = async (key, val) => {
  const res = await origSet(key, val);
  const prefix = key.split(':')[0];
  const idxKey = prefix + ':index';
  if (prefixes.includes(prefix)) {
    let idx = await db.get(idxKey) || [];
    if (val === null) idx = idx.filter(k => k !== key);
    else if (!idx.includes(key)) idx.push(key);
    await origSet(idxKey, idx);
  }
  return res;
};
(async () => {
  for (const p of prefixes) {
    const idxKey = p+':index';
    if (!Array.isArray(await db.get(idxKey))) await db.set(idxKey, []);
  }
  renderHabits(); renderTodos(); renderWorkouts(); renderMealsToday(); renderShopping();
})();

// Focus
const focusSaved = document.getElementById('focusSaved');
document.getElementById('saveFocus').addEventListener('click', async () => {
  const entry = {
    date: new Date().toISOString().slice(0,10),
    sleep: parseFloat(document.getElementById('sleepHours').value || '0'),
    mood: parseInt(document.getElementById('mood').value || '0', 10),
    top3: document.getElementById('top3').value.trim()
  };
  await db.set('focus:' + entry.date, entry);
  focusSaved.textContent = 'Gespeichert für ' + entry.date;
  setTimeout(() => focusSaved.textContent = '', 2500);
});

// Habits
const habitsList = document.getElementById('habitsList');
const habitName = document.getElementById('habitName');
document.getElementById('addHabit').addEventListener('click', async () => {
  const name = habitName.value.trim();
  if (!name) return;
  const id = 'habit:' + Date.now();
  await db.set(id, { id, name, doneDates: {} });
  habitName.value = '';
  renderHabits();
});

async function renderHabits() {
  habitsList.innerHTML = '';
  const index = await db.get('habit:index') || [];
  for (const key of index) {
    const h = await db.get(key);
    if (!h) continue;
    const li = document.createElement('li');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'checkbox';
    const today = new Date().toISOString().slice(0,10);
    checkbox.checked = !!h.doneDates[today];
    checkbox.addEventListener('change', async () => {
      h.doneDates[today] = checkbox.checked;
      await db.set(key, h);
    });
    const span = document.createElement('span');
    span.textContent = h.name;
    const del = document.createElement('button');
    del.className = 'btn right';
    del.textContent = 'Löschen';
    del.addEventListener('click', async () => {
      await db.set(key, null);
      renderHabits();
    });
    li.appendChild(checkbox);
    li.appendChild(span);
    li.appendChild(del);
    habitsList.appendChild(li);
  }
}

// Workouts
document.getElementById('logWorkout').addEventListener('click', async () => {
  const obj = {
    id: 'workout:' + Date.now(),
    at: new Date().toISOString(),
    title: document.getElementById('workoutTitle').value.trim(),
    minutes: parseInt(document.getElementById('workoutDuration').value || '0', 10),
    notes: document.getElementById('workoutNotes').value.trim(),
  };
  await db.set(obj.id, obj);
  document.getElementById('workoutTitle').value = '';
  document.getElementById('workoutDuration').value = '';
  document.getElementById('workoutNotes').value = '';
  renderWorkouts();
});

async function renderWorkouts() {
  const ul = document.getElementById('workoutHistory');
  ul.innerHTML = '';
  const idx = (await db.get('workout:index')) || [];
  const all = [];
  for (const k of idx) {
    const v = await db.get(k);
    if (v) all.push(v);
  }
  all.sort((a,b)=>b.at.localeCompare(a.at));
  for (const w of all.slice(0,50)) {
    const li = document.createElement('li');
    li.innerHTML = `<div><strong>${w.title || 'Workout'}</strong><br><small class="muted">${new Date(w.at).toLocaleString()}</small></div><span class="pill right">${w.minutes||0} min</span>`;
    ul.appendChild(li);
  }
}

// Nutrition
document.getElementById('logMeal').addEventListener('click', async () => {
  const d = new Date().toISOString().slice(0,10);
  const obj = {
    id: 'meal:' + Date.now(),
    date: d,
    title: document.getElementById('mealTitle').value.trim(),
    kcal: parseInt(document.getElementById('mealCalories').value || '0', 10),
    notes: document.getElementById('mealNotes').value.trim(),
  };
  await db.set(obj.id, obj);
  document.getElementById('mealTitle').value = '';
  document.getElementById('mealCalories').value = '';
  document.getElementById('mealNotes').value = '';
  renderMealsToday();
});

async function renderMealsToday() {
  const ul = document.getElementById('mealsToday');
  ul.innerHTML = '';
  const today = new Date().toISOString().slice(0,10);
  const idx = (await db.get('meal:index')) || [];
  let total = 0;
  for (const k of idx) {
    const m = await db.get(k);
    if (!m || m.date !== today) continue;
    total += m.kcal||0;
    const li = document.createElement('li');
    li.innerHTML = `<div><strong>${m.title||'Mahlzeit'}</strong><br><small class="muted">${m.kcal||0} kcal</small></div>`;
    ul.appendChild(li);
  }
  const li = document.createElement('li');
  li.innerHTML = `<div><strong>Summe heute</strong><br><small class="muted">${total} kcal</small></div>`;
  ul.appendChild(li);
}

// Todos (+ ICS export)
document.getElementById('addTodo').addEventListener('click', async () => {
  const title = document.getElementById('todoTitle').value.trim();
  const when = document.getElementById('todoWhen').value;
  if (!title) return;
  const obj = {
    id: 'todo:' + Date.now(),
    title, when: when || null, done: false
  };
  await db.set(obj.id, obj);
  document.getElementById('todoTitle').value = '';
  document.getElementById('todoWhen').value = '';
  renderTodos();
});

async function renderTodos() {
  const ul = document.getElementById('todoList');
  ul.innerHTML = '';
  const idx = (await db.get('todo:index')) || [];
  const all = [];
  for (const k of idx) {
    const v = await db.get(k);
    if (v) all.push(v);
  }
  all.sort((a,b)=> (a.done===b.done?0:a.done?1:-1) || ((a.when||'').localeCompare(b.when||'')));
  for (const t of all) {
    const li = document.createElement('li');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.className = 'checkbox'; cb.checked = t.done;
    cb.addEventListener('change', async ()=> { t.done = cb.checked; await db.set(t.id,t); renderTodos(); });
    const span = document.createElement('span');
    span.textContent = t.title + (t.when? ' – ' + new Date(t.when).toLocaleString() : '');
    const del = document.createElement('button'); del.className='btn right'; del.textContent='Löschen';
    del.addEventListener('click', async ()=> { await db.set(t.id, null); renderTodos(); });
    li.appendChild(cb); li.appendChild(span); li.appendChild(del);
    ul.appendChild(li);
  }
}

document.getElementById('exportICS').addEventListener('click', async () => {
  const idx = (await db.get('todo:index')) || [];
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Limitless Lite//DE'];
  const now = new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  for (const k of idx) {
    const t = await db.get(k);
    if (!t || !t.when) continue;
    const dt = new Date(t.when);
    const start = dt.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    const end = new Date(dt.getTime()+30*60000).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    lines.push('BEGIN:VEVENT');
    lines.push('UID:'+t.id+'@limitless-lite');
    lines.push('DTSTAMP:'+now);
    lines.push('DTSTART:'+start);
    lines.push('DTEND:'+end);
    lines.push('SUMMARY:'+t.title.replace(/\n/g,' '));
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], {type:'text/calendar'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download='limitless-lite-todos.ics';
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
});

// Shopping list
document.getElementById('addItem').addEventListener('click', async () => {
  const name = document.getElementById('itemName').value.trim();
  const qty = document.getElementById('itemQty').value.trim();
  if (!name) return;
  const obj = { id: 'item:' + Date.now(), name, qty, bought:false };
  await db.set(obj.id, obj);
  document.getElementById('itemName').value = '';
  document.getElementById('itemQty').value = '';
  renderShopping();
});

async function renderShopping() {
  const ul = document.getElementById('shoppingList'); ul.innerHTML='';
  const idx = (await db.get('item:index')) || [];
  for (const k of idx) {
    const it = await db.get(k); if (!it) continue;
    const li = document.createElement('li');
    const cb = document.createElement('input'); cb.type='checkbox'; cb.className='checkbox'; cb.checked = it.bought;
    cb.addEventListener('change', async ()=> { it.bought = cb.checked; await db.set(it.id, it); });
    const span = document.createElement('span'); span.textContent = it.name + (it.qty? ' × '+it.qty:'');
    const del = document.createElement('button'); del.className='btn right'; del.textContent='Löschen';
    del.addEventListener('click', async ()=> { await db.set(it.id,null); renderShopping(); });
    li.appendChild(cb); li.appendChild(span); li.appendChild(del);
    ul.appendChild(li);
  }
}

document.getElementById('clearBought').addEventListener('click', async () => {
  const idx = (await db.get('item:index')) || [];
  for (const k of idx) {
    const it = await db.get(k);
    if (it && it.bought) await db.set(k, null);
  }
  renderShopping();
});

// Share shopping list (plain text)
document.getElementById('shareList').addEventListener('click', async () => {
  const idx = (await db.get('item:index')) || [];
  const lines = [];
  for (const k of idx) {
    const it = await db.get(k);
    if (!it || it.bought) continue;
    lines.push('- ' + it.name + (it.qty? ' × ' + it.qty: ''));
  }
  const text = 'Einkaufsliste:\n' + lines.join('\n');
  if (navigator.share) {
    try { await navigator.share({ text }); } catch (e) {}
  } else {
    await navigator.clipboard.writeText(text);
    alert('In Zwischenablage kopiert');
  }
});

// Backup/Restore (quick-and-simple dump of all indexed records + today's focus)
document.getElementById('backupBtn').addEventListener('click', async () => {
  const keys = ['habit:index','todo:index','workout:index','meal:index','item:index'];
  const dump = {};
  for (const key of keys) {
    dump[key] = await db.get(key) || [];
    for (const k of dump[key]) {
      dump[k] = await db.get(k);
    }
  }
  const today = new Date().toISOString().slice(0,10);
  dump['focus:'+today] = await db.get('focus:'+today) || null;
  const blob = new Blob([JSON.stringify(dump)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download='limitless-lite-backup.json'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
});

document.getElementById('restoreBtn').addEventListener('click', async () => {
  const inp = document.createElement('input'); inp.type='file'; inp.accept='application/json';
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    const txt = await file.text();
    const dump = JSON.parse(txt);
    for (const [k,v] of Object.entries(dump)) {
      await db.set(k, v);
    }
    renderHabits(); renderTodos(); renderWorkouts(); renderMealsToday(); renderShopping();
  };
  inp.click();
});
