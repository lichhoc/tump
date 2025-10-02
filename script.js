(function(){
  // Utilities
  function getISOWeekNumber(d) {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
    return Math.ceil((((date - yearStart) / 86400000) + 1)/7);
  }

  const WEEKS = window.TIMETABLE_WEEKS || [];
  if(!WEEKS.length){
    document.body.innerHTML = "<p style='color:#fff;padding:20px'>Không có dữ liệu trong <code>TIMETABLE_WEEKS</code> (data.js)</p>";
    return;
  }

  // color palette for subjects
  const PALETTE = [
    "#3aec81ff","#2aa1fcff","#fffb0cff","#FFD6E0","#C0A9FF","#FF9AA2",
    "#BEE3DB","#FFE59E","#E8C3FF","#A8D5FF"
  ];

  // Màu chữ cho phòng học (nếu tên phòng chứa key này sẽ áp dụng màu)
  const ROOM_TEXT_COLORS = {
    "B201": "#2563eb",
    "B304": "#dc2626",
    "B202": "#d97706",
    "B511": "#a21caf",
    "A417": "#f70101ff",
    "Bệnh viện": "#133efdff"
    // Thêm các mã phòng khác nếu muốn
  };

  function getRoomTextColor(room) {
    for (const key in ROOM_TEXT_COLORS) {
      if (room.includes(key)) return ROOM_TEXT_COLORS[key];
    }
    return "#ff0000ff"; // màu mặc định
  }

  // assign color to subject name to ensure same subject same color
  const subjectColorMap = {};
  let paletteIndex = 0;
  function colorFor(subject){
    if(!subject) return null;
    if(typeof subject === "object" && subject.color) return subject.color;
    const name = (typeof subject === "object") ? subject.name : subject;
    if(!name) return null;
    if(subjectColorMap[name]) return subjectColorMap[name];
    const c = PALETTE[paletteIndex % PALETTE.length];
    subjectColorMap[name] = c;
    paletteIndex++;
    return c;
  }

  // Prepare DOM refs
  const timetableBody = document.getElementById("timetableBody");
  const weekLabel = document.getElementById("weekLabel");
  const legendWrap = document.getElementById("legend");
  const nowInfo = document.getElementById("nowInfo");
  const quickSelect = document.getElementById("quickWeekSelect");
  const prevWBtn = document.getElementById("prevWeek");
  const nextWBtn = document.getElementById("nextWeek");

  // Build quick select list
  WEEKS.forEach((w,i)=>{
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = w.name || `Tuần ${i+1}`;
    quickSelect.appendChild(opt);
  });

  // generate table rows 1..13
  function createEmptyGrid(){
    timetableBody.innerHTML = "";
    for(let period=1; period<=13; period++){
      const tr = document.createElement("tr");
      // period label cell
      const th = document.createElement("th");
      th.className = "period-col";
      th.textContent = `Tiết ${period}`;
      tr.appendChild(th);

      // 7 days columns
      const days = ["mon","tue","wed","thu","fri","sat","sun"];
      for(let d=0; d<7; d++){
        const td = document.createElement("td");
        td.dataset.day = days[d];
        td.dataset.period = period;
        td.innerHTML = `<div class="cell-inner empty">-</div>`;
        tr.appendChild(td);
      }
      timetableBody.appendChild(tr);
    }
  }

  createEmptyGrid();

  // render selected week
  let currentWeekIndex = null;

  function renderWeek(index){
    if(index < 0) index = 0;
    if(index >= WEEKS.length) index = WEEKS.length - 1;
    currentWeekIndex = index;
    const week = WEEKS[index];
    weekLabel.textContent = ` Trang ${index+1}`;

    // fill cells
    const days = ["mon","tue","wed","thu","fri","sat","sun"];
    Object.keys(subjectColorMap).forEach(k=>delete subjectColorMap[k]);
    paletteIndex = 0;
    legendWrap.innerHTML = "";

    // collect subjects for legend
    const legendSubjects = {};

    days.forEach(dayKey=>{
      const dayData = week[dayKey] || {};
      for(let p=1;p<=13;p++){
        const cell = document.querySelector(`td[data-day="${dayKey}"][data-period="${p}"]`);
        const val = dayData[p] === undefined ? "" : dayData[p];
        if(!cell) continue;
        if(!val || (typeof val === "string" && val.trim()==="")){
          cell.innerHTML = `<div class="cell-inner empty">-</div>`;
          cell.style.background = "transparent";
        } else {
          const name = typeof val === "object" ? val.name : val;
          const room = typeof val === "object" && val.room ? val.room : "";
          const color = colorFor(val);
          const roomTextColor = room ? getRoomTextColor(room) : "#9aa4b2";
          legendSubjects[name] = color;
          cell.innerHTML = `<div class="cell-inner" title="${name}${room ? ' - ' + room : ''}">
            ${name}${room ? '<br><span style="font-size:12px;color:' + roomTextColor + '">' + room + '</span>' : ''}
          </div>`;
          cell.style.background = color;
        }
      }
    });

    // build legend
    Object.keys(legendSubjects).sort().forEach(name=>{
      const color = legendSubjects[name];
      const it = document.createElement("div");
      it.className = "item";
      it.innerHTML = `<span class="swatch" style="background:${color}"></span><span>${name}</span>`;
      legendWrap.appendChild(it);
    });

    // update quick select
    quickSelect.value = index;

    highlightNow();
  }

  // Hàm kiểm tra ngày hiện tại có nằm trong tuần nào
  function findWeekIndexByDate(date) {
    for (let i = 0; i < WEEKS.length; i++) {
      const week = WEEKS[i];
      const match = week.name && week.name.match(/(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})/);
      if (match) {
        const start = new Date(match[1].replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$2/$1/$3'));
        const end = new Date(match[2].replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$2/$1/$3'));
        if (date >= start && date <= end) return i;
      }
    }
    return 0; // nếu không tìm thấy thì lấy tuần đầu tiên
  }

  // Highlight current day col and optionally current period row
  function highlightNow(){
    document.querySelectorAll(".col-today").forEach(n=>n.classList.remove("col-today"));
    document.querySelectorAll(".row-current").forEach(n=>n.classList.remove("row-current"));
    document.querySelectorAll(".cell-current").forEach(n=>n.classList.remove("cell-current"));

    const now = new Date();
    const day = now.getDay(); // 0 Sun - 6 Sat
    const dayMap = {1:"mon",2:"tue",3:"wed",4:"thu",5:"fri",6:"sat",0:"sun"};
    const todayKey = dayMap[day];

    if(todayKey){
      document.querySelectorAll(`td[data-day="${todayKey}"]`).forEach(td=>{
        td.classList.add("col-today");
      });
    }

    const periodStartHours = [7,8,9,10,11,12,13,14,15,16,17,18,19];
    const hr = now.getHours();
    let currentPeriod = null;
    for(let i=0;i<periodStartHours.length;i++){
      const s = periodStartHours[i];
      const e = (i+1<periodStartHours.length) ? periodStartHours[i+1] : 24;
      if(hr >= s && hr < e){
        currentPeriod = i+1;
        break;
      }
    }
    if(currentPeriod){
      const row = document.querySelector(`td[data-period="${currentPeriod}"]`);
      if(row){
        row.parentElement.classList.add("row-current");
      }
      if(todayKey){
        const cell = document.querySelector(`td[data-day="${todayKey}"][data-period="${currentPeriod}"] .cell-inner`);
        if(cell) cell.classList.add("cell-current");
      }
    }

    nowInfo.textContent = `Bây giờ là: ${now.toLocaleString()} — Hiển thị: ${WEEKS[currentWeekIndex].name}`;
  }

  // Khi tải trang, chọn tuần chứa ngày hiện tại
  const today = new Date();
  let autoWeekIndex = findWeekIndexByDate(today);
  renderWeek(autoWeekIndex);

  // Chỉ giữ interval để highlight thời gian, KHÔNG tự động chuyển tuần
  setInterval(()=>{
    highlightNow();
  }, 60*1000);

  // manual controls
  prevWBtn.addEventListener("click", ()=>{
    renderWeek(currentWeekIndex - 1);
  });
  nextWBtn.addEventListener("click", ()=>{
    renderWeek(currentWeekIndex + 1);
  });
  quickSelect.addEventListener("change", (e)=>{
    renderWeek(parseInt(e.target.value,10));
  });
  document.addEventListener("keydown",(e)=>{
    if(e.key === "ArrowLeft"){ prevWBtn.click(); }
    else if(e.key === "ArrowRight"){ nextWBtn.click(); }
  });

  window.timetableAPI = {
    renderWeek,
    getWeeks: ()=>WEEKS,
    currentWeekIndex: ()=>currentWeekIndex
  };
})();