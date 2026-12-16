import { jobDetails } from './job-details.ts';
import { jobTimeline } from './job-timeline.ts';
import { listQuotes } from './list-quotes.ts';
import type { Tool } from './tool.ts';
import { vendorHistory } from './vendor-history.ts';

export const dispatchTools: Tool[] = [listQuotes, vendorHistory, jobDetails, jobTimeline];
