insert into jobs (site_id, trade, title, description, priority, created_at, updated_at)
values (:siteId, :trade, :title, :description, :priority, :now, :now)
returning *
