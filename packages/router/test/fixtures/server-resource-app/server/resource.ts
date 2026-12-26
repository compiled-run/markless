import { openResource } from './fake-resource.ts';
import { resourceName } from './resource-name.ts';

export const resource = openResource(resourceName);

import.meta.hot?.dispose(() => resource.close());
