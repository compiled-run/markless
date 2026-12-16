select coalesce(sum(
	case ledger_entries.kind
		when 'invoice' then amount_cents
		when 'payment' then -amount_cents
		when 'refund' then amount_cents
	end
), 0)::bigint as balance_cents
from jobs
left join ledger_entries on ledger_entries.job_id = jobs.id
where jobs.id = :jobId
group by jobs.id
