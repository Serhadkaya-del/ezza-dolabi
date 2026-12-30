const STORE_KEY = 'ezza-dolabi-v1';
const unitNames = {tablet:'tablet', kapsül:'kapsül', damla:'damla', ml:'ml', puf:'puf', saşe:'saşe', adet:'adet'};
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const today = dateKey(new Date());
let state = loadState();
let editingId = null;
let selectedDate = today;
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let toastTimer;

function dateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    return {medicines:Array.isArray(saved.medicines)?saved.medicines:[],logs:Array.isArray(saved.logs)?saved.logs:[]};
  } catch (error) {
    console.error('Kayıtlı ilaç verileri okunamadı.', error);
    return {medicines:[],logs:[]};
  }
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (error) { showToast('Kayıt yapılamadı. Tarayıcı depolama alanını kontrol et.'); console.error(error); }
}
function escapeHtml(value='') {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function formatDate(value, options={day:'numeric',month:'short',year:'numeric'}) {
  if (!value) return 'Belirtilmedi';
  const d = new Date(`${value}T12:00:00`);
  return Number.isNaN(d.getTime()) ? 'Belirtilmedi' : new Intl.DateTimeFormat('tr-TR', options).format(d);
}
function remainingDays(med) {
  return med.dailyDose > 0 ? Math.max(0, Math.ceil(med.remaining / med.dailyDose)) : null;
}
function finishDate(med) {
  const days = remainingDays(med);
  if (days === null) return null;
  const d = new Date(); d.setDate(d.getDate() + days);
  return dateKey(d);
}
function isLow(med) { return Number(med.remaining) <= Number(med.lowThreshold); }
function colorClass(med) { return ['mint','peach','lilac','yellow','blue'].includes(med.color) ? med.color : 'mint'; }
function doseLabel(med) { return `${med.dailyDose} ${unitNames[med.unit] || 'adet'} / gün`; }
function statusFor(medId, date=today) { return state.logs.find(log => log.medicineId===medId && log.date===date)?.status || ''; }
function showToast(message) {
  const toast=$('#toast'); toast.textContent=message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>toast.classList.remove('show'),2800);
}
function render() {
  $('#today-label').textContent = new Intl.DateTimeFormat('tr-TR',{weekday:'long',day:'numeric',month:'long'}).format(new Date()).toLocaleUpperCase('tr-TR');
  $('#active-count').textContent=state.medicines.length;
  $('#today-doses').textContent=state.medicines.filter(m=>m.active!==false).length;
  $('#low-count').textContent=state.medicines.filter(isLow).length;
  $('#report-count').textContent=state.medicines.filter(m=>m.reportEnd && m.reportEnd<=dateKey(new Date(Date.now()+30*86400000))).length;
  renderToday(); renderReminders(); renderMedicines(); renderCalendar(); renderReports();
}
function medicineAvatar(med) {
  return `<span class="medicine-avatar ${colorClass(med)}">✚</span>`;
}
function renderDoseRows(medicines,date) {
  if (!medicines.length) return '<div class="empty-inline">Henüz takip edilecek ilaç eklenmedi.</div>';
  return medicines.map(med=>{
    const status=statusFor(med.id,date);
    const actions=[['taken','Alındı'],['deferred','Ertelendi'],['missed','Atlandı']];
    return `<div class="dose-row">${medicineAvatar(med)}<div class="dose-info"><strong>${escapeHtml(med.name)}</strong><small>${escapeHtml(doseLabel(med))}${med.notes?` · ${escapeHtml(med.notes)}`:''}</small></div><div class="dose-actions">${actions.map(([key,label])=>`<button class="status-button ${status===key?'selected '+key:''}" data-dose="${key}" data-med="${escapeHtml(med.id)}" data-date="${date}">${label}</button>`).join('')}</div></div>`;
  }).join('');
}
function renderToday() {
  const active=state.medicines.filter(m=>m.active!==false);
  $('#today-list').innerHTML=renderDoseRows(active,today);
}
function renderReminders() {
  const reminders=[];
  state.medicines.forEach(med=>{
    if(isLow(med)) reminders.push({type:'stock',title:`${med.name} stok yenileme zamanı`,text:`Yaklaşık ${remainingDays(med)} günlük stok kaldı (${med.remaining} ${med.unit}).`});
    if(med.reportEnd) {
      const remaining=Math.ceil((new Date(`${med.reportEnd}T12:00:00`)-new Date(`${today}T12:00:00`))/86400000);
      if(remaining<=30) reminders.push({type:'report',title:`${med.name} rapor yenilemesi`,text:remaining<0?'Rapor bitiş tarihi geçmiş. Doktorunla kontrol et.':remaining===0?'Rapor bugün sona eriyor.':`Raporun bitmesine ${remaining} gün kaldı.`});
    }
  });
  $('#reminders-list').innerHTML=reminders.length?reminders.map(item=>`<div class="reminder-item"><i class="reminder-mark ${item.type}"></i><div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.text)}</small></div></div>`).join(''):'<div class="reminder-empty"><span>✧</span><span>Şimdilik acil bir hatırlatman yok.<br>İyi gidiyorsun!</span></div>';
  $('.notification-dot').style.display=reminders.length?'block':'none';
}
function renderMedicines() {
  $('#empty-medicines').classList.toggle('show',state.medicines.length===0);
  $('#medicine-cards').innerHTML=state.medicines.map(med=>{
    const total=Math.max(1,Number(med.packages)*Number(med.unitsPerPackage));
    const percent=Math.max(0,Math.min(100,Number(med.remaining)/total*100));
    const end=finishDate(med);
    const report=med.reportEnd?`<span class="flag ${med.reportEnd<today?'expired':''}">Rapor: ${formatDate(med.reportEnd)}</span>`:'';
    return `<article class="medicine-card"><div class="medicine-card-top">${medicineAvatar(med)}<div><h3>${escapeHtml(med.name)}</h3><p>${escapeHtml(doseLabel(med))}${med.notes?` · ${escapeHtml(med.notes)}`:''}</p></div><button class="menu-button" title="İlacı düzenle" aria-label="${escapeHtml(med.name)} ilacını düzenle" data-edit="${escapeHtml(med.id)}">···</button></div><div class="medicine-details"><div class="detail-item"><small>TOPLAM ALINAN</small><strong>${med.packages} kutu · ${Number(med.packages)*Number(med.unitsPerPackage)} ${escapeHtml(med.unit)}</strong></div><div class="detail-item"><small>TAHMİNİ BİTİŞ</small><strong>${end?formatDate(end):'—'}</strong></div><div class="detail-item"><small>GÜNLÜK DOZ</small><strong>${escapeHtml(doseLabel(med))}</strong></div><div class="detail-item"><small>BİR KUTUDA</small><strong>${med.unitsPerPackage} ${escapeHtml(med.unit)}</strong></div></div><div class="stock-bar ${isLow(med)?'low':''}"><span style="width:${percent}%"></span></div><div class="stock-footer"><span>Kalan stok</span><strong>${med.remaining} ${escapeHtml(med.unit)}${isLow(med)?' · Az kaldı':''}</strong></div><div class="card-flags">${isLow(med)?'<span class="flag expired">Stok kritik</span>':'<span class="flag ok">Stok yeterli</span>'}${report}</div><div class="card-actions"><button class="status-button ${statusFor(med.id,today)==='taken'?'selected':''}" data-dose="taken" data-med="${escapeHtml(med.id)}" data-date="${today}">✓ Bugün alındı</button><button class="status-button" data-edit="${escapeHtml(med.id)}">Düzenle</button></div></article>`;
  }).join('');
}
function renderCalendar() {
  $('#month-label').textContent=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(calendarMonth);
  const year=calendarMonth.getFullYear(),month=calendarMonth.getMonth();
  const first=new Date(year,month,1), offset=(first.getDay()+6)%7, days=new Date(year,month+1,0).getDate(), prevDays=new Date(year,month,0).getDate();
  const cells=[];
  for(let i=0;i<42;i++){
    let d,other=false;
    if(i<offset){d=new Date(year,month-1,prevDays-offset+i+1);other=true}
    else if(i>=offset+days){d=new Date(year,month+1,i-offset-days+1);other=true}
    else d=new Date(year,month,i-offset+1);
    const key=dateKey(d),logs=state.logs.filter(log=>log.date===key);
    const cls=['calendar-day',other?'outside':'',key===today?'today':'',key===selectedDate?'selected':''].filter(Boolean).join(' ');
    cells.push(`<button class="${cls}" data-calendar-date="${key}"><span class="day-number">${d.getDate()}</span><span class="day-dots">${logs.map(log=>`<i class="${log.status==='deferred'?'deferred':log.status==='missed'?'missed':''}"></i>`).join('')}</span></button>`);
  }
  $('#calendar-grid').innerHTML=cells.join('');
  $('#selected-date-label').textContent=formatDate(selectedDate,{weekday:'long',day:'numeric',month:'long'});
  $('#day-list').innerHTML=renderDoseRows(state.medicines.filter(m=>m.active!==false),selectedDate);
}
function renderReports() {
  const taken=state.logs.filter(l=>l.status==='taken').length;
  $('#report-summary').innerHTML=`<article class="stat-card"><div class="stat-top"><span>Takipteki ilaç</span><span class="stat-icon mint">✚</span></div><strong>${state.medicines.length}</strong><small>aktif ilaç</small></article><article class="stat-card"><div class="stat-top"><span>Alınan doz</span><span class="stat-icon peach">✓</span></div><strong>${taken}</strong><small>kayıtlı toplam doz</small></article><article class="stat-card"><div class="stat-top"><span>Rapor tarihi</span><span class="stat-icon lilac">▤</span></div><strong>${state.medicines.filter(m=>m.reportEnd).length}</strong><small>rapor bitiş tarihi girildi</small></article>`;
  $('#report-medicines').innerHTML=state.medicines.length?state.medicines.map(m=>`<tr><td>${escapeHtml(m.name)}</td><td>${escapeHtml(doseLabel(m))}</td><td>${m.remaining} ${escapeHtml(m.unit)}</td><td>${finishDate(m)?formatDate(finishDate(m)):'—'}</td><td>${m.reportEnd?formatDate(m.reportEnd):'—'}</td></tr>`).join(''):'<tr><td colspan="5">Henüz ilaç eklenmedi.</td></tr>';
  const since=new Date();since.setDate(since.getDate()-30);const logs=state.logs.filter(log=>new Date(`${log.date}T12:00:00`)>=since).sort((a,b)=>b.date.localeCompare(a.date));
  const labels={taken:'Alındı',deferred:'Ertelendi',missed:'Atlandı'};
  $('#report-logs').innerHTML=logs.length?logs.map(log=>{const med=state.medicines.find(m=>m.id===log.medicineId);return `<tr><td>${formatDate(log.date)}</td><td>${escapeHtml(med?.name||'Silinmiş ilaç')}</td><td>${labels[log.status]||'—'}</td></tr>`}).join(''):'<tr><td colspan="3">Son 30 günde doz kaydı yok.</td></tr>';
}
function showView(name) {
  $$('.view').forEach(v=>v.classList.toggle('active',v.id===`${name}-view`));
  $$('.nav-item[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
  const titles={overview:'Günaydın, hoş geldin',medicines:'İlaçların, her şey yolunda',calendar:'Takvim ve doz geçmişi',reports:'Sağlık özetin'};
  $('#page-title').textContent=titles[name]||titles.overview;
  if(name==='calendar')renderCalendar();
  if(name==='reports')renderReports();
  window.scrollTo({top:0,behavior:'smooth'});
}
function openMedicineForm(med=null) {
  editingId=med?.id||null;
  const form=$('#medicine-form');form.reset();
  $('#dialog-title').textContent=med?'İlacı düzenle':'Yeni ilaç ekle';
  form.elements.name.value=med?.name||'';
  form.elements.unit.value=med?.unit||'tablet';
  form.elements.dailyDose.value=med?.dailyDose??1;
  form.elements.packages.value=med?.packages??1;
  form.elements.unitsPerPackage.value=med?.unitsPerPackage??30;
  form.elements.remaining.value=med?.remaining??30;
  form.elements.lowThreshold.value=med?.lowThreshold??7;
  form.elements.reportEnd.value=med?.reportEnd||'';
  form.elements.color.value=med?.color||'mint';
  form.elements.notes.value=med?.notes||'';
  updateUnitLabels();
  $('#medicine-dialog').showModal();
}
function saveMedicine(formData) {
  const med={id:editingId||crypto.randomUUID(),name:String(formData.get('name')).trim(),unit:formData.get('unit'),dailyDose:Number(formData.get('dailyDose')),packages:Number(formData.get('packages')),unitsPerPackage:Number(formData.get('unitsPerPackage')),remaining:Number(formData.get('remaining')),lowThreshold:Number(formData.get('lowThreshold')||0),reportEnd:formData.get('reportEnd')||'',color:formData.get('color'),notes:String(formData.get('notes')||'').trim(),active:true};
  if(!med.name||!Number.isFinite(med.dailyDose)||med.dailyDose<=0||med.remaining<0){showToast('Lütfen zorunlu alanları kontrol et.');return}
  if(editingId){const index=state.medicines.findIndex(m=>m.id===editingId);if(index>=0)state.medicines[index]=med;}
  else state.medicines.push(med);
  persist();render();$('#medicine-dialog').close();showToast(editingId?'İlaç bilgileri güncellendi.':'İlaç eklendi.');
}
function updateUnitLabels() {
  const unit=$('#medicine-form').elements.unit.value;
  $('#unit-suffix').textContent=`${unitNames[unit]||unit} / gün`;
  $('#package-unit-suffix').textContent=`${unitNames[unit]||unit} / kutu`;
}
function updateDose(medicineId,date,status) {
  const med=state.medicines.find(m=>m.id===medicineId);if(!med)return;
  const old=state.logs.find(l=>l.medicineId===medicineId&&l.date===date);
  if(old?.status==='taken') med.remaining=Math.min(Number(med.packages)*Number(med.unitsPerPackage),Number(med.remaining)+Number(med.dailyDose));
  if(status==='taken') med.remaining=Math.max(0,Number(med.remaining)-Number(med.dailyDose));
  state.logs=state.logs.filter(l=>!(l.medicineId===medicineId&&l.date===date));
  if(old?.status!==status)state.logs.push({medicineId,date,status});
  persist();render();
}
function exportCSV() {
  const rows=[['Tarih','İlaç','Doz','Kalan stok','Tahmini bitiş','Rapor bitişi'],...state.medicines.map(m=>[new Date().toLocaleDateString('tr-TR'),m.name,doseLabel(m),`${m.remaining} ${m.unit}`,finishDate(m)||'',m.reportEnd||'']),[],['Tarih','İlaç','Durum'],...state.logs.sort((a,b)=>b.date.localeCompare(a.date)).map(log=>[log.date,state.medicines.find(m=>m.id===log.medicineId)?.name||'Silinmiş ilaç',{taken:'Alındı',deferred:'Ertelendi',missed:'Atlandı'}[log.status]||log.status])];
  const csv='\uFEFF'+rows.map(row=>row.map(cell=>`"${String(cell??'').replaceAll('"','""')}"`).join(';')).join('\r\n');
  download(new Blob([csv],{type:'text/csv;charset=utf-8'}),`ezza-dolabi-${today}.csv`);showToast('CSV özeti indirildi.');
}
function download(blob,name) { const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
function addDraft(name,ocrText) {
  photoDrafts.push({name:name||'',unit:'tablet',dailyDose:'1',packages:'1',unitsPerPackage:'30',remaining:'30',reportEnd:'',ocrText});
  renderDrafts();
}
let photoDrafts=[];
function renderDrafts() {
  $('#photo-drafts').innerHTML=photoDrafts.map((draft,index)=>`<article class="draft-card" data-draft="${index}"><div class="draft-title"><strong>İlaç taslağı ${index+1} · Bilgileri kontrol et</strong><button type="button" data-remove-draft="${index}" aria-label="Taslağı kaldır">Kaldır</button></div><div class="draft-grid"><label>İlaç adı<input data-draft-field="name" value="${escapeHtml(draft.name)}" placeholder="İlaç adını gir"></label><label>Doz birimi<input data-draft-field="unit" value="${escapeHtml(draft.unit)}"></label><label>Günlük doz<input type="number" min=".01" step=".01" data-draft-field="dailyDose" value="${escapeHtml(draft.dailyDose)}"></label><label>Kutu adedi<input type="number" min="0" data-draft-field="packages" value="${escapeHtml(draft.packages)}"></label><label>Kutudaki miktar<input type="number" min=".01" data-draft-field="unitsPerPackage" value="${escapeHtml(draft.unitsPerPackage)}"></label><label>Kalan miktar<input type="number" min="0" data-draft-field="remaining" value="${escapeHtml(draft.remaining)}"></label></div>${draft.ocrText?`<details><summary class="ocr-text">Okunan metni incele</summary><p class="ocr-text">${escapeHtml(draft.ocrText)}</p></details>`:''}</article>`).join('');
  $('#save-drafts').disabled=photoDrafts.length===0;
}
function guessMedicineName(text) {
  const lines=text.split(/\n/).map(s=>s.trim()).filter(s=>s.length>3);
  const candidate=lines.find(line=>/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(line)&&!/(mg|mcg|ml|gün|tablet|kapsül|doz|adet|eczane|reçete|kullanım|son kullanma|lot|seri)/i.test(line));
  return candidate?candidate.slice(0,80):'';
}
async function ensureOCR() {
  if(window.Tesseract)return window.Tesseract;
  await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';script.onload=resolve;script.onerror=()=>reject(new Error('OCR kütüphanesi yüklenemedi. İnternet bağlantını kontrol et.'));document.head.appendChild(script);
  });
  return window.Tesseract;
}
async function readPhotos(files) {
  if(!files.length)return;
  $('#ocr-progress').hidden=false;$('#save-drafts').disabled=true;
  try {
    const tesseract=await ensureOCR();
    for(let i=0;i<files.length;i++){
      const file=files[i];if(!file.type.startsWith('image/'))continue;
      $('#ocr-status').textContent=`${i+1}/${files.length} fotoğraf okunuyor: ${file.name}`;
      const result=await tesseract.recognize(file,'tur+eng',{logger:message=>{if(message.status==='recognizing text')$('#ocr-status').textContent=`${i+1}/${files.length} fotoğraf okunuyor · %${Math.round((message.progress||0)*100)}`;}});
      const text=result.data.text||'';
      addDraft(guessMedicineName(text),text);
    }
    if(!photoDrafts.length)showToast('Fotoğraflardan okunabilir ilaç metni bulunamadı. Bilgileri elle ekleyebilirsin.');
  } catch(error) { console.error(error);showToast(error.message||'Fotoğraf okunamadı. Bilgileri elle girebilirsin.'); }
  finally { $('#ocr-progress').hidden=true;$('#save-drafts').disabled=photoDrafts.length===0; }
}
$$('.nav-item[data-view]').forEach(button=>button.addEventListener('click',()=>showView(button.dataset.view)));
$$('[data-open-view]').forEach(button=>button.addEventListener('click',()=>showView(button.dataset.openView)));
$('#quick-add').addEventListener('click',()=>openMedicineForm());
$('#add-medicine-button').addEventListener('click',()=>openMedicineForm());
$$('[data-open-form]').forEach(button=>button.addEventListener('click',()=>openMedicineForm()));
$('#quick-photo').addEventListener('click',()=>{$('#photo-dialog').showModal()});
$('#quick-report').addEventListener('click',()=>showView('reports'));
$('#medicine-form').addEventListener('submit',event=>{event.preventDefault();saveMedicine(new FormData(event.currentTarget));});
$('#medicine-form').elements.unit.addEventListener('change',updateUnitLabels);
$$('.close-dialog').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
document.addEventListener('click',event=>{
  const dose=event.target.closest('[data-dose]');if(dose)updateDose(dose.dataset.med,dose.dataset.date,dose.dataset.dose);
  const edit=event.target.closest('[data-edit]');if(edit){const med=state.medicines.find(m=>m.id===edit.dataset.edit);if(med)openMedicineForm(med);}
  const day=event.target.closest('[data-calendar-date]');if(day){selectedDate=day.dataset.calendarDate;renderCalendar();}
  const remove=event.target.closest('[data-remove-draft]');if(remove){photoDrafts.splice(Number(remove.dataset.removeDraft),1);renderDrafts();}
});
$('#month-prev').addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);renderCalendar()});
$('#month-next').addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);renderCalendar()});
$('#export-csv').addEventListener('click',exportCSV);
$('#export-pdf').addEventListener('click',()=>{showView('reports');window.print()});
$('#notification-button').addEventListener('click',()=>{showView('overview');$('#reminders-list').scrollIntoView({behavior:'smooth',block:'center'})});
$('#photo-input').addEventListener('change',event=>readPhotos([...event.target.files]));
$('#upload-area').addEventListener('click',event=>{if(event.target.id!=='photo-input')$('#photo-input').click()});
$('#upload-area').addEventListener('dragover',event=>{event.preventDefault();event.currentTarget.classList.add('dragging')});
$('#upload-area').addEventListener('dragleave',event=>event.currentTarget.classList.remove('dragging'));
$('#upload-area').addEventListener('drop',event=>{event.preventDefault();event.currentTarget.classList.remove('dragging');readPhotos([...event.dataTransfer.files])});
$('#save-drafts').addEventListener('click',()=>{
  let added=0;
  for(const draft of photoDrafts){
    const name=draft.name.trim(),dailyDose=Number(draft.dailyDose),packages=Number(draft.packages),unitsPerPackage=Number(draft.unitsPerPackage),remaining=Number(draft.remaining);
    if(!name||dailyDose<=0||packages<0||unitsPerPackage<=0||remaining<0){showToast('Her taslakta ilaç adı ve miktarları geçerli olmalı.');return}
    state.medicines.push({id:crypto.randomUUID(),name,unit:unitNames[draft.unit]?draft.unit:'tablet',dailyDose,packages,unitsPerPackage,remaining,lowThreshold:7,reportEnd:draft.reportEnd||'',color:['mint','peach','lilac','yellow','blue'][added%5],notes:'',active:true});
    added++;
  }
  if(added){persist();render();photoDrafts=[];renderDrafts();$('#photo-dialog').close();showView('medicines');showToast(`${added} ilaç taslağı onaylanıp eklendi.`)}
});
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('#install-button').hidden=false;});
$('#install-button').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('#install-button').hidden=true});
if('serviceWorker' in navigator && location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(error=>console.error('Çevrimdışı destek başlatılamadı.',error));
render();
