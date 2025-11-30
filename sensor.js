// sensor.js — simple Web Serial reader (MQ-135)
let port = null;
let reader = null;
let keepReading = false;
const mqStatus = document.getElementById('mqStatus');
const s_smoke = document.getElementById('s_smoke');
const s_co = document.getElementById('s_co');
const s_pm = document.getElementById('s_pm');
const s_temp = document.getElementById('s_temp');
const sensorLog = document.getElementById('sensorLog');

let chartCtx = document.getElementById('sensorChart').getContext('2d');
let labels = [];
let dataPoints = [];
const sensorChart = new Chart(chartCtx, {
  type:'line',
  data:{ labels, datasets:[{label:'AQI', data:dataPoints, borderColor:'#00e6ff'}] },
  options:{ responsive:true, plugins:{legend:{display:false}}, scales:{y:{min:0,max:300}} }
});

function logSensor(text){
  const t = new Date().toLocaleTimeString();
  sensorLog.innerHTML = `<p>[${t}] ${text}</p>` + sensorLog.innerHTML;
}

async function connectSerial(){
  if(!('serial' in navigator)) { alert('Web Serial غير مدعوم في متصفحك'); return; }
  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    mqStatus.innerText = 'متصل';
    logSensor('تم فتح منفذ Serial');
    keepReading = true;
    readLoop();
  } catch(err){
    console.error(err); alert('فشل الاتصال بالمنفذ'); mqStatus.innerText = 'فشل الاتصال';
  }
}

async function readLoop(){
  const decoder = new TextDecoderStream();
  const inputDone = port.readable.pipeTo(decoder.writable);
  reader = decoder.readable.getReader();
  while(keepReading){
    try{
      const { value, done } = await reader.read();
      if(done) break;
      if(value){
        // نتوقع Arduino يرسل JSON أو سطر CSV مثل: "MQ-135,smoke,pm,co,temp,hum"
        // سنحاول تفكيك السطر
        const line = value.trim();
        logSensor('RAW:'+line);
        // Try CSV
        const parts = line.split(',');
        if(parts.length >= 6){
          // example: MQ-135,89,149,761,48,68
          const smoke = parts[1], pm = parts[2], co = parts[3], temp = parts[4], hum = parts[5];
          s_smoke.innerText = smoke;
          s_pm.innerText = pm;
          s_co.innerText = co;
          s_temp.innerText = temp;
          const aqi = Math.round((Number(smoke)*0.4) + (Number(pm)*0.6));
          labels.push(new Date().toLocaleTimeString());
          dataPoints.push(aqi);
          if(labels.length>60){ labels.shift(); dataPoints.shift(); }
          sensorChart.update();
        } else {
          // if Arduino sends "MQ-135 READY" skip
        }
      }
    } catch(err){
      console.error(err); break;
    }
  }
}

document.getElementById('testBtn').onclick = async ()=>{
  if(!port) await connectSerial();
  else logSensor('المنفذ مفتوح بالفعل');
};

document.getElementById('disconnectBtn').onclick = async ()=>{
  keepReading = false;
  if(reader) { await reader.cancel(); reader.releaseLock(); reader = null; }
  if(port) { await port.close(); port = null; mqStatus.innerText = 'مفصول'; logSensor('تم قطع الاتصال'); }
};

// حاول الاتصال تلقائياً لو المعلومة محفوظة
if(localStorage.getItem('realSensorConnected') === '1'){
  connectSerial();
}
