select jobs.*, sites.name as site_name
from jobs
join sites on sites.id = jobs.site_id
where (:before::nullable(bigint) is null or jobs.id < :before::nullable(bigint))
	and (:state::nullable(text) is null or jobs.state = :state::nullable(text))
	and (:trade::nullable(text) is null or jobs.trade = :trade::nullable(text))
	and (:siteId::nullable(bigint) is null or jobs.site_id = :siteId::nullable(bigint))
order by jobs.id desc
limit :limit
