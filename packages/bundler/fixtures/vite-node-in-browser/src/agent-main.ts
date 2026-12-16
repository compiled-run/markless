import { render } from '@markless/core';
import { AgentBadge } from './agent.tsrx';

await render(AgentBadge, { target: document.querySelector('#app')! });
