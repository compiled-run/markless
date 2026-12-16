select
	quotes.id as quote_id,
	vendors.id as vendor_id,
	vendors.name as vendor_name,
	quotes.amount_cents,
	distance.km as distance_km,
	disqualified.reason as disqualified_because
from quotes
join jobs on jobs.id = quotes.job_id
join sites on sites.id = jobs.site_id
join vendors on vendors.id = quotes.vendor_id
left join vendor_trades
	on vendor_trades.vendor_id = vendors.id and vendor_trades.trade = jobs.trade
cross join lateral (
	select great_circle_km(sites.lat, sites.lng, vendors.lat, vendors.lng) as km
) as distance
cross join lateral (
	select case
		when not vendors.active then 'vendor is inactive'
		when vendor_trades.vendor_id is null then 'vendor does not do ' || jobs.trade
		when vendor_trades.licensed_until <= :now
			then jobs.trade || ' licence has expired'
		when distance.km > vendors.service_radius_km
			then 'site is outside the vendor service radius'
	end as reason
) as disqualified
where quotes.job_id = :jobId and quotes.status = 'pending' and distance.km is not null
order by disqualified.reason is not null, quotes.amount_cents, distance.km, vendors.id
