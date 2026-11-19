-- Seller API RPC wrappers run as service_role and call these private helpers.
-- Keep these helpers inaccessible to public, anon, and authenticated roles.
grant execute on function private.marketplace_seller_dashboard(uuid),
  private.marketplace_seller_product_save(uuid,jsonb),
  private.marketplace_seller_admin(uuid,text,jsonb),
  private.marketplace_seller_order_update(uuid,uuid,jsonb),
  private.marketplace_seller_admin_list(uuid),
  private.marketplace_seller_product_review(uuid,text,boolean)
to service_role;
