select
	id::numeric as "id",
	site_id::numeric as "siteId",
	trade,
	title,
	description,
	priority,
	state,
	proposed_quote_id::numeric as "proposedQuoteId",
	created_at as "createdAt",
	updated_at as "updatedAt"
from jobs
where id = :id
