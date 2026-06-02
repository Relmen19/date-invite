(function () {
    'use strict';

    const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
    const initData = tg && tg.initData ? tg.initData : '';
    const PREVIEW = !initData; // открыто вне Telegram → демо-режим, отправка выключена

    if (tg) { try { tg.ready(); tg.expand(); } catch (e) {} }

    const app = document.getElementById('app');

    // ---------- картинки Пушина (с placeholder'ом) ----------
    // Манифест шагов: какой файл рисуется котиком на каждом вопросе.
    const STEP_CAT = {
        wants_date: ['pushin-ask.png', 170],
        date: ['pushin-date.png', 120],
        walk_place: ['pushin-walk.png', 120],
        eat_place: ['pushin-eat.png', 120],
        time_of_day: ['pushin-time.png', 120],
        vibe: ['pushin-vibe.png', 120],
        evening_end: ['pushin-moon.png', 120]
    };

    const CAT_SVG = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
        '<ellipse cx="50" cy="62" rx="34" ry="26" fill="#b9b9c4"/>' +
        '<path d="M22 44 L30 24 L42 40 Z" fill="#b9b9c4"/>' +
        '<path d="M78 44 L70 24 L58 40 Z" fill="#b9b9c4"/>' +
        '<circle cx="40" cy="58" r="3.2" fill="#3a3a44"/>' +
        '<circle cx="60" cy="58" r="3.2" fill="#3a3a44"/>' +
        '<path d="M46 66 q4 4 8 0" stroke="#3a3a44" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<path d="M14 60 h12 M14 65 h12 M74 60 h12 M74 65 h12" stroke="#cfcfd8" stroke-width="2" stroke-linecap="round"/>' +
        '</svg>';

    function pushin(name, w, h, caption) {
        h = h || w;
        const wrap = document.createElement('div');
        wrap.className = 'pushin';
        wrap.style.width = w + 'px';
        wrap.style.height = h + 'px';
        const img = document.createElement('img');
        img.src = 'img/' + name;
        img.alt = caption || name;
        img.addEventListener('error', function () {
            wrap.classList.add('placeholder');
            wrap.innerHTML = CAT_SVG +
                '<span class="ph-name">' + name + '</span>' +
                '<span class="ph-size">' + w + '×' + h + '</span>' +
                (caption ? '<span class="ph-cap">' + caption + '</span>' : '');
        });
        wrap.appendChild(img);
        return wrap;
    }

    // ---------- декор по углам ----------
    (function decor() {
        const layer = document.getElementById('decor');
        const spots = [
            ['pushin-corner-1.png', 70, '6%', '4%'],
            ['pushin-corner-2.png', 64, '82%', '8%'],
            ['pushin-corner-3.png', 60, '8%', '78%'],
            ['pushin-corner-4.png', 66, '80%', '82%']
        ];
        spots.forEach(function (s, i) {
            const el = pushin(s[0], s[1], s[1], 'декор');
            el.style.left = s[2];
            el.style.top = s[3];
            el.style.animationDelay = (i * 0.8) + 's';
            layer.appendChild(el);
        });
    })();

    // ---------- API ----------
    function api(path, opts) {
        opts = opts || {};
        opts.headers = Object.assign({
            'Content-Type': 'application/json',
            'X-Telegram-Init-Data': initData
        }, opts.headers || {});
        return fetch(path, opts);
    }

    // ---------- состояние ----------
    const state = { config: null, answers: {}, order: [], idx: 0 };

    // ---------- смена экранов ----------
    function mount(node) {
        const old = app.firstElementChild;
        if (old) {
            old.classList.add('leaving');
            setTimeout(function () { app.innerHTML = ''; app.appendChild(node); }, 320);
        } else {
            app.innerHTML = '';
            app.appendChild(node);
        }
    }

    function stepShell(q) {
        const step = document.createElement('div');
        step.className = 'step entering';

        // прогресс
        const prog = document.createElement('div');
        prog.className = 'progress';
        state.order.forEach(function (key, i) {
            const dot = document.createElement('span');
            dot.className = 'dot' + (i === state.idx ? ' active' : (i < state.idx ? ' done' : ''));
            prog.appendChild(dot);
        });
        step.appendChild(prog);

        // котик шага
        const cat = STEP_CAT[q.key];
        if (cat) {
            const c = pushin(cat[0], cat[1], cat[1], q.key);
            c.classList.add('step-cat');
            step.appendChild(c);
        }

        const h = document.createElement('h1');
        h.textContent = q.title;
        step.appendChild(h);
        if (q.subtitle) {
            const sub = document.createElement('p');
            sub.className = 'subtitle';
            sub.textContent = q.subtitle;
            step.appendChild(sub);
        }
        return step;
    }

    // ---------- запись ответа + переход ----------
    function answer(q, value, label, url) {
        state.answers[q.key] = { qKey: q.key, value: value, label: label, url: url || null };
        next();
    }

    function next() {
        state.idx++;
        if (state.idx >= state.order.length) { renderSummary(); return; }
        renderStep();
    }

    function back() {
        if (state.idx > 0) { state.idx--; renderStep(); }
    }

    // ---------- рендер вопроса ----------
    function renderStep() {
        const key = state.order[state.idx];
        const q = state.config.questions.find(function (x) { return x.key === key; });
        if (q.type === 'date') return renderDate(q);
        if (q.type === 'grouped') return renderGrouped(q);
        return renderSingle(q);
    }

    function optButton(q, opt, cls) {
        const b = document.createElement('button');
        b.className = 'opt' + (cls ? ' ' + cls : '');
        const label = ((opt.emoji ? opt.emoji + ' ' : '') + opt.label).trim();
        b.innerHTML = '<span class="opt-body">' + escapeHtml(label) +
            (opt.hint ? '<span class="opt-hint">' + escapeHtml(opt.hint) + '</span>' : '') +
            '</span>';
        if (opt.url) {
            const a = document.createElement('a');
            a.className = 'opt-link';
            a.href = opt.url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = 'что это ↗';
            a.addEventListener('click', function (e) { e.stopPropagation(); });
            b.appendChild(a);
        }
        b.addEventListener('click', function () {
            b.classList.add('selected');
            setTimeout(function () { answer(q, opt.value, label, opt.url); }, 260);
        });
        return b;
    }

    function renderSingle(q) {
        const step = stepShell(q);
        const box = document.createElement('div');
        box.className = 'options';

        const isAsk = q.key === 'wants_date';
        q.options.forEach(function (opt) {
            if (opt.behavior === 'runaway') {
                box.appendChild(runawayButton(q, opt));
                return;
            }
            let cls = '';
            if (isAsk) cls = 'big yes';
            const b = optButton(q, opt, cls);
            if (isAsk) {
                b.addEventListener('click', heartBurst);
            }
            box.appendChild(b);
        });
        step.appendChild(box);
        mount(step);
    }

    // убегающее «Нет»
    function runawayButton(q, opt) {
        const b = document.createElement('button');
        b.className = 'opt no';
        b.textContent = (opt.emoji ? opt.emoji + ' ' : '') + opt.label;
        let scale = 1;
        const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

        function flee(e) {
            if (e) e.preventDefault();
            const w = b.offsetWidth, h = b.offsetHeight;
            const maxX = Math.max(10, window.innerWidth - w - 10);
            const maxY = Math.max(10, window.innerHeight - h - 10);
            b.classList.add('fleeing');
            b.style.left = Math.random() * maxX + 'px';
            b.style.top = Math.random() * maxY + 'px';
            if (coarse) {
                scale = Math.max(0.2, scale - 0.18);
                b.style.transform = 'scale(' + scale + ')';
                if (navigator.vibrate) navigator.vibrate(30);
                // подрастает «Да»
                const yes = document.querySelector('.opt.yes');
                if (yes) yes.style.transform = 'scale(' + Math.min(1.3, 1 + (1 - scale) * 0.5) + ')';
            }
        }

        b.addEventListener('mouseenter', flee);
        b.addEventListener('touchstart', flee, { passive: false });
        b.addEventListener('click', function (e) { e.preventDefault(); flee(); });
        return b;
    }

    // выбор даты — ближайшие 15 дней
    function renderDate(q) {
        const step = stepShell(q);
        const grid = document.createElement('div');
        grid.className = 'dates';
        const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
        const wd = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
        const monthsFull = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
        const now = new Date();
        for (let i = 1; i <= 15; i++) {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
            const chip = document.createElement('button');
            chip.className = 'date-chip';
            chip.innerHTML = '<div class="d-day">' + d.getDate() + '</div>' +
                '<div class="d-mon">' + months[d.getMonth()] + '</div>' +
                '<div class="d-wd">' + wd[d.getDay()] + '</div>';
            chip.addEventListener('click', function () {
                chip.classList.add('selected');
                const iso = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
                const human = d.getDate() + ' ' + monthsFull[d.getMonth()] + ' (' + wd[d.getDay()] + ')';
                setTimeout(function () { answer(q, iso, human, null); }, 260);
            });
            grid.appendChild(chip);
        }
        step.appendChild(grid);
        mount(step);
    }

    // группы → варианты
    function renderGrouped(q, openGroup) {
        const step = stepShell(q);

        if (!openGroup) {
            const grid = document.createElement('div');
            grid.className = 'groups';
            q.groups.forEach(function (g) {
                const chip = document.createElement('button');
                chip.className = 'group-chip';
                chip.innerHTML = '<span class="g-emoji">' + (g.emoji || '📍') + '</span>' +
                    '<span class="g-label">' + escapeHtml(g.label) + '</span>';
                chip.addEventListener('click', function () { renderGrouped(q, g); });
                grid.appendChild(chip);
            });
            step.appendChild(grid);
        } else {
            const back0 = document.createElement('span');
            back0.className = 'back-link';
            back0.textContent = '← к категориям';
            back0.addEventListener('click', function () { renderGrouped(q, null); });
            step.appendChild(back0);

            const box = document.createElement('div');
            box.className = 'options';
            openGroup.options.forEach(function (opt) {
                const b = document.createElement('button');
                b.className = 'opt';
                b.innerHTML = '<span class="opt-body">' + escapeHtml(opt.label) +
                    (opt.hint ? '<span class="opt-hint">' + escapeHtml(opt.hint) + '</span>' : '') +
                    '</span>';
                if (opt.url) {
                    const a = document.createElement('a');
                    a.className = 'opt-link'; a.href = opt.url; a.target = '_blank'; a.rel = 'noopener';
                    a.textContent = 'что это ↗';
                    a.addEventListener('click', function (e) { e.stopPropagation(); });
                    b.appendChild(a);
                }
                b.addEventListener('click', function () {
                    b.classList.add('selected');
                    const label = opt.label + ' (' + openGroup.label + ')';
                    setTimeout(function () { answer(q, opt.value, label, opt.url); }, 260);
                });
                box.appendChild(b);
            });
            step.appendChild(box);
        }
        mount(step);
    }

    // ---------- сводка ----------
    function renderSummary() {
        const wrap = document.createElement('div');
        wrap.className = 'step entering';

        const cat = pushin('pushin-final.png', 200, 200, 'финальный Пушин');
        cat.classList.add('step-cat');
        wrap.appendChild(cat);

        const h = document.createElement('h1');
        h.textContent = 'Готово! Вот наш план 💕';
        wrap.appendChild(h);

        const list = document.createElement('div');
        list.className = 'summary-list';
        const KEYS = {
            wants_date: 'Свидание', date: 'Дата', walk_place: 'Гуляем',
            eat_place: 'Кушаем', time_of_day: 'Время', vibe: 'Вайб', evening_end: 'Финал'
        };
        state.order.forEach(function (key) {
            const a = state.answers[key];
            if (!a) return;
            const row = document.createElement('div');
            row.className = 'summary-row';
            row.innerHTML = '<div class="s-key">' + (KEYS[key] || key) + '</div>' +
                '<div class="s-val">' + escapeHtml(a.label || '—') +
                (a.url ? '<a href="' + a.url + '" target="_blank" rel="noopener">посмотреть ↗</a>' : '') +
                '</div>';
            list.appendChild(row);
        });
        wrap.appendChild(list);

        const btn = document.createElement('button');
        btn.className = 'cta';
        btn.textContent = PREVIEW ? 'Превью — отправка выключена' : 'Отправить 💌';
        btn.disabled = PREVIEW;
        btn.addEventListener('click', function () { submit(btn); });
        wrap.appendChild(btn);

        mount(wrap);
    }

    function submit(btn) {
        btn.disabled = true;
        btn.textContent = 'Отправляю…';
        const answers = state.order.map(function (k) { return state.answers[k]; }).filter(Boolean);
        api('/api/invite/submit', {
            method: 'POST',
            body: JSON.stringify({ answers: answers })
        }).then(function (r) {
            if (!r.ok) throw new Error('submit failed');
            return r.json();
        }).then(function () {
            heartBurst();
            renderSent();
        }).catch(function () {
            btn.disabled = false;
            btn.textContent = 'Ошибка, ещё раз 💔';
        });
    }

    function renderSent() {
        const wrap = document.createElement('div');
        wrap.className = 'step entering fullscreen';
        const cat = pushin('pushin-sent.png', 200, 200, 'отправлено');
        cat.classList.add('step-cat');
        wrap.appendChild(cat);
        const h = document.createElement('h1'); h.textContent = 'Отправлено! 💌';
        const p = document.createElement('p'); p.textContent = 'Скоро всё будет 🥰';
        wrap.appendChild(h); wrap.appendChild(p);
        mount(wrap);
        if (tg) setTimeout(function () { try { tg.close(); } catch (e) {} }, 4000);
    }

    // ---------- утилиты ----------
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function heartBurst() {
        const hearts = ['💕', '💖', '💗', '💝', '🥰'];
        for (let i = 0; i < 10; i++) {
            const h = document.createElement('div');
            h.className = 'heart-burst';
            h.textContent = hearts[i % hearts.length];
            h.style.left = (window.innerWidth / 2 - 30 + Math.random() * 60) + 'px';
            h.style.top = (window.innerHeight / 2) + 'px';
            h.style.animationDelay = (Math.random() * 0.3) + 's';
            document.body.appendChild(h);
            setTimeout(function () { h.remove(); }, 1800);
        }
    }

    function denied(message) {
        const wrap = document.createElement('div');
        wrap.className = 'step entering fullscreen';
        const cat = pushin('pushin-no-chase.png', 150, 150, 'хитрый кот');
        cat.classList.add('step-cat');
        wrap.appendChild(cat);
        const h = document.createElement('h1'); h.textContent = 'Упс 🙈';
        const p = document.createElement('p'); p.textContent = message || 'Эта открытка не для тебя';
        wrap.appendChild(h); wrap.appendChild(p);
        mount(wrap);
    }

    // ---------- старт ----------
    function start() {
        if (PREVIEW) {
            document.getElementById('devBanner').hidden = false;
            state.config = DEMO_CONFIG;
            boot();
            return;
        }
        api('/api/invite/config').then(function (r) {
            if (r.status === 403) { denied('Эта открытка не для тебя 🙈'); return null; }
            if (r.status === 401) { denied('Открой через кнопку в Telegram 💌'); return null; }
            if (!r.ok) { denied('Что-то пошло не так 😢'); return null; }
            return r.json();
        }).then(function (cfg) {
            if (!cfg) return;
            state.config = cfg;
            boot();
        }).catch(function () { denied('Нет связи с сервером 😢'); });
    }

    function boot() {
        state.order = state.config.questions.map(function (q) { return q.key; });
        state.idx = 0;
        renderStep();
    }

    // демо-конфиг для превью вне Telegram
    const DEMO_CONFIG = { questions: [
        { key: 'wants_date', title: 'У меня к тебе один очень важный вопрос…', subtitle: '(ответ только один правильный 😏)', type: 'single',
          options: [ {value:'yes',label:'Да',emoji:'🥰'}, {value:'yes2',label:'Конечно да',emoji:'❤️'}, {value:'no',label:'Нет',emoji:'🙈',behavior:'runaway'} ] },
        { key: 'date', title: 'Выбери дату нашего свидания 📅', subtitle: 'когда тебе удобно?', type: 'date' },
        { key: 'walk_place', title: 'Где будем гулять? 🚶', subtitle: 'сначала выбери тип места', type: 'grouped',
          groups: [
            { key:'g_parks', label:'Парки и сады', emoji:'🌳', options:[ {value:'aptekarsky',label:'Аптекарский огород',hint:'Сад Петра I, 1706',url:'https://yandex.ru/maps/213/moscow/search/Аптекарский огород'}, {value:'neskuchny',label:'Нескучный сад',hint:'Мостики над прудом',url:'#'} ] },
            { key:'g_museum', label:'Музеи', emoji:'🖼', options:[ {value:'kosmo',label:'Музей космонавтики',hint:'Космос, ВДНХ',url:'https://kosmo-museum.ru/'} ] }
          ] },
        { key: 'eat_place', title: 'Куда пойдём кушать? 🍽', subtitle: 'выбери кухню, потом место', type: 'grouped',
          groups: [ { key:'f_asian', label:'Азиатское', emoji:'🍣', options:[ {value:'gorilla',label:'Gorilla by Basta',hint:'Суши-башни, Мясницкая 11',url:'https://gorillabybasta.ru/'} ] } ] },
        { key: 'time_of_day', title: 'Во сколько встречаемся? 🕐', type: 'single', options:[ {value:'day',label:'Днём',emoji:'☀️'}, {value:'evening',label:'Вечером',emoji:'🌆'}, {value:'sunset',label:'На закате',emoji:'🌇'} ] },
        { key: 'vibe', title: 'Какой будет вайб? ✨', type: 'single', options:[ {value:'romantic',label:'Романтика',emoji:'💕'}, {value:'active',label:'Движ',emoji:'🎉'}, {value:'cozy',label:'Уют',emoji:'🫶'} ] },
        { key: 'evening_end', title: 'Чем закончим вечер? 🌙', subtitle:'самая приятная часть', type: 'single', options:[ {value:'moon',label:'Прогулка под луной',emoji:'🌙'}, {value:'icecream',label:'Мороженое',emoji:'🍦'}, {value:'movie',label:'Кино дома',emoji:'🎬'}, {value:'wheel',label:'Колесо на закате',emoji:'🎡'} ] }
    ] };

    start();
})();
