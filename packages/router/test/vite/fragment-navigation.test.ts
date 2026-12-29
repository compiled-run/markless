import { chromium, webkit } from '@playwright/test';
import { fragmentNavigationSuite } from '../support/fragment-navigation-suite.ts';

fragmentNavigationSuite({ chromium, webkit });
