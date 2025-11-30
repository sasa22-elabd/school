// app.js — Dashboard logic (Enhanced)
// عناصر DOM
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const resetBtn = document.getElementById('resetBtn');
const snapshotBtn = document.getElementById('snapshotBtn');
const exportBtn = document.getElementById('exportBtn');
const goToSensorBtn = document.getElementById('goToSensor');

const autoBtn = document.getElementById('autoBtn');
const manualBtn = document.getElementById('manualBtn');
const manualControls = document.getElementById('manualControls');
const manualRange = document.getElementById('manualRange');

const aqiValueEl = document.getElementById('aqiValue');
const aqiStatusEl = document.getElementById('aqiStatus');
const hintText = document.getElementById('hintText');
const fanEl = document.getElementById('fan');

const smokeVal = document.getElementById('smokeVal');
const coVal = document.getElementById('coVal');
const pmVal = document.getElementById('pmVal');
const tempVal = document.getElementById('tempVal');
const humVal = document.getElementById('humVal');
const mqVal = document.getElementById('mqVal');

const logBox = document.getElementById('logBox');
const smokeLayer = document.getElementById('smokeLayer');
const heatmap = document.getElementById('heatmap');

const nowVal = document.getElementById('nowVal');
const min1 = document.getElementById('min1');
const min5 = document.getElementById('min5');
const changePct = document.getElementById('changePct');
const predictionEl = document.getElementById('prediction');

let running = false;
let autoMode = true;
let intervalId = null;
let realSensorConnected = false; // فارق لو متصل بـ Arduino
const maxPoints = 60;
let times = [];
let aqiData = [];
let eventLog = [];

// أصوات
const alarm = new Audio("https://www.fesliyanstudios.com/play-mp3/4385"); alarm.volume = 0.4;
const fanSound = new Audio("https://www.fesliyanstudios.com/play-mp3/5632"); fanSound.loop = true; fanSound.volume = 0.18;
const ding = new Audio("https://www.fesliyanstudios.com/play-mp3/4386"); ding.volume = 0.3;

// Chart.js
const ctx = document.getElementById('aqiChart').getContext('2d');
const aqiChart = new Chart(ctx, {
  type: 'line',
  data: { labels: times, datasets: [{ label: 'AQI', data: aqiData, borderColor: '#00e6ff', borderWidth: 2, tension: 0.25 }] },
  options: { responsive: true, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#9fb0d6' } }, y: { min: 0, max: 300, ticks: { color: '#9fb0d6' } } } }
});

// Boot screen
const bootScreen = document.getElementById('bootScreen');
const bootText = document.getElementById('bootText');
const enterBtn = document.getElementById('enterBtn');
setTimeout(()=> bootText.innerText = "Loading sensors...", 800);
setTimeout(()=> bootText.innerText = "Calibrating...", 1600);

enterBtn.onclick = ()=> { bootScreen.style.opacity = 0; setTimeout(()=> bootScreen.style.display = 'none', 600); };

// Logging
function pushLog(text){
  const t = new Date().toLocaleTimeString();
  const line = `[${t}] ${text}`;
  eventLog.unshift({ time: new Date().toISOString(), text });
  logBox.innerHTML = `<p>${line}</p>` + logBox.innerHTML;
  if(eventLog.length > 500) eventLog.pop();
}

// Utilities
function getAvg(array){ if(!array.length) return 0; return array.reduce((a,b)=>a+b,0)/array.length; }

// Prediction (simple slope over last N points)
function predictTrend(){
  if(aqiData.length < 6) return {trend: 'مستقر', score:0};
  const n = Math.min(8, aqiData.length);
  // linear slope approx
  let sumX=0,sumY=0,sumXY=0,sumXX=0;
  for(let i=0;i<n;i++){
    const x=i; const y=aqiData[aqiData.length - n + i];
    sumX += x; sumY += y; sumXY += x*y; sumXX += x*x;
  }
  const slope = (n*sumXY - sumX*sumY) / (n*sumXX - sumX*sumX + 0.0001);
  if(slope > 3) return {trend:'ارتفاع متوقع خلال دقايق', score: slope.toFixed(2)};
  if(slope < -3) return {trend:'انخفاض متوقع', score: slope.toFixed(2)};
  return {trend:'مستقر', score: slope.toFixed(2)};
}

// Heatmap update based on AQI (0..300)
function updateHeatmap(aqi){
  // map to percentage for gradient position
  const pct = Math.max(0, Math.min(1, aqi/300));
  // update background-position or overlay opacity
  heatmap.style.background = `linear-gradient(90deg,
    rgba(46,204,113,${0.9*pct < 1 ? 0.9*(1-pct) : 0.9}),
    rgba(241,196,15,${0.9*pct}),
    rgba(231,76,60,${0.9*pct}),
    rgba(142,68,173,${0.9*pct}))`;
}

// UI update
function updateUIFromData(data){
  smokeVal.innerText = data.smoke;
  coVal.innerText = data.co;
  pmVal.innerText = data.pm;
  tempVal.innerText = data.temp;
  humVal.innerText = data.hum;
  mqVal.innerText = data.mq;

  let aqi = Math.round((data.smoke*0.4) + (data.pm*0.6)); // simple weighted
  if(!autoMode) aqi = Number(manualRange.value);

  // push to chart
  const ts = new Date().toLocaleTimeString();
  times.push(ts);
  aqiData.push(aqi);
  if(times.length > maxPoints){ times.shift(); aqiData.shift(); }

  aqiChart.update();

  aqiValueEl.innerText = aqi;
  nowVal.innerText = aqi;
  min1.innerText = aqiData.length >= 1 ? aqiData[aqiData.length-1] : '-';
  min5.innerText = aqiData.length >= 5 ? aqiData[Math.max(0,aqiData.length-5)] : '-';
  // change %
  const prev = aqiData.length>=6 ? aqiData[aqiData.length-6] : aqiData[0] || 0;
  const pct = prev ? Math.round(((aqi - prev)/prev)*100) : 0;
  changePct.innerText = (isNaN(pct) ? '0' : pct + '%');

  // prediction
  const pred = predictTrend();
  predictionEl.innerText = `${pred.trend} (score: ${pred.score})`;

  // status and actions
  if(aqi < 50){
    aqiStatusEl.innerText = 'جيد جدًا';
    hintText.innerText = 'الهواء نقي';
    smokeLayer.style.opacity = 0;
    fanEl.style.display = 'none';
    fanSound.pause();
  } else if(aqi < 120){
    aqiStatusEl.innerText = 'متوسط';
    hintText.innerText = 'تنبيه: مراعاة الحذر';
    smokeLayer.style.opacity = 0.15;
    fanEl.style.display = 'none';
    fanSound.pause();
  } else {
    aqiStatusEl.innerText = 'خطر';
    hintText.innerText = 'تحذير: جودة الهواء سيئة';
    smokeLayer.style.opacity = 0.55;
    fanEl.style.display = 'block';
    if(fanSound.paused) fanSound.play();
    alarm.play();
  }

  updateHeatmap(aqi);
  pushLog(`قراءة: AQI=${aqi} PM2.5=${data.pm} Smoke=${data.smoke}`);
}

// generate simulated sensor data
function generateRandomData(){
  const smoke = Math.floor(Math.random()*200 + Math.random()*100);
  const pm = Math.floor(Math.random()*180);
  const co = 400 + Math.floor(Math.random()*800);
  const temp = (20 + Math.random()*15).toFixed(1);
  const hum = (30 + Math.random()*50).toFixed(1);
  const mq = Math.random() > 0.6 ? 'متصل' : 'غير متصل';
  return { smoke, pm, co, temp, hum, mq };
}

// Main loop
function startSystem(){
  if(running) return;
  running = true;
  pushLog('تم تشغيل النظام');
  intervalId = setInterval(()=>{
    const data = autoMode ? generateRandomData() : {
      smoke: Math.round(manualRange.value*0.8),
      pm: Math.round(manualRange.value*0.6),
      co: Math.round(manualRange.value*3),
      temp: 28,
      hum: 55,
      mq: 'يدوي'
    };
    updateUIFromData(data);
  }, 1400);
}

function stopSystem(){
  if(!running) return;
  running = false;
  clearInterval(intervalId);
  fanSound.pause();
  smokeLayer.style.opacity = 0;
  fanEl.style.display = 'none';
  pushLog('تم إيقاف النظام');
}

// Reset
function resetSystem(){
  times = []; aqiData = []; eventLog = [];
  aqiChart.data.labels = times; aqiChart.data.datasets[0].data = aqiData; aqiChart.update();
  logBox.innerHTML = ''; pushLog('تم إعادة تشغيل النظام (Reset)');
}

// Snapshot (JSON)
function takeSnapshot(){
  const now = new Date();
  const snapshot = {
    time: now.toISOString(),
    aqi: aqiValueEl.innerText,
    smoke: smokeVal.innerText,
    pm: pmVal.innerText,
    co: coVal.innerText,
    temp: tempVal.innerText,
    hum: humVal.innerText
  };
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `snapshot_${Date.now()}.json`; a.click(); URL.revokeObjectURL(url);
  pushLog('تم حفظ لقطة (JSON)');
}

// Export CSV
function exportCSV(){
  let csv = 'time,aqi,smoke,pm,co,temp,hum\n';
  for(let i=0;i<aqiData.length;i++){
    const t = times[i] || '';
    const a = aqiData[i] || '';
    csv += `${t},${a},,,,\n`;
  }
  const blob = new Blob([csv], {type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `aqi_${Date.now()}.csv`; a.click(); URL.revokeObjectURL(url);
  pushLog('تم تصدير CSV');
}

// Check real sensor by asking user to connect via Web Serial — only if browser supports it
async function checkRealSensorConnection(){
  if(!('serial' in navigator)){
    alert('المتصفح لا يدعم Web Serial API. استخدم Chrome/Edge وفعّل التجريبية.');
    return false;
  }
  try {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    pushLog('تم فتح منفذ Serial (temporary check)');
    // read for few ms
    const decoder = new TextDecoderStream();
    const inputDone = port.readable.pipeTo(decoder.writable);
    const reader = decoder.readable.getReader();
    let rv = false;
    // read up to 2 seconds
    const start = Date.now();
    while(Date.now() - start < 2000){
      const { value, done } = await reader.read();
      if(done) break;
      if(value && value.trim().length > 0){
        if(value.includes('MQ-135') || value.toUpperCase().includes('READY')) rv = true;
        break;
      }
    }
    reader.releaseLock();
    await port.close();
    if(rv){
      realSensorConnected = true;
      localStorage.setItem('realSensorConnected','1');
      pushLog('تم اكتشاف الحساس الحقيقي!');
      alert('✅ تم اكتشاف الحساس الحقيقي MQ-135');
      return true;
    } else {
      realSensorConnected = false;
      alert('❌ لم يتم التعرف على الحساس — تأكد من أن الأردوينو يطبع "MQ-135" على الـ Serial');
      return false;
    }
  } catch(err){
    console.error(err);
    alert('⚠️ تم إلغاء الطلب أو خطأ في الاتصال.');
    return false;
  }
}

// DOM events
startBtn.onclick = startSystem;
stopBtn.onclick = stopSystem;
resetBtn.onclick = resetSystem;
snapshotBtn.onclick = takeSnapshot;
exportBtn.onclick = exportCSV;

autoBtn.onclick = ()=>{ autoMode = true; manualControls.style.display = 'none'; autoBtn.classList.add('active'); manualBtn.classList.remove('active'); pushLog('الوضع التلقائي مفعل'); };
manualBtn.onclick = ()=>{ autoMode = false; manualControls.style.display = 'block'; manualBtn.classList.add('active'); autoBtn.classList.remove('active'); pushLog('الوضع اليدوي مفعل'); };

goToSensorBtn.onclick = async ()=>{
  // تحقق فعلي قبل التنقل
  const ok = await checkRealSensorConnection();
  if(ok) window.location.href = 'sensor.html';
};

document.getElementById('playSound').onclick = ()=> { ding.play(); pushLog('تشغيل صوت توضيحي'); };

// init: read localStorage for sensor
if(localStorage.getItem('realSensorConnected') === '1'){
  realSensorConnected = true;
  mqVal.innerText = 'متصل (مؤقت)';
  pushLog('الحساس مفعل من جلسة سابقة');
}
