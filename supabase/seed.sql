-- =====================================================================
-- Default product list (cost = my buying price, sell = customer price)
-- Run in Supabase SQL Editor AFTER the migration file. Safe to re-run:
-- a user only gets the list if they have no products yet.
-- =====================================================================

-- Internal helper: copy the default list into one user's account.
create or replace function public._seed_products_for(p_user uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer := 0;
begin
  if p_user is null or exists (select 1 from public.products where user_id = p_user) then
    return 0;
  end if;

  insert into public.products (user_id, category, name, model, cost_price, sell_price, sort_order)
  select p_user, d.category, d.name, d.model, d.cost, d.sell, d.sort_order
  from (values
    ('Indoor Wi-Fi', 'Cue 2E 3MP', 'IPC-C32SP', 6000, 6600, 10),
    ('Indoor Wi-Fi', 'Ranger 2 3MP Wi-Fi PT', 'IPC-K2ECP-3H3W', 6200, 6510, 20),
    ('Indoor Wi-Fi', 'Ranger 2 Pro 3MP Full Color', 'IPC-S2EP-3R1S', 7360, 7728, 30),
    ('Indoor Wi-Fi', 'Ranger 2 Pro 5MP Full Color', 'IPC-S2EP-5R1S', 9476, 9949.80, 40),
    ('Indoor Wi-Fi', 'Bulb Cam 2C 3MP', 'IPC-K6C-3H1WEB', 6815, 7155.75, 50),
    ('Indoor Wi-Fi', 'Bulb Cam 2C 5MP', 'IPC-K6C-5H1WEB', 7787, 8176.35, 60),
    ('Indoor Wi-Fi', 'Bulb Cam 2-in-1 3MP', 'IPC-S6DP-3M0WEB', 11327, 11893.35, 70),
    ('Indoor Wi-Fi', 'Ranger Mini 3MP', 'IPC-K2MP-3R1W', 7800, 8190, 80),
    ('Indoor Wi-Fi', 'Ranger Mini 5MP', 'IPC-K2MP-5R1W', 9900, 10395, 90),
    ('Indoor Wi-Fi', 'Ranger Dual 3MP+3MP', 'IPC-S2DEP-6M0S', 13886, 14580.30, 100),
    ('Outdoor Wi-Fi', 'Bullet 2E 3MP', 'IPC-K3DP-3H0WF', 10304, 10819.20, 110),
    ('Outdoor Wi-Fi', 'Bullet 3 3MP', 'IPC-S3EP-3M0WE', 11787, 12376.35, 120),
    ('Outdoor Wi-Fi', 'Cell 3C All-in-One 3K (Battery)', 'IPC-K9DC-5M0WEH-V2', 22425, 23546.25, 130),
    ('Outdoor Wi-Fi', 'Cruiser SC 3MP PT', 'IPC-K7FP-3V0W', 12500, 13125, 140),
    ('Outdoor Wi-Fi', 'Cruiser SC 5MP PT', 'IPC-K7FP-5H0WE', 15518, 16293.90, 150),
    ('Outdoor Wi-Fi', 'Cruiser Dual 2 (3MP+3MP)', 'IPC-S7XEP-6M0WED', 18600, 19530, 160),
    ('Outdoor Wi-Fi', 'Cruiser Dual 2 (5MP+5MP)', 'IPC-S7XEP-10M0WED', 22400, 23520, 170),
    ('Outdoor Wi-Fi', 'Cruiser Triple (3+3+5MP)', 'IPC-S7UP-11M0WED', 27800, 29190, 180),
    ('Outdoor Wi-Fi', 'Cruiser Z 5MP 12X Zoom', 'IPC-S7DP-5M0WEZ', 28000, 29400, 190),
    ('Outdoor Wi-Fi', 'Cruiser Pano Z 13MP', 'IPC-S76DP-13M0N', 38900, 40845, 200),
    ('Outdoor Wi-Fi', 'Titan Pro 6MP PoE', 'IPC-U7LP-6V0NE', 23200, 24360, 210),
    ('4G / Solar', 'Cruiser SC 4G 3MP', 'IPC-K7FP-3V0T-EU', 14200, 14910, 220),
    ('4G / Solar', 'Cruiser SC 4G 5MP', 'IPC-K7FP-5V0T-EU', 17950, 18847.50, 230),
    ('4G / Solar', 'Cruiser Dual 4G', 'IPC-S7XCP-6M1TED-EU', 22000, 23100, 240),
    ('4G / Solar', 'AOV PT 5MP 4G + Solar Panel', 'IPC-B7ED-5M0TEA-EU/FSP14', 26930, 28276.50, 250),
    ('4G / Solar', 'AOV Dual 5MP+5MP 4G + Solar', 'IPC-SA70F-10M0T2-EU/FSP08B', 39750, 41737.50, 260),
    ('SD card / Power', '64GB SD Card', 'ST2-64-S1', 4500, 5500, 270),
    ('SD card / Power', '128GB SD Card', 'ST2-128-S1', 7300, 8800, 280),
    ('SD card / Power', '256GB SD Card', 'ST2-256-S1', 9000, 9450, 290),
    ('SD card / Power', 'Power Supply', '', 450, 800, 300),
    ('NVR / Router', '10 Channel Wireless NVR', 'NVR-N110W-8A0E-P', 14450, 15172.50, 310),
    ('NVR / Router', 'Wireless NVR', 'NVR-N118W-8A0E-P', 19500, 20475, 320),
    ('NVR / Router', 'Dual-band Router 1200Mbps', 'HR12F-B', 6950, 7297.50, 330),
    ('NVR / Router', '300Mbps Router', 'HR340', 4400, 4620, 340),
    ('Other', 'Smart Bulb', 'CL1B-5-E27', 1730, 1816.50, 350),
    ('Other', 'Smart Door Lock', 'K1-G-W-EN', 33213, 34873.65, 360),
    ('Other', 'Imou Protect Basic (1 year)', '', 9250, 9750, 370),
    ('Other', 'Imou Protect Plus (1 year)', '', 17951, 18900, 380)
  ) as d(category, name, model, cost, sell, sort_order);

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Only the database itself may call the helper with any user id.
revoke execute on function public._seed_products_for(uuid) from public, anon, authenticated;

-- What the app calls: "Load default products" for the logged-in user only.
create or replace function public.load_default_products()
returns integer language sql security definer set search_path = public as $$
  select public._seed_products_for(auth.uid());
$$;
revoke execute on function public.load_default_products() from public, anon;
grant execute on function public.load_default_products() to authenticated;

-- Give the list to every login user that already exists and has no products.
select public._seed_products_for(id) from auth.users;
