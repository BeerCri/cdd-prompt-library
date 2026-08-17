-- =====================================================================
-- คลัง Prompt งานราชการ — โครงสร้างฐานข้อมูล Supabase
-- ใช้เก็บ "ค่าตั้งค่าหน่วยงาน" อย่างเดียว
-- ไม่เก็บเนื้อหาร่างหนังสือ ไม่เก็บ prompt และไม่เก็บข้อมูลประชาชน
--
-- วิธีใช้: เปิด Supabase Dashboard > SQL Editor > วางไฟล์นี้ทั้งหมด > Run
-- =====================================================================

-- ---------------------------------------------------------------------
-- ๑) ตารางเก็บค่าตั้งค่า
--    id = "รหัสหน่วยงาน" สุ่มยาว ๓๒ ตัวอักษร ทำหน้าที่เป็นทั้งกุญแจและรหัสผ่าน
--    data = ค่าตั้งค่าทั้งหมดในรูป JSON
-- ---------------------------------------------------------------------
create table if not exists public.office_settings (
  id          text primary key check (char_length(id) between 24 and 64),
  data        jsonb       not null default '{}'::jsonb,
  label       text,                                  -- ชื่อเล่นไว้จำ เช่น "พช.เชียงราย"
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ๒) เปิด Row Level Security แล้ว "ไม่สร้าง policy ใด ๆ"
--    ผลคือ anon key ที่เปิดเผยอยู่ใน public repo จะเข้าถึงตารางนี้ตรง ๆ ไม่ได้เลย
--    อ่าน/เขียนได้ผ่านฟังก์ชันในข้อ ๓ เท่านั้น ซึ่งต้องรู้รหัสหน่วยงานที่ถูกต้อง
--    จึงป้องกันการไล่ดึงข้อมูลทั้งตาราง (enumeration)
-- ---------------------------------------------------------------------
alter table public.office_settings enable row level security;
revoke all on public.office_settings from anon, authenticated;

-- ---------------------------------------------------------------------
-- ๓) ฟังก์ชันอ่าน/บันทึก แบบ SECURITY DEFINER
--    คืนค่าเฉพาะแถวที่ตรงกับรหัสที่ส่งมาเท่านั้น
-- ---------------------------------------------------------------------
create or replace function public.get_office_settings(p_key text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select data from public.office_settings where id = p_key;
$$;

create or replace function public.save_office_settings(
  p_key   text,
  p_data  jsonb,
  p_label text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- กันการยิงรหัสสั้น ๆ เพื่อเดา
  if p_key is null or char_length(p_key) < 24 then
    raise exception 'invalid key';
  end if;

  insert into public.office_settings (id, data, label, updated_at)
  values (p_key, p_data, p_label, now())
  on conflict (id) do update
    set data       = excluded.data,
        label      = coalesce(excluded.label, public.office_settings.label),
        updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- ๔) เปิดสิทธิ์เรียกเฉพาะ ๒ ฟังก์ชันนี้
-- ---------------------------------------------------------------------
revoke all on function public.get_office_settings(text)         from public;
revoke all on function public.save_office_settings(text, jsonb, text) from public;
grant execute on function public.get_office_settings(text)          to anon, authenticated;
grant execute on function public.save_office_settings(text, jsonb, text) to anon, authenticated;

-- =====================================================================
-- ข้อควรทราบด้านความปลอดภัย
-- - ใครก็ตามที่ได้ "รหัสหน่วยงาน" ไป จะอ่านและแก้ค่าตั้งค่าชุดนั้นได้ทั้งหมด
--   ให้ปฏิบัติกับรหัสนี้เหมือนรหัสผ่าน อย่าส่งในกลุ่มไลน์สาธารณะ
-- - รหัสสุ่ม ๑๒๘ บิต การเดาสุ่มจึงไม่คุ้มค่าในทางปฏิบัติ
-- - ถ้ารหัสหลุด ให้สร้างรหัสใหม่ในหน้าเว็บ แล้วลบแถวเดิมทิ้ง:
--     delete from public.office_settings where id = '<รหัสเดิม>';
-- =====================================================================
