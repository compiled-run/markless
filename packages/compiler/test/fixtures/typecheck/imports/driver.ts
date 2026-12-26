import BasicPanel, { BasicPanel as NamedBasicPanel } from './scenarios/basic.tsui';

// A .ts test driver default-imports a scenario the way the headless browser suites do.
export const scenarios = [BasicPanel, NamedBasicPanel];
