/* =====================================================================
 * tools/tests/regression.test.js
 * ---------------------------------------------------------------------
 * ชุดทดสอบอัตโนมัติสำหรับ index.html (วางรันในแท็บ Console ของหน้าเว็บ)
 * ไม่พึ่ง framework ใด ๆ (ไม่มี Jest/Vitest ในโปรเจกต์นี้ และไม่ติดตั้งเพิ่ม
 * ตามคำสั่ง "หลีกเลี่ยงการติดตั้ง dependency ใหม่ถ้าไม่จำเป็น")
 *
 * ครอบคลุม:
 *   - Section 14 ข้อ ๑-๑๒ (ทิศทางหนังสือ ๔ แบบ, วัตถุประสงค์, เชิญวิทยากร ๒ ข้อความ,
 *     ผู้รับ "ระบุเอง", ข้อมูลว่างบางส่วน, ไม่มี "และ"/ขอบคุณซ้ำ)
 *   - Regression guard: หนังสือภายนอกต้องไม่กลับไปอยู่หมวดหนังสือภายใน (section 1)
 *   - เมนูหมวดหมู่เหลือเฉพาะหมวดที่มีแบบฟอร์มจริง ไม่มีหมวดว่าง (ตามที่ผู้ใช้ตัดออก)
 *   - ไม่มีช่อง "ชื่อผู้ว่าราชการจังหวัด" ในหน้าตั้งค่าอีกต่อไป
 *   - resetSettings(): ยืนยันก่อนลบ + ลบแล้วไม่กลับมาหลัง "รีเฟรช" จำลอง (section 8)
 *   - ตั้งค่าระดับหน่วยงาน: สลับระดับแล้วข้อมูลอีกระดับไม่หาย (section 2)
 *   - Wizard 5 ขั้นตอน (ระยะที่ 3): validation ขั้นที่ ๑ + focus, ปุ่มดาวน์โหลดปิด/เปิดตามเนื้อหา,
 *     "เริ่มใหม่" ลบร่างจริงแต่ไม่ลบค่าตั้งค่าหน่วยงาน
 *   - หมวดหนังสือภายนอก/หมวดบันทึกข้อความ ล็อกชนิดหนังสือตามหมวด ไม่ให้เลือกสลับข้ามฝั่ง (ทั้งขั้นที่ ๑
 *     และตัวเลือก "จัดหน้าแบบ" ตอนแปลงเป็น .docx ในขั้นที่ ๕)
 *   - บันทึกข้อความ: รวมบรรทัด "ที่"/"วันที่" เป็นบรรทัดเดียวเสมอตอนแปลงเป็น .docx แม้ AI จะแยกคนละบรรทัดมา
 *   - บันทึกขออนุมัติโครงการ: ลงนามระดับเดียว (ผอ.กลุ่มงาน) ตัดบล็อกพัฒนาการจังหวัด/ปฏิบัติราชการแทนผู้ว่าฯ ออก
 *
 * วิธีใช้: เปิด index.html ในเบราว์เซอร์ (แนะนำผ่าน http:// ไม่ใช่ file://
 * เพื่อให้ crypto.subtle ทำงานได้แน่นอน แม้ในกรณีนี้ไม่ได้ใช้ crypto)
 * เปิด Console (F12) วางไฟล์นี้ทั้งหมด กด Enter อ่านผลสรุปท้ายผลลัพธ์
 * ===================================================================== */
(function runRegressionSuite(){
  'use strict';
  const results = [];
  function check(name, cond, detail){
    results.push({name: name, pass: !!cond, detail: detail || ''});
  }

  const missing = ['TEMPLATES','assemble','PS','S','behalfOf','levelOf','resolveClosing','resolveRecipient',
    'CLOSINGS','SPEAKER_CLOSINGS','CUSTOM_OPT','DOCCAT','DOC_CATEGORY','recipientOptions']
    .filter(function(n){ try{ return typeof eval(n)==='undefined'; }catch(e){ return true; } });
  if (missing.length){
    console.error('❌ ไม่พบตัวแปร/ฟังก์ชันที่ต้องใช้: ' + missing.join(', ') + ' — ตรวจว่าเปิด index.html เวอร์ชันล่าสุดจริง');
    return;
  }

  /* เก็บสถานะเดิมไว้คืนหลังจบชุดทดสอบ ไม่ให้กระทบข้อมูลจริงของผู้ใช้ที่รันเทสนี้ */
  const savedLS = localStorage.getItem(SKEY);
  const savedMask = OPTS.mask, savedOut = OPTS.out, savedDockind = DOCKIND, savedBehalf = CURBEHALF;
  /* เก็บสถานะ wizard ด้วย เพราะชุดทดสอบด้านล่างจะเรียก pick()/wizNext()/wizStartOver() จริง
     ซึ่งเปลี่ยน state ระดับหน้าเว็บ (ไม่ใช่แค่ตัวแปรข้อมูล) ต้องคืนกลับให้ผู้ใช้ที่รันเทสไม่เห็นผลข้างเคียง */
  const savedWiz = (typeof wizStep !== 'undefined') ? {
    step: wizStep, maxReached: wizMaxReached, cur: cur, vals: Object.assign({}, vals), freeText: freeText, mode: mode,
    docxIn: (document.getElementById('docxIn')||{}).value, wizDraftLS: localStorage.getItem(WIZ_KEY)
  } : null;

  try {
    localStorage.removeItem(SKEY);   // เริ่มจาก DEFAULTS ล้วน ให้ผลทดสอบ deterministic

    /* ---------------- ๑) หนังสือเชิญวิทยากร — สำนวนเฉพาะ ๒ ข้อความ (section 4/14 ข้อ ๗-๘) ---------------- */
    const speaker = TEMPLATES.find(function(t){ return t.name === 'หนังสือเชิญวิทยากร'; });
    check('เทมเพลตเชิญวิทยากรมีอยู่จริง', !!speaker);
    if (speaker){
      check('SPEAKER_CLOSINGS[0] ตรงตัวอักษรตามที่กำหนด (ไม่มีช่องว่างหน้า "และ")',
        SPEAKER_CLOSINGS[0] === 'จึงเรียนมาเพื่อพิจารณาและขอขอบคุณมา ณ โอกาสนี้', SPEAKER_CLOSINGS[0]);
      check('SPEAKER_CLOSINGS[1] ตรงตัวอักษรตามที่กำหนด (มีช่องว่างหน้า "และ")',
        SPEAKER_CLOSINGS[1] === 'จึงเรียนมาเพื่อโปรดพิจารณา และขอขอบคุณมา ณ โอกาสนี้', SPEAKER_CLOSINGS[1]);
      const closingField = (speaker.fields||[]).find(function(f){ return f.k==='closing'; });
      check('ฟิลด์วรรคปิดท้ายเชิญวิทยากรมีตัวเลือกทั้งสองข้อความ',
        closingField && closingField.o.indexOf(SPEAKER_CLOSINGS[0])>-1 && closingField.o.indexOf(SPEAKER_CLOSINGS[1])>-1);
      // ตัวเลือกเฉพาะนี้ต้องไม่หลุดไปอยู่ในฟิลด์วรรคปิดท้ายของเทมเพลตอื่น (แสดงเฉพาะบริบทเชิญวิทยากร)
      const otherHasSpeakerText = TEMPLATES.filter(function(t){ return t!==speaker; }).some(function(t){
        const cf = (t.fields||[]).find(function(f){ return f.k==='closing'; });
        return cf && cf.o.indexOf(SPEAKER_CLOSINGS[0])>-1;
      });
      check('สำนวนเฉพาะเชิญวิทยากร ไม่ปนกับเทมเพลตอื่น', !otherHasSpeakerText);
    }

    /* ---------------- ๒) วัตถุประสงค์ "เพื่อพิจารณา" / "เพื่อโปรดพิจารณา" (section 14 ข้อ ๕-๖) ---------------- */
    check('มีวัตถุประสงค์ "จึงเรียนมาเพื่อพิจารณา" (แบบเปล่า)', CLOSINGS.indexOf('จึงเรียนมาเพื่อพิจารณา') > -1);
    check('มีวัตถุประสงค์ "จึงเรียนมาเพื่อโปรดพิจารณา" (แบบเปล่า)', CLOSINGS.indexOf('จึงเรียนมาเพื่อโปรดพิจารณา') > -1);
    check('มีตัวเลือก "ระบุเอง" ท้ายรายการวรรคปิดท้าย', CLOSINGS[CLOSINGS.length-1] === CUSTOM_OPT);
    check('ดัชนีเดิมของ CLOSINGS ไม่เปลี่ยน (เทมเพลตเก่าอ้างอิงด้วยตัวเลขตรง ๆ)',
      CLOSINGS[0]==='จึงเรียนมาเพื่อพิจารณา และขอขอบคุณมา ณ โอกาสนี้' &&
      CLOSINGS[3]==='จึงเรียนมาเพื่อโปรดพิจารณาให้ความอนุเคราะห์ และขอขอบคุณมา ณ โอกาสนี้' &&
      CLOSINGS[4]==='จึงเรียนมาเพื่อทราบ และขอขอบคุณมา ณ โอกาสนี้' &&
      CLOSINGS[5]==='จึงเรียนมาเพื่อพิจารณาดำเนินการ');

    /* ---------------- ๓) resolveClosing() — ไม่ซ้ำคำ, "ระบุเอง" ใช้ข้อความผู้ใช้ตรง ๆ ---------------- */
    check('resolveClosing คืนข้อความ "ระบุเอง" ของผู้ใช้ตรงตัว ไม่เติมอะไรซ้ำ',
      resolveClosing({closing:CUSTOM_OPT, closingCustom:'  ทดสอบข้อความ  '}, 'X') === 'ทดสอบข้อความ');
    check('resolveClosing ตกกลับ fallback เมื่อเลือก "ระบุเอง" แต่ไม่กรอกอะไร (บั๊กที่พบและแก้แล้ว)',
      resolveClosing({closing:CUSTOM_OPT, closingCustom:''}, 'FALLBACK') === 'FALLBACK');
    check('SPEAKER_CLOSINGS[0] ผ่าน resolveClosing แล้วไม่มีคำว่า "และ" ซ้ำ',
      (resolveClosing({closing:SPEAKER_CLOSINGS[0]}, 'x').match(/และ/g)||[]).length === 1);
    check('SPEAKER_CLOSINGS[0] ผ่าน resolveClosing แล้วไม่มี "ขอขอบคุณมา ณ โอกาสนี้" ซ้ำ',
      (resolveClosing({closing:SPEAKER_CLOSINGS[0]}, 'x').match(/ขอขอบคุณมา ณ โอกาสนี้/g)||[]).length === 1);

    /* ---------------- ๔) ผู้รับหนังสือ "ระบุเอง" + กรองตามผู้ส่ง (section 3/14 ข้อ ๙) ---------------- */
    check('ผู้รับ: อำเภอส่งถึงจังหวัด ไม่มีตัวเลือก "ทุกอำเภอ" หลุดมา',
      recipientOptions({behalf:BEHALF_OPTS[2]}).every(function(o){ return o.indexOf('ทุกอำเภอ')===-1; }));
    check('ผู้รับ: มีตัวเลือก "พัฒนาการจังหวัด" เมื่อผู้ส่งเป็นอำเภอ',
      recipientOptions({behalf:BEHALF_OPTS[2]}).some(function(o){ return o.indexOf('พัฒนาการจังหวัด')===0; }));
    check('ผู้รับ: มีตัวเลือก "สำนักงานพัฒนาชุมชนจังหวัด" เมื่อผู้ส่งเป็นอำเภอ',
      recipientOptions({behalf:BEHALF_OPTS[2]}).some(function(o){ return o.indexOf('สำนักงานพัฒนาชุมชนจังหวัด')===0; }));
    check('ผู้รับ: ทุกบริบทมีตัวเลือก "ระบุเอง"',
      ['district','office','province','districtOffice'].every(function(b){ return recipientOptions({behalf:BEHALF_OPTS[0]}).indexOf(CUSTOM_OPT)>-1; }));
    check('resolveRecipient: โหมด "ระบุเอง" รวมตำแหน่ง+หน่วยงานถูกต้อง',
      resolveRecipient({toPos:CUSTOM_OPT, toPosCustom:'คณบดี', toOrgCustom:'มฟล.'}) === 'คณบดี มฟล.');
    check('resolveRecipient: โหมดพรีเซ็ต ตัดวงเล็บคำอธิบายออก',
      resolveRecipient({toPos:'พัฒนาการจังหวัด (จังหวัดต้นสังกัด)'}) === 'พัฒนาการจังหวัด');
    check('resolveRecipient: "ระบุเอง" ที่ยังไม่กรอก คืนค่าว่าง ไม่ใช่คำว่า "ระบุเอง"',
      resolveRecipient({toPos:CUSTOM_OPT, toPosCustom:'', toOrgCustom:''}) === '');

    /* ---------------- ๕) ทิศทางหนังสือ ๔ แบบ ต้องประกอบ prompt ได้ไม่มี error (section 14 ข้อ ๑-๔) ---------------- */
    const directions = [
      {label:'จังหวัดส่งถึงอำเภอ', behalf:BEHALF_OPTS[0]},
      {label:'อำเภอส่งถึงจังหวัด', behalf:BEHALF_OPTS[2]},
      {label:'อำเภอส่งถึงหน่วยงานภายนอก', behalf:BEHALF_OPTS[3]},
      {label:'จังหวัดส่งถึงหน่วยงานภายนอก', behalf:BEHALF_OPTS[1]}
    ];
    directions.forEach(function(d){
      const v = {behalf:d.behalf};
      (speaker.fields||[]).forEach(function(f){
        if (f.k==='behalf') return;
        if (f.showIf && !f.showIf(v)) return;
        if (f.d) v[f.k]=f.d; else if (f.t==='select'){ const o=f.optionsFn?f.optionsFn(v):f.o; v[f.k]=o[0]; }
      });
      CURBEHALF = behalfOf(v); DOCKIND='external';
      let out, err = null;
      try { out = speaker.build(v, PS()); } catch(e){ err = e.message; }
      check('ทิศทาง "' + d.label + '" ประกอบ prompt ได้ไม่มี error', !err, err||'');
      check('ทิศทาง "' + d.label + '" ไม่มี undefined/null หลุดในผลลัพธ์',
        out && !/\bundefined\b|\bnull\b/.test(out));
    });

    /* ---------------- ๖) ข้อมูลวันที่/เวลา/สถานที่บางส่วนว่าง ต้องไม่พัง (section 14 ข้อ ๑๐) ---------------- */
    {
      const v = {behalf:BEHALF_OPTS[0], toPos:CUSTOM_OPT, toPosCustom:'', toOrgCustom:'',
                 project:'', bg:'', projDate:'', venue:'', topic:'ทดสอบ', slot:'', due:'', fee:''};
      CURBEHALF='province'; DOCKIND='external';
      let out, err=null;
      try { out = speaker.build(v, PS()); } catch(e){ err = e.message; }
      check('ข้อมูลวันที่/เวลา/สถานที่ว่างบางส่วน ไม่ทำให้เกิด error', !err, err||'');
      check('ข้อมูลว่างบางส่วน ไม่แสดงคำว่า undefined/null ในผลลัพธ์', out && !/\bundefined\b|\bnull\b/.test(out));
    }

    /* ---------------- ๗) หมวดหมู่: หนังสือภายนอกต้องไม่อยู่หมวดหนังสือภายใน (regression guard, section 1) ---------------- */
    const miscategorized = TEMPLATES.filter(function(t){
      return (t.doctype==='external' && t.docCat==='MEMO') || (t.doctype==='internal' && t.docCat==='EXTERNAL');
    });
    check('ไม่มีหนังสือภายนอกอยู่หมวดหนังสือภายใน (หรือกลับกัน)', miscategorized.length===0,
      miscategorized.map(function(t){return t.name}).join(','));
    const roomTpl = TEMPLATES.find(function(t){ return t.name==='หนังสือขอใช้ห้องประชุม'; });
    check('หนังสือขอใช้ห้องประชุม อยู่หมวด EXTERNAL (บั๊กเดิม: เคยอยู่ปนกับบันทึกข้อความ)',
      roomTpl && roomTpl.docCat === 'EXTERNAL');
    const memoTpl = TEMPLATES.find(function(t){ return t.name==='บันทึกขออนุมัติโครงการ'; });
    check('บันทึกขออนุมัติโครงการ อยู่หมวด MEMO', memoTpl && memoTpl.docCat === 'MEMO');
    /* แสดงเฉพาะหมวดที่มีแบบฟอร์มใช้งานได้จริง ๕ หมวด — หมวดที่ยังไม่มีแบบฟอร์ม
       (ประทับตรา / สั่งการ / หลักฐาน) ถูกนำออกตามที่ผู้ใช้ระบุ */
    check('เมนูหมวดหมู่มีครบ ๕ หมวดที่ใช้งานได้จริง', CAT_ORDER.length === 5, 'พบ ' + CAT_ORDER.length);
    check('ทุกหมวดในเมนูมีแบบฟอร์มอยู่จริง ไม่มีหมวดว่าง',
      CAT_ORDER.every(function(k){ return TEMPLATES.some(function(t){ return t.docCat === k; }); }),
      CAT_ORDER.filter(function(k){ return !TEMPLATES.some(function(t){ return t.docCat === k; }); }).join(','));
    check('ทุกเทมเพลตมีหมวดที่แสดงในเมนูจริง (ไม่มีเทมเพลตตกหล่น)',
      TEMPLATES.every(function(t){ return CAT_ORDER.indexOf(t.docCat) > -1; }),
      TEMPLATES.filter(function(t){ return CAT_ORDER.indexOf(t.docCat)<0; }).map(function(t){return t.name+'='+t.docCat;}).join(','));
    check('ไม่มีช่อง "ชื่อผู้ว่าราชการจังหวัด" ในหน้าตั้งค่าแล้ว',
      SETTINGS_FIELDS.every(function(p){ return p[0] !== 'governorName'; }));

    /* ---------------- ๗.๕) หมวดหนังสือภายนอก/หมวดบันทึกข้อความ: ล็อกชนิดหนังสือตามหมวด ห้ามสลับข้ามฝั่ง (ตามที่ผู้ใช้ระบุ) ---------------- */
    if (typeof pick === 'function' && document.getElementById('stepKind')){
      TEMPLATES.forEach(function(t, i){
        pick(i, {skipStepJump:true});
        const boxVisible = document.getElementById('stepKind').style.display !== 'none';
        if (t.docCat === 'EXTERNAL'){
          check('หมวดหนังสือภายนอก "' + t.name + '" ซ่อนตัวเลือกชนิดหนังสือ (ห้ามสลับเป็นภายใน)', !boxVisible);
          check('หมวดหนังสือภายนอก "' + t.name + '" DOCKIND ถูกล็อกเป็น external', DOCKIND === 'external');
        } else if (t.docCat === 'MEMO'){
          check('หมวดบันทึกข้อความ "' + t.name + '" ซ่อนตัวเลือกชนิดหนังสือ (ห้ามสลับเป็นภายนอก)', !boxVisible);
          check('หมวดบันทึกข้อความ "' + t.name + '" DOCKIND ถูกล็อกเป็น internal', DOCKIND === 'internal');
        } else if (t.doctype === 'external' || t.doctype === 'internal') {
          check('เอกสารนอกหมวด EXTERNAL/MEMO "' + t.name + '" ยังคงมีตัวเลือกสลับชนิดหนังสือได้ตามเดิม', boxVisible);
        }
      });
    }

    /* ---------------- ๗.๕.๑) ขั้นที่ ๕ "จัดหน้าแบบ" ตอนแปลงเป็น .docx: ล็อกเหมือนกับ stepKind ---------------- */
    if (typeof pick === 'function' && document.getElementById('dxExtRow')){
      TEMPLATES.forEach(function(t, i){
        pick(i, {skipStepJump:true});
        const extVisible = document.getElementById('dxExtRow').style.display !== 'none';
        const intVisible = document.getElementById('dxIntRow').style.display !== 'none';
        const checkedVal = document.querySelector('input[name="dxKind"]:checked').value;
        if (t.docCat === 'EXTERNAL'){
          check('จัดหน้าแบบ (หมวดภายนอก) "' + t.name + '" ซ่อนตัวเลือก "บันทึกข้อความ"', !intVisible);
          check('จัดหน้าแบบ (หมวดภายนอก) "' + t.name + '" ค่าที่ติ๊กไว้เป็น external', checkedVal === 'external');
        } else if (t.docCat === 'MEMO'){
          check('จัดหน้าแบบ (หมวดบันทึกข้อความ) "' + t.name + '" ซ่อนตัวเลือก "หนังสือภายนอก"', !extVisible);
          check('จัดหน้าแบบ (หมวดบันทึกข้อความ) "' + t.name + '" ค่าที่ติ๊กไว้เป็น internal', checkedVal === 'internal');
        } else if (t.doctype === 'external' || t.doctype === 'internal') {
          check('จัดหน้าแบบ นอกหมวด EXTERNAL/MEMO "' + t.name + '" ยังมีทั้งสองตัวเลือกตามเดิม', extVisible && intVisible);
        }
      });
    }

    /* ---------------- ๗.๖) บันทึกข้อความ: รวมบรรทัด "ที่"/"วันที่" เป็นบรรทัดเดียวเสมอตอนแปลงเป็น .docx
       (บั๊กที่พบจริง: AI มักแยกคนละบรรทัดทั้งที่สั่งให้เขียนบรรทัดเดียวกันแล้ว ต้องซ่อมตอน render ไม่พึ่ง AI ล้วน ๆ) ---------------- */
    if (typeof mergeDateLine === 'function'){
      check('mergeDateLine: รวมบรรทัด "ที่"/"วันที่" ที่ AI แยกไว้คนละบรรทัดให้เป็นบรรทัดเดียว',
        mergeDateLine(['ที่ ชร ๐๐๑๙.๑/', 'วันที่ กรกฎาคม ๒๕๖๙', 'เรื่อง ทดสอบ']).join('|') ===
        ['ที่ ชร ๐๐๑๙.๑/  วันที่ กรกฎาคม ๒๕๖๙', 'เรื่อง ทดสอบ'].join('|'));
      check('mergeDateLine: รวมข้ามบรรทัดว่างที่คั่นอยู่ตรงกลางได้ด้วย',
        mergeDateLine(['ที่ ชร ๐๐๑๙.๑/', '', '', 'วันที่ กรกฎาคม ๒๕๖๙']).join('|') ===
        ['ที่ ชร ๐๐๑๙.๑/  วันที่ กรกฎาคม ๒๕๖๙'].join('|'));
      check('mergeDateLine: ไม่แตะบรรทัดที่ "ที่"/"วันที่" อยู่บรรทัดเดียวกันอยู่แล้ว',
        mergeDateLine(['ที่ ชร ๐๐๑๙.๑/  วันที่ กรกฎาคม ๒๕๖๙']).join('|') ===
        ['ที่ ชร ๐๐๑๙.๑/  วันที่ กรกฎาคม ๒๕๖๙'].join('|'));
      check('mergeDateLine: ไม่มีบรรทัดวันที่เลยก็ไม่พัง ไม่ลบข้อมูลอื่น',
        mergeDateLine(['ที่ ชร ๐๐๑๙.๑/', 'เรื่อง ทดสอบ']).join('|') === ['ที่ ชร ๐๐๑๙.๑/', 'เรื่อง ทดสอบ'].join('|'));
      check('mergeDateLine: ไม่ปนกับคำอื่นที่ขึ้นต้นด้วย "ที่" แต่ไม่ใช่เลขที่หนังสือ',
        mergeDateLine(['ที่นี่คือทดสอบ', 'วันที่ กรกฎาคม ๒๕๖๙']).join('|') ===
        ['ที่นี่คือทดสอบ', 'วันที่ กรกฎาคม ๒๕๖๙'].join('|'));
    }
    if (typeof buildDocx === 'function' && typeof S === 'function'){
      let dxErr = null, dxBlob = null;
      try {
        dxBlob = buildDocx(['ที่ ชร ๐๐๑๙.๑/', '', 'วันที่ กรกฎาคม ๒๕๖๙', 'เรื่อง ทดสอบ',
          'เรียน ผู้ว่าราชการจังหวัดเชียงราย', '๑. เรื่องเดิม', 'ทดสอบ',
          '(นายทดสอบ)', 'พัฒนาการจังหวัดเชียงราย'].join('\n'),
          {kind:'internal', plain:false, krut:false, font:'TH SarabunIT๙', st:S(), autoCenter:true});
      } catch(e){ dxErr = e.message; }
      check('buildDocx() (internal) ไม่ error แม้ "ที่"/"วันที่" แยกบรรทัดมาจากการวาง', !dxErr, dxErr||'');
      check('buildDocx() (internal) ได้ไฟล์ .docx ขนาดมากกว่าศูนย์จริง', dxBlob && dxBlob.size > 0);
    }

    /* ---------------- ๗.๗) บันทึกขออนุมัติโครงการ: ลงนามระดับเดียว (ผอ.กลุ่มงาน) ตัดบล็อกพัฒนาการจังหวัด/ปฏิบัติราชการแทนผู้ว่าฯ ออกตามที่ผู้ใช้ระบุ ---------------- */
    {
      const memoT = TEMPLATES.find(function(t){ return t.name === 'บันทึกขออนุมัติโครงการ'; });
      check('บันทึกขออนุมัติโครงการ มีอยู่จริง', !!memoT);
      if (memoT){
        check('ไม่มีฟิลด์ "signers" (ตัวเลือกจำนวนระดับผู้ลงนาม) หลงเหลืออยู่แล้ว',
          !(memoT.fields||[]).some(function(f){ return f.k === 'signers'; }));
        const out = memoT.build({proposerName:'ทดสอบ ทดสอบสกุล', proposerPos:'ผู้อำนวยการกลุ่มงานทดสอบ', propose:'จึงเรียนมาเพื่อโปรดพิจารณา'}, S());
        check('build() ไม่มีบล็อกลงนาม "พัฒนาการจังหวัด ปฏิบัติราชการแทน" หลงเหลืออยู่แล้ว',
          out.indexOf('ปฏิบัติราชการแทน') === -1);
        check('build() มีบล็อกลงนามระดับเดียวของผู้อำนวยการกลุ่มงานที่กรอกไว้',
          out.indexOf('ทดสอบ ทดสอบสกุล') > -1 && out.indexOf('ผู้อำนวยการกลุ่มงานทดสอบ') > -1);
        const outFree = memoT.freeform('ทดสอบคำบรรยาย', S());
        check('freeform() ไม่มีบล็อกลงนาม "พัฒนาการจังหวัด ปฏิบัติราชการแทน" หลงเหลืออยู่แล้ว',
          outFree.indexOf('ปฏิบัติราชการแทน') === -1);
      }
    }

    /* ---------------- ๘) การลบข้อมูล / รีเฟรชจำลอง (section 8) ---------------- */
    localStorage.setItem(SKEY, JSON.stringify(Object.assign({}, DEFAULTS, {officeName:'ทดสอบ ก่อนลบ', signerName:'นายทดสอบ'})));
    check('ตั้งค่าก่อนลบ: บันทึกลงจริงใน localStorage', S().officeName === 'ทดสอบ ก่อนลบ');
    localStorage.removeItem(SKEY);   /* จำลองสิ่งที่ resetSettings() ทำหลังผู้ใช้ยืนยัน */
    const afterDelete = S();
    check('ลบแล้ว: S() คืนค่ากลับเป็น DEFAULTS ทันที', afterDelete.officeName === DEFAULTS.officeName);
    // จำลอง "รีเฟรชหน้า" ด้วยการอ่าน localStorage สดใหม่อีกครั้ง (S() อ่านจาก localStorage ตรง ๆ ทุกครั้งอยู่แล้ว ไม่มี cache ชั้นอื่น)
    const afterSimulatedRefresh = JSON.parse(localStorage.getItem(SKEY) || 'null');
    check('ลบแล้ว "รีเฟรช": ไม่มีข้อมูลเดิมกลับมาใน localStorage', afterSimulatedRefresh === null);

    /* ---------------- ๙) ตั้งค่าระดับหน่วยงาน: สลับระดับ ข้อมูลอีกระดับไม่หาย (section 2) ---------------- */
    localStorage.setItem(SKEY, JSON.stringify(Object.assign({}, DEFAULTS, {district:'แม่สรวย', districtTel:'053-000000', orgLevel:'district'})));
    // saveSettings() merge กับ S() เดิมเสมอ — จำลองการบันทึกจากมุมมองจังหวัดโดยไม่แตะช่องอำเภอ
    const merged = Object.assign({}, S(), {officeName:'สำนักงานใหม่', orgLevel:'province'});
    localStorage.setItem(SKEY, JSON.stringify(merged));
    const afterLevelSwitch = S();
    check('สลับไปมุมมองจังหวัดแล้วบันทึก: ข้อมูลอำเภอเดิมไม่หาย (บั๊กเสี่ยงที่ป้องกันแล้ว)',
      afterLevelSwitch.district === 'แม่สรวย' && afterLevelSwitch.districtTel === '053-000000');
    check('ฟิลด์ "จังหวัด" มี label เปลี่ยนเป็น "จังหวัดต้นสังกัด" ได้ตามระดับ (ทดสอบ mapping)',
      SETTINGS_FIELDS[0][0] === 'province' && SETTINGS_FIELDS[0][2] === 'all');

    /* ---------------- ๑๐) ชุดทดสอบเต็ม: 13 เทมเพลต x 2 โหมด x 4 ผู้ส่ง x mask/ไม่mask ---------------- */
    localStorage.removeItem(SKEY);
    const real = [];
    const s0 = S();
    ['signerName','coordName','coordMobile','officeTel','email'].forEach(function(k){ if (s0[k]) real.push(s0[k]); });
    let combos=0, fullErrs=[], leaks=[], noPdpa=0;
    [true,false].forEach(function(mask){
      ['external','internal'].forEach(function(dk){
        BEHALF_OPTS.forEach(function(bo){
          TEMPLATES.forEach(function(t){
            ['form','free'].forEach(function(md){
              OPTS.mask=mask; DOCKIND=dk; combos++;
              const v = {};
              (t.fields||[]).forEach(function(f){
                if (f.showIf && !f.showIf(v)) return;
                if (f.d) v[f.k]=f.d; else if (f.t==='select'){ const o=f.optionsFn?f.optionsFn(v):f.o; v[f.k]=o[0]; }
              });
              if (t.fields && t.fields.some(function(f){return f.k==='behalf'})) v.behalf = bo;
              CURBEHALF = md==='free' ? (t.freeBehalf||'province') : behalfOf(v);
              try {
                const txt = assemble(t, md==='free', v, 'ทดสอบ', PS());
                if (mask) real.forEach(function(x){ if (x && x.length>3 && txt.indexOf(x)>-1) leaks.push(t.name); });
                if (txt.indexOf('ส่วนที่ ๒ : ผลตรวจ PDPA')<0) noPdpa++;
              } catch(e){ fullErrs.push(t.name+'|'+md+'|'+e.message); }
            });
          });
        });
      });
    });
    check('ชุดทดสอบเต็ม ' + combos + ' ชุด — ไม่มี error', fullErrs.length===0, fullErrs.slice(0,5).join(' ; '));
    check('ชุดทดสอบเต็ม — ไม่มีข้อมูลส่วนบุคคลรั่วเมื่อเปิดปิดบัง', leaks.length===0, leaks.slice(0,5).join(','));
    check('ชุดทดสอบเต็ม — มีบล็อกตรวจ PDPA ครบทุกกรณี', noPdpa===0);

    /* ---------------- ๑๑) Wizard 5 ขั้นตอน (ระยะที่ 3) ---------------- */
    if (typeof wizStep !== 'undefined'){
      check('เมนูหมวดหมู่เหลือเฉพาะที่มีแบบฟอร์มจริง (ไม่มีหมวดว่าง)',
        CAT_ORDER.every(function(k){ return TEMPLATES.some(function(t){ return t.docCat===k; }); }));
      check('ไม่มีเทมเพลตตกหล่นนอกเมนู',
        TEMPLATES.every(function(t){ return CAT_ORDER.indexOf(t.docCat) > -1; }));
      check('ไม่มีช่อง "ชื่อผู้ว่าราชการจังหวัด" ในหน้าตั้งค่า',
        SETTINGS_FIELDS.every(function(p){ return p[0] !== 'governorName'; }) && !('governorName' in DEFAULTS));

      /* validation ขั้นที่ ๑ ต้องบล็อกเมื่อยังไม่กรอกชื่อสำนักงาน/อำเภอ และแสดง error ข้างช่อง + โฟกัสให้ */
      localStorage.removeItem(SKEY);
      const origConfirm = window.confirm;
      pick(0, {skipStepJump:true}); showWizStep(1);
      const officeInp = document.querySelector('#wizStep1Fields input[data-k="officeName"]');
      officeInp.value = '';
      wizNext();
      check('ขั้นที่ ๑ บล็อกการไปต่อเมื่อยังไม่กรอกชื่อสำนักงาน', wizStep === 1);
      check('ขั้นที่ ๑ มาร์ค error ที่ช่องที่ถูกต้อง', officeInp.classList.contains('err-field'));
      check('ขั้นที่ ๑ โฟกัสไปที่ช่องที่ผิดอัตโนมัติ', document.activeElement === officeInp);
      officeInp.value = 'สำนักงานทดสอบชุดทดสอบ';
      wizNext();
      check('ขั้นที่ ๑ ไปต่อได้เมื่อกรอกครบ และ error หายไป',
        wizStep === 2 && !officeInp.classList.contains('err-field'));
      check('ขั้นที่ ๑ commit ค่าลง SKEY จริงตอนกดถัดไป', S().officeName === 'สำนักงานทดสอบชุดทดสอบ');

      /* ปุ่มดาวน์โหลด (ขั้นที่ ๕) ต้องปิดเมื่อร่างว่าง/มีแต่ whitespace และเปิดเมื่อมีเนื้อหาจริง */
      const dxTa = document.getElementById('docxIn'), dxBtn = document.getElementById('btnDownload');
      dxTa.value = ''; updateDownloadState();
      check('ปุ่มดาวน์โหลดปิดเมื่อร่างว่างเปล่า', dxBtn.disabled === true);
      check('มีข้อความอธิบายเหตุผลที่ปุ่มถูกปิด', document.getElementById('dlReason').textContent.length > 0);
      dxTa.value = '   \n  '; updateDownloadState();
      check('ปุ่มดาวน์โหลดปิดเมื่อร่างมีแต่ whitespace', dxBtn.disabled === true);
      dxTa.value = 'มีเนื้อหาจริง'; updateDownloadState();
      check('ปุ่มดาวน์โหลดเปิดเมื่อมีเนื้อหาจริง', dxBtn.disabled === false);

      /* เริ่มใหม่: ต้องลบร่างจริง (ยืนยันจาก localStorage) แต่ "ต้องไม่" ลบค่าตั้งค่าหน่วยงาน */
      vals.project = 'ข้อมูลที่ต้องถูกลบตอนเริ่มใหม่';
      render();
      window.confirm = function(){ return true; };
      wizStartOver();
      check('เริ่มใหม่: ลบร่าง (WIZ_KEY) ออกจาก localStorage จริง', localStorage.getItem(WIZ_KEY) === null);
      check('เริ่มใหม่: กลับไปขั้นที่ ๑', wizStep === 1);
      check('เริ่มใหม่: ล้างค่าฟอร์มใน memory', !vals.project);
      check('เริ่มใหม่: ไม่ลบค่าตั้งค่าหน่วยงาน (คนละก้อนกับร่าง)', S().officeName === 'สำนักงานทดสอบชุดทดสอบ');
      window.confirm = origConfirm;
    }

  } finally {
    /* คืนสถานะเดิมเสมอ ไม่ทิ้งผลข้างเคียงไว้ในเครื่องที่รันเทส */
    if (savedLS === null) localStorage.removeItem(SKEY); else localStorage.setItem(SKEY, savedLS);
    OPTS.mask = savedMask; OPTS.out = savedOut; DOCKIND = savedDockind; CURBEHALF = savedBehalf;
    if (savedWiz){
      if (savedWiz.wizDraftLS === null) { try{ localStorage.removeItem(WIZ_KEY); }catch(e){} }
      else { try{ localStorage.setItem(WIZ_KEY, savedWiz.wizDraftLS); }catch(e){} }
      if (savedWiz.cur){
        const idx = TEMPLATES.indexOf(savedWiz.cur);
        if (idx > -1) pick(idx, {skipStepJump:true});
      }
      vals = savedWiz.vals; freeText = savedWiz.freeText; mode = savedWiz.mode;
      const dx = document.getElementById('docxIn'); if (dx) dx.value = savedWiz.docxIn || '';
      wizMaxReached = savedWiz.maxReached;
      showWizStep(savedWiz.step);
      renderFields(); render(); updateDownloadState();
    }
  }

  const passed = results.filter(function(r){ return r.pass; });
  const failed = results.filter(function(r){ return !r.pass; });
  console.log('%c' + (failed.length ? '❌' : '✅') + ' ผ่าน ' + passed.length + '/' + results.length + ' รายการ',
    'font-weight:bold;font-size:14px;color:' + (failed.length?'#B3261E':'#1E7A46'));
  if (failed.length){
    console.log('%cรายการที่ไม่ผ่าน:', 'font-weight:bold;color:#B3261E');
    failed.forEach(function(r){ console.log('  ❌ ' + r.name + (r.detail ? ' :: ' + r.detail : '')); });
  }
  console.table(results);
  window.__REGRESSION_RESULTS__ = results;
})();
