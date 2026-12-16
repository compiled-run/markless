select coalesce(sum(
	case kind
		when 'payment' then amount_cents
		when 'refund' then -amount_cents
		else 0
	end
), 0)::bigint as refundable_cents
from ledger_entries
where job_id = :jobId
