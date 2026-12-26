import { render } from '@markless/core';
import { AgentBadge } from './agent.tsui';

await render(AgentBadge, { target: document.querySelector('#app')! });
