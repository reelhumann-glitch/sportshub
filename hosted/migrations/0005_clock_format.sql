ALTER TABLE profiles ADD COLUMN clock_format TEXT NOT NULL DEFAULT '12' CHECK (clock_format IN ('12', '24'));
