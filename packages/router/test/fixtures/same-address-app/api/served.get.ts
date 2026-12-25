import { served } from '../src/served.ts';

export default () => ({ home: served('home'), built: served('built'), late: served('late') });
