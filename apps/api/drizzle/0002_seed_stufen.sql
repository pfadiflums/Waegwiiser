-- The four Stufen, as in apps/web/src/app/shared/data/stufen.ts. Slug, name and colour are
-- not editable through the API; the description starts empty.
INSERT INTO `stufe` (`slug`, `name`, `color`, `sort_order`) VALUES
  ('biber', 'Biberstufe', '#eac04a', 1),
  ('woelfe', 'Wolfsstufe', '#1380a3', 2),
  ('pfader', 'Pfaderstufe', '#b78e60', 3),
  ('pios', 'Piostufe', '#bf2e26', 4);
