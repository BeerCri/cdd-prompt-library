/* =====================================================================
 * tools/baseline.js
 * ---------------------------------------------------------------------
 * เก็บ "ลายนิ้วมือ" ของ prompt ทุกใบในเวอร์ชันปัจจุบัน ก่อนแยกไฟล์ index.html
 * เพื่อใช้พิสูจน์หลัง refactor ว่า output ไม่เปลี่ยนแม้แต่ตัวอักษรเดียว
 *
 * วิธีใช้ : เปิด index.html ในเบราว์เซอร์ > DevTools (F12) > Console
 *           วางไฟล์นี้ทั้งหมด > Enter
 *           ผลลัพธ์ JSON จะถูกคัดลอกเข้าคลิปบอร์ดอัตโนมัติ
 *
 * ไม่แก้ไข index.html และไม่พึ่ง DOM
 *   - เรียก assemble() ตรง ๆ
 *   - อ่าน/เขียน localStorage ชั่วคราวเพื่อตรึงค่าตั้งค่าให้คงที่ แล้วคืนค่าเดิมเสมอ
 * ===================================================================== */
(async function baseline(){
  'use strict';

  /* ---------------------------------------------------------------
   * ตัวเลือก — แก้ได้ถ้าต้องการเก็บ baseline ชุดอื่นเพิ่ม
   * ค่าเริ่มต้นจำลอง "สภาพที่ผู้ใช้เห็นทันทีหลังกดเลือก template"
   * ให้ตรงกับที่ pick() และ render() ใน index.html ทำจริง
   * --------------------------------------------------------------- */
  var CONFIG = {
    mask: true,           // OPTS.mask  — ปิดบังข้อมูลส่วนบุคคล (ค่าเริ่มต้นของแอป)
    outIndex: 0,          // OPTS.out   — ดัชนีใน OUT_MODES
    freeText: 'TEST_freeform_input',
    // ค่าตั้งค่าหน่วยงานแบบตรึง ทำให้ผลเท่ากันทุกเครื่องทุกเบราว์เซอร์
    settingsPrefix: 'CFG_',
    fieldPrefix: 'TEST_'
  };

  /* --------------------------- ตรวจสภาพแวดล้อม --------------------------- */
  var missing = [];
  function need(name, val){ if (typeof val === 'undefined') missing.push(name); }
  try { need('TEMPLATES', TEMPLATES); } catch(e){ missing.push('TEMPLATES'); }
  try { need('assemble', assemble); }   catch(e){ missing.push('assemble'); }
  try { need('PS', PS); }               catch(e){ missing.push('PS'); }
  try { need('OPTS', OPTS); }           catch(e){ missing.push('OPTS'); }
  try { need('DOCKIND', DOCKIND); }     catch(e){ missing.push('DOCKIND'); }
  try { need('CURBEHALF', CURBEHALF); } catch(e){ missing.push('CURBEHALF'); }
  try { need('behalfOf', behalfOf); }   catch(e){ missing.push('behalfOf'); }
  try { need('DEFAULTS', DEFAULTS); }   catch(e){ missing.push('DEFAULTS'); }
  try { need('SKEY', SKEY); }           catch(e){ missing.push('SKEY'); }
  try { need('OUT_MODES', OUT_MODES); } catch(e){ missing.push('OUT_MODES'); }

  if (missing.length){
    console.error('❌ ไม่พบตัวแปรที่ต้องใช้: ' + missing.join(', ') +
      '\nตรวจว่าเปิดหน้า index.html และวางสคริปต์นี้ในแท็บ Console ของหน้านั้นจริง ๆ');
    return;
  }
  if (!(window.crypto && window.crypto.subtle)){
    console.error('❌ เบราว์เซอร์ไม่เปิดให้ใช้ crypto.subtle ในหน้านี้\n' +
      'crypto.subtle ใช้ได้เฉพาะ secure context — ให้เปิดผ่าน https:// หรือ http://localhost แทนการเปิดไฟล์ด้วย file://');
    return;
  }

  /* --------------------------- ตัวช่วย --------------------------- */
  async function sha256(str){
    var buf  = new TextEncoder().encode(str);
    var hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
                .map(function(b){ return b.toString(16).padStart(2, '0'); })
                .join('');
  }

  /* ค่าตั้งค่าหน่วยงานแบบตรึง: ครอบทุก key ใน DEFAULTS
     ทำให้ผลลัพธ์ไม่ขึ้นกับค่าที่ผู้ใช้แต่ละคนกรอกไว้ในเครื่อง */
  function fixedSettings(){
    var o = {};
    Object.keys(DEFAULTS).forEach(function(k){ o[k] = CONFIG.settingsPrefix + k; });
    return o;
  }

  /* ค่าทดสอบในฟอร์ม: deterministic ทุกช่อง
     - ช่อง select ใช้ตัวเลือกแรก เพื่อให้เดินเข้า branch เดียวกับที่แอปใช้จริง
       (ถ้าใส่ "TEST_xxx" ค่าจะไม่ตรงตัวเลือกใด ๆ แล้วตกไป branch ปริยายเสมอ)
     - ช่องอื่นใช้ prefix + ชื่อ key */
  function fillFields(t){
    var v = {};
    (t.fields || []).forEach(function(f){
      v[f.k] = (f.t === 'select' && f.o && f.o.length) ? f.o[0] : (CONFIG.fieldPrefix + f.k);
    });
    return v;
  }

  /* --------------------------- เก็บสถานะเดิมไว้คืน --------------------------- */
  var saved = {
    settings : localStorage.getItem(SKEY),
    mask     : OPTS.mask,
    out      : OPTS.out,
    dockind  : DOCKIND,
    behalf   : CURBEHALF
  };

  var results = [];
  var raw     = {};

  try {
    localStorage.setItem(SKEY, JSON.stringify(fixedSettings()));
    OPTS.mask = CONFIG.mask;
    OPTS.out  = OUT_MODES[CONFIG.outIndex];

    for (var i = 0; i < TEMPLATES.length; i++){
      var t = TEMPLATES[i];
      var v = fillFields(t);

      for (var m = 0; m < 2; m++){
        var isFree = (m === 1);
        var mode   = isFree ? 'free' : 'form';

        /* จำลองสิ่งที่ pick() และ render() ตั้งค่าไว้ก่อนเรียก assemble() */
        DOCKIND   = (t.doctype === 'internal') ? 'internal' : 'external';
        CURBEHALF = isFree ? (t.freeBehalf || 'province') : behalfOf(v);

        var out = assemble(t, isFree, v, CONFIG.freeText, PS());

        results.push({
          templateId : t.name,
          mode       : mode,
          length     : out.length,
          sha256     : await sha256(out)
        });
        raw[t.name + '|' + mode] = out;
      }
    }
  } catch (err){
    console.error('❌ เกิดข้อผิดพลาดระหว่างเก็บ baseline:', err);
    return;
  } finally {
    /* คืนสถานะเดิมทุกกรณี แม้เกิด error */
    if (saved.settings === null) localStorage.removeItem(SKEY);
    else localStorage.setItem(SKEY, saved.settings);
    OPTS.mask = saved.mask;
    OPTS.out  = saved.out;
    DOCKIND   = saved.dockind;
    CURBEHALF = saved.behalf;
  }

  /* เรียงให้คงที่ ไม่ขึ้นกับลำดับใน TEMPLATES เพื่อให้ diff อ่านง่าย */
  results.sort(function(a, b){
    return a.templateId === b.templateId
      ? a.mode.localeCompare(b.mode)
      : a.templateId.localeCompare(b.templateId, 'th');
  });

  /* --------------------------- รายงาน --------------------------- */
  var json = JSON.stringify(results, null, 2);
  window.__BASELINE_RAW__  = raw;      // เก็บ output ดิบไว้เทียบตอนหา diff
  window.__BASELINE_JSON__ = json;

  console.log('%c✅ เก็บ baseline สำเร็จ ' + results.length + ' รายการ',
              'color:#1E7A46;font-weight:bold;font-size:14px');
  console.table(results);
  console.log('รวมความยาว output ทั้งหมด: ' +
              results.reduce(function(s, r){ return s + r.length; }, 0).toLocaleString('th-TH') + ' ตัวอักษร');
  console.log('sha256 ซ้ำกัน: ' +
              (results.length - new Set(results.map(function(r){ return r.sha256; })).size) + ' คู่');
  console.log('output ดิบเก็บไว้ที่ window.__BASELINE_RAW__ (ใช้เทียบตอน output ไม่ตรง)');

  try {
    copy(json);
    console.log('%c📋 คัดลอก JSON เข้าคลิปบอร์ดแล้ว — วางลงไฟล์ tools/baseline-before.json ได้เลย',
                'color:#C7451A;font-weight:bold');
  } catch (e){
    console.warn('copy() ใช้ได้เฉพาะใน DevTools Console — คัดลอกจาก window.__BASELINE_JSON__ แทน');
    console.log(json);
  }
})();
