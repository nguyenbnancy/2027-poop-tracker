(() => {
  "use strict";

  const YEAR = 2027;
  const STORAGE_KEY = "stool-tracker-2027-v1";
  const SIZE_OPTIONS = [
    { label: "Full", value: 1, detail: "Full toilet diameter" },
    { label: "3/4", value: 0.75, detail: "3/4 toilet diameter" },
    { label: "1/2", value: 0.5, detail: "1/2 toilet diameter" },
    { label: "1/4", value: 0.25, detail: "1/4 toilet diameter" },
    { label: "<1/4", value: 0.125, detail: "Less than 1/4 diameter" }
  ];
  const BRISTOL = {
    1: "Separate hard lumps",
    2: "Lumpy, sausage-shaped",
    3: "Sausage with surface cracks",
    4: "Smooth, soft sausage or snake",
    5: "Soft blobs with clear edges",
    6: "Fluffy pieces, ragged edges",
    7: "Watery, no solid pieces"
  };
  const BROWN_SHADES = ["#f1e9df", "#dfcbb5", "#c29d79", "#956d4c", "#62452f"];
  const $ = (id) => document.getElementById(id);
  let records = loadRecords();
  let activeDate = defaultDate();
  let calendarMonth = 0;
  let selectedCalendarDate = dateKey(YEAR, 1, 1);
  let toastTimer;

  function defaultDate() {
    const now = new Date();
    if (now.getFullYear() === YEAR) return dateKey(YEAR, now.getMonth() + 1, now.getDate());
    return dateKey(YEAR, 1, 1);
  }
  function dateKey(year, month, day) {
    return `${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
  }
  function parseDate(key) {
    const [y,m,d] = key.split("-").map(Number);
    return new Date(y, m - 1, d, 12);
  }
  function prettyDate(key, options = { year:"numeric", month:"long", day:"numeric" }) {
    return parseDate(key).toLocaleDateString(undefined, options);
  }
  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
  function loadRecords() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch { return {}; }
  }
  function saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      return true;
    } catch {
      showToast("Could not save. Your browser storage may be full.");
      return false;
    }
  }
  function entriesFor(key) {
    return Array.isArray(records[key]) ? records[key] : [];
  }
  function sizeTotal(key) {
    return entriesFor(key).reduce((sum, entry) => sum + Number(entry.size || 0), 0);
  }
  function sizeLabel(value) {
    return SIZE_OPTIONS.find(option => option.value === Number(value))?.label || "—";
  }
  function safeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    }[ch]));
  }
  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
  }
  function setPage(pageId) {
    document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === pageId));
    document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab.dataset.page === pageId));
    if (pageId === "calendarPage") renderCalendar();
    if (pageId === "summaryPage") renderSummary();
  }
  function makeEntryCard(entry = {}) {
    const card = document.createElement("article");
    card.className = "entry-card";
    card.dataset.entryId = entry.id || "";
    const sizeRadios = SIZE_OPTIONS.map((option, index) => `
      <label class="size-option">
        <input type="radio" name="size-${entry.id || "new"}" value="${option.value}" ${Number(entry.size) === option.value ? "checked" : ""} ${index === 0 ? "required" : ""}>
        <span>${option.label}</span>
      </label>`).join("");
    card.innerHTML = `
      <div class="entry-top">
        <span class="entry-title">Stool entry</span>
        <div class="entry-actions">
          ${entry.id ? '<button type="button" class="text-button delete">Delete</button>' : ""}
        </div>
      </div>
      <div class="field-grid">
        <div class="field">
          <label>Time of day</label>
          <input class="entry-time" type="time" value="${safeText(entry.time || "08:00")}" required>
        </div>
        <div class="field">
          <span class="field-label">Stool size</span>
          <div class="size-options">${sizeRadios}</div>
        </div>
        <div class="field">
          <label>Bristol stool type</label>
          <select class="entry-bristol">
            <option value="">Choose 1–7</option>
            ${[1,2,3,4,5,6,7].map(n => `<option value="${n}" ${Number(entry.bristol) === n ? "selected" : ""}>Type ${n}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field" style="margin-top:13px">
        <label>Additional details <span class="muted">(optional)</span></label>
        <input class="entry-notes" type="text" maxlength="300" placeholder="Anything else you want to note…" value="${safeText(entry.notes || "")}">
      </div>`;
    card.querySelector(".delete")?.addEventListener("click", () => {
      if (!confirm("Delete this stool entry?")) return;
      records[activeDate] = entriesFor(activeDate).filter(item => item.id !== entry.id);
      if (!records[activeDate].length) delete records[activeDate];
      saveRecords(); renderDaily(); renderCalendar(); renderSummary();
      showToast("Entry deleted.");
    });
    card.querySelectorAll("input,select").forEach(control => {
      control.addEventListener("change", () => saveCard(card));
      if (control.classList.contains("entry-notes")) {
        control.addEventListener("blur", () => saveCard(card));
      }
    });
    return card;
  }
  function saveCard(card) {
    const id = card.dataset.entryId || uid();
    const selectedSize = card.querySelector('input[name^="size-"]:checked');
    const time = card.querySelector(".entry-time").value;
    const bristol = card.querySelector(".entry-bristol").value;
    if (!selectedSize || !time || !bristol) return;
    const entry = {
      id, time, size: Number(selectedSize.value),
      bristol: Number(bristol),
      notes: card.querySelector(".entry-notes").value.trim()
    };
    const current = entriesFor(activeDate);
    const index = current.findIndex(item => item.id === id);
    if (index >= 0) current[index] = entry;
    else current.push(entry);
    current.sort((a,b) => a.time.localeCompare(b.time));
    records[activeDate] = current;
    card.dataset.entryId = id;
    saveRecords();
    updateDailyTotal();
    renderCalendar();
    renderSummary();
  }
  function renderDaily() {
    $("dailyDate").value = activeDate;
    $("dailyDateHeading").textContent = prettyDate(activeDate);
    const list = $("entriesList");
    list.innerHTML = "";
    const entries = entriesFor(activeDate).slice().sort((a,b) => a.time.localeCompare(b.time));
    entries.forEach(entry => list.appendChild(makeEntryCard(entry)));
    $("entryCount").textContent = `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`;
    updateDailyTotal();
  }
  function updateDailyTotal() {
    const total = sizeTotal(activeDate);
    $("dailyTotal").textContent = total.toFixed(3).replace(/0+$/,"").replace(/\.$/,".00");
    $("dailyTotalLabel").textContent = total === 0 ? "No entries yet" : `${entriesFor(activeDate).length} stool${entriesFor(activeDate).length === 1 ? "" : "s"} logged`;
  }
  function addEntry() {
    const card = makeEntryCard({ time: new Date().toTimeString().slice(0,5) || "08:00" });
    $("entriesList").appendChild(card);
    card.scrollIntoView({ behavior:"smooth", block:"nearest" });
    card.querySelector(".entry-time").focus();
  }
  function shadeFor(total) {
    if (total <= 0) return "#f8f6f2";
    if (total <= 0.25) return BROWN_SHADES[0];
    if (total <= 0.5) return BROWN_SHADES[1];
    if (total <= 1) return BROWN_SHADES[2];
    if (total <= 1.5) return BROWN_SHADES[3];
    return BROWN_SHADES[4];
  }
  function renderCalendar() {
    const month = calendarMonth;
    const first = new Date(YEAR, month, 1);
    const days = new Date(YEAR, month + 1, 0).getDate();
    $("monthTitle").textContent = first.toLocaleDateString(undefined,{month:"long",year:"numeric"});
    $("prevMonth").disabled = month === 0;
    $("nextMonth").disabled = month === 11;
    const grid = $("calendarGrid");
    grid.innerHTML = "";
    for (let i=0;i<first.getDay();i++) {
      const empty = document.createElement("div");
      empty.className = "empty-day";
      grid.appendChild(empty);
    }
    for (let day=1;day<=days;day++) {
      const key = dateKey(YEAR,month+1,day);
      const total = sizeTotal(key);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `calendar-day${selectedCalendarDate === key ? " selected" : ""}`;
      button.style.background = shadeFor(total);
      if (total > 1.5) button.style.color = "#fff";
      button.setAttribute("aria-label", `${prettyDate(key)}; ${entriesFor(key).length} entries; size total ${total.toFixed(3)}`);
      button.innerHTML = `<span class="day-number">${day}</span>${total > 0 ? `<span class="day-total-mini">${total.toFixed(2)}</span>` : ""}`;
      button.addEventListener("click", () => {
        selectedCalendarDate = key;
        renderCalendar();
        renderSelectedDay();
      });
      grid.appendChild(button);
    }
    renderSelectedDay();
  }
  function renderSelectedDay() {
    const entries = entriesFor(selectedCalendarDate).slice().sort((a,b) => a.time.localeCompare(b.time));
    $("selectedDayTitle").textContent = prettyDate(selectedCalendarDate);
    $("openSelectedDay").onclick = () => {
      activeDate = selectedCalendarDate;
      renderDaily();
      setPage("dailyPage");
    };
    if (!entries.length) {
      $("selectedDayDetails").textContent = "No stools recorded on this day.";
      return;
    }
    $("selectedDayDetails").innerHTML = entries.map((entry,index) =>
      `<div class="calendar-entry" data-entry-id="${safeText(entry.id)}">
        <div class="calendar-entry-info">
          <strong>${index+1}. ${safeText(entry.time)}</strong>
          <span>${safeText(sizeLabel(entry.size))} · Bristol ${Number(entry.bristol)}</span>
          <small>${safeText(BRISTOL[entry.bristol])}${entry.notes ? ` · ${safeText(entry.notes)}` : ""}</small>
        </div>
        <div class="calendar-entry-actions">
          <button type="button" class="text-button edit-calendar-entry">Edit</button>
          <button type="button" class="text-button delete delete-calendar-entry">Delete</button>
        </div>
      </div>`
    ).join("") + `<p class="muted tiny">Daily size total: ${sizeTotal(selectedCalendarDate).toFixed(3)}</p>`;

    $("selectedDayDetails").querySelectorAll(".edit-calendar-entry").forEach(button => {
      button.addEventListener("click", event => {
        const row = event.currentTarget.closest(".calendar-entry");
        const entryId = row.dataset.entryId;
        activeDate = selectedCalendarDate;
        renderDaily();
        setPage("dailyPage");
        const target = [...$("entriesList").querySelectorAll(".entry-card")]
          .find(card => card.dataset.entryId === entryId);
        if (target) {
          target.classList.add("editing-highlight");
          target.scrollIntoView({ behavior:"smooth", block:"center" });
          target.querySelector(".entry-time").focus({ preventScroll:true });
          setTimeout(() => target.classList.remove("editing-highlight"), 1800);
        }
      });
    });

    $("selectedDayDetails").querySelectorAll(".delete-calendar-entry").forEach(button => {
      button.addEventListener("click", event => {
        const row = event.currentTarget.closest(".calendar-entry");
        const entryId = row.dataset.entryId;
        if (!confirm("Delete this stool entry? This cannot be undone.")) return;
        records[selectedCalendarDate] = entriesFor(selectedCalendarDate).filter(item => item.id !== entryId);
        if (!records[selectedCalendarDate].length) delete records[selectedCalendarDate];
        saveRecords();
        renderCalendar();
        renderSummary();
        showToast("Entry deleted.");
      });
    });
  }
  function allEntries() {
    return Object.entries(records).flatMap(([date,entries]) =>
      (Array.isArray(entries) ? entries : []).map(entry => ({...entry,date}))
    ).filter(item => item.date.startsWith(`${YEAR}-`));
  }
  function renderSummary() {
    const entries = allEntries();
    const loggedDays = Object.keys(records).filter(key => key.startsWith(`${YEAR}-`) && entriesFor(key).length).length;
    const totalAllDays = Object.keys(records).filter(key => key.startsWith(`${YEAR}-`)).reduce((sum,key) => sum + sizeTotal(key),0);
    $("statStools").textContent = entries.length;
    $("statDays").textContent = loggedDays;
    $("statAverage").textContent = (totalAllDays / 365).toFixed(2);
    const monthly = Array.from({length:12},(_,month) => {
      const prefix = `${YEAR}-${String(month+1).padStart(2,"0")}-`;
      const monthEntries = entries.filter(entry => entry.date.startsWith(prefix));
      const value = monthEntries.reduce((sum,entry) => sum + Number(entry.size || 0),0);
      return { name:new Date(YEAR,month,1).toLocaleDateString(undefined,{month:"short"}), value, count:monthEntries.length };
    });
    const busiest = monthly.reduce((best,item) => item.count > best.count ? item : best, {name:"—",count:0,value:0});
    $("statMonth").textContent = busiest.count ? busiest.name : "—";
    $("statMonthFoot").textContent = busiest.count ? `${busiest.count} stool${busiest.count === 1 ? "" : "s"} logged` : "no entries yet";
    const maxValue = Math.max(1,...monthly.map(item => item.value));
    $("monthlyChart").innerHTML = monthly.map(item => `
      <div class="month-row">
        <span class="month-name">${item.name}</span>
        <div class="bar-track" title="${item.value.toFixed(3)} total size"><div class="bar-fill" style="width:${item.value/maxValue*100}%"></div></div>
        <span class="month-value">${item.value.toFixed(2)}</span>
      </div>`).join("");
    const counts = [1,2,3,4,5,6,7].map(type => entries.filter(entry => Number(entry.bristol) === type).length);
    const maxCount = Math.max(1,...counts);
    $("bristolSummary").innerHTML = counts.map((count,index) => `
      <div class="bristol-row">
        <span class="bristol-number">${index+1}</span>
        <div class="bristol-track" title="${safeText(BRISTOL[index+1])}"><div class="bristol-fill" style="width:${count/maxCount*100}%"></div></div>
        <span class="bristol-count">${count}</span>
      </div>`).join("");
  }
  function exportData() {
    const payload = {
      app: "2027 Stool Tracker",
      exportedAt: new Date().toISOString(),
      year: YEAR,
      records
    };
    const blob = new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stool-tracker-2027-backup.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Backup exported.");
  }

  document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => setPage(tab.dataset.page)));
  $("dailyDate").addEventListener("change", event => {
    const value = event.target.value;
    if (!value || !value.startsWith(`${YEAR}-`)) return;
    activeDate = value;
    renderDaily();
  });
  $("addEntryBtn").addEventListener("click", addEntry);
  $("prevMonth").addEventListener("click", () => { calendarMonth = Math.max(0,calendarMonth-1); renderCalendar(); });
  $("nextMonth").addEventListener("click", () => { calendarMonth = Math.min(11,calendarMonth+1); renderCalendar(); });
  $("exportBtn").addEventListener("click", exportData);

  renderDaily();
  renderCalendar();
  renderSummary();
})();