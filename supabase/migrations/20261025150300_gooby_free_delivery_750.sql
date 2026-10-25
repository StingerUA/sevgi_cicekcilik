-- Shared retail/wholesale delivery policy. Preserve fee, minimum and districts.
-- Both reservation functions already compare the server-calculated net basket
-- against shop_settings.freeOver; no client-supplied delivery fee is accepted.
update public.shop_settings
set data=jsonb_set(data,'{freeOver}','75000'::jsonb),revision=revision+1
where data->>'freeOver' is distinct from '75000';
